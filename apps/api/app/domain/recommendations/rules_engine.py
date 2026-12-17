"""Deterministic Pre-ML Hard Eligibility & Suitability Engine (`PROD-*` / `ADR-002 F4`).

Strict architectural invariants:
1. Auditable deterministic eligibility and suitability hard filters execute FIRST.
2. ML ranking NEVER independently decides suitability or overrides failed hard filters.
3. Unverified (`unknown_not_verified`) or incomplete-provenance products NEVER recommend as live matches.
4. Supports `matched`, `no_match`, and `insufficient_information` outcomes transparently.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

OutcomeState = Literal["matched", "no_match", "insufficient_information"]

_PDF_BULLET_PREFIX_RE = re.compile(r"^[\s\uf0b7\u2022\u25aa\u25ab\u25ba\u25cf\u00b7]+")
_BROCHURE_TEMPLATE_RE = re.compile(r"<\s*add\s+([^>]+?)\s*>\s*\*?", re.IGNORECASE)


def sanitize_brochure_copy(raw: str | None) -> str:
    """Clean ingested brochure template markers (e.g. '<add SA>', PDF glyph bullets) cleanly."""
    if not raw:
        return ""
    cleaned = _PDF_BULLET_PREFIX_RE.sub("", str(raw)).strip()
    if _BROCHURE_TEMPLATE_RE.search(cleaned):
        cleaned = _BROCHURE_TEMPLATE_RE.sub(
            lambda m: (
                "Determined at quotation & plan variant selection (verify on official insurer quote)"
                if m.group(1).strip().lower() in {"sa", "sum assured"}
                else f"[{m.group(1).strip()} unavailable in brochure summary — verify on insurer quote]"
            ),
            cleaned,
        )
    cleaned = re.sub(r"\s{2,}", " ", cleaned).strip(" *")
    return cleaned


def sanitize_brochure_list(items: list[str] | tuple[str, ...] | None) -> list[str]:
    """Sanitize and deduplicate ingested brochure bullet lists."""
    out: list[str] = []
    seen: set[str] = set()
    for raw in items or []:
        text = sanitize_brochure_copy(raw)
        if not text:
            continue
        key = text.lower()
        if key not in seen:
            seen.add(key)
            out.append(text)
    return out


@dataclass(frozen=True, slots=True)
class EligibilityCustomerInput:
    age_years: int | None
    annual_income_inr: Decimal | None
    required_cover_inr: Decimal | None
    annual_budget_inr: Decimal | None
    preferred_tenure_years: int = 25


@dataclass(frozen=True, slots=True)
class ProductCatalogCandidate:
    product_id: str
    product_code: str
    product_name: str
    insurer_name: str
    category: str
    publication_state: str
    provenance_tier: str
    min_entry_age: int
    max_entry_age: int
    min_sum_assured_inr: Decimal
    max_sum_assured_inr: Decimal
    min_tenure_years: int
    max_tenure_years: int
    indicative_annual_premium_inr: Decimal | None
    key_benefits: list[str]
    key_exclusions: list[str]
    limitations: list[str]
    is_synthetic_fixture: bool


@dataclass(frozen=True, slots=True)
class HardFilterEvaluation:
    product_id: str
    product_code: str
    eligible: bool
    suitable: bool
    reasons: list[str]
    fit_score: Decimal


@dataclass(frozen=True, slots=True)
class RankedRecommendationItem:
    product_id: str
    product_code: str
    product_name: str
    insurer_name: str
    rank_position: int
    suitability_summary: str
    why_recommended: list[str]
    exclusions_to_note: list[str]
    uncertainty_notices: list[str]
    is_synthetic_fixture: bool


@dataclass(frozen=True, slots=True)
class RecommendationEvaluationResult:
    outcome_state: OutcomeState
    missing_information_reasons: list[str]
    hard_filter_results: list[HardFilterEvaluation]
    ranked_candidates: list[RankedRecommendationItem]


def evaluate_suitability_and_rank(
    customer: EligibilityCustomerInput,
    products: list[ProductCatalogCandidate],
    *,
    min_monthly_income_floor_inr: Decimal = Decimal("20000"),
) -> RecommendationEvaluationResult:
    """Execute hard eligibility/suitability filters BEFORE any ranking."""
    missing: list[str] = []
    if customer.age_years is None:
        missing.append("Customer age is required to verify entry-age eligibility bands.")
    if customer.annual_income_inr is None:
        missing.append("Annual income is required (or explicit zero) before suitability matching.")
    if customer.required_cover_inr is None:
        missing.append("A completed protection-gap / required-cover calculation run is required.")

    if missing:
        return RecommendationEvaluationResult(
            outcome_state="insufficient_information",
            missing_information_reasons=missing,
            hard_filter_results=[],
            ranked_candidates=[],
        )

    assert customer.age_years is not None
    assert customer.annual_income_inr is not None
    assert customer.required_cover_inr is not None

    monthly_income = customer.annual_income_inr / Decimal("12")
    filter_results: list[HardFilterEvaluation] = []
    eligible_products: list[tuple[Decimal, ProductCatalogCandidate, list[str]]] = []

    for prod in products:
        reasons: list[str] = []
        eligible = True
        suitable = True

        if prod.publication_state not in ("published_demo", "published_live"):
            eligible = False
            reasons.append(
                f"Product publication state '{prod.publication_state}' is not active for discovery."
            )

        if prod.provenance_tier in ("unknown_not_verified", "indicative"):
            eligible = False
            suitable = False
            reasons.append(
                f"Blocked by provenance tier '{prod.provenance_tier}'; verified evidence required."
            )

        if not (prod.min_entry_age <= customer.age_years <= prod.max_entry_age):
            eligible = False
            reasons.append(
                f"Age {customer.age_years} outside product entry band ({prod.min_entry_age}–{prod.max_entry_age} yrs)."
            )

        if monthly_income < min_monthly_income_floor_inr:
            eligible = False
            reasons.append(
                f"Estimated monthly income ₹{monthly_income:,.0f} below minimum deterministic threshold ₹{min_monthly_income_floor_inr:,.0f}."
            )

        if not (prod.min_tenure_years <= customer.preferred_tenure_years <= prod.max_tenure_years):
            suitable = False
            reasons.append(
                f"Preferred tenure {customer.preferred_tenure_years} yrs outside allowed term ({prod.min_tenure_years}–{prod.max_tenure_years} yrs)."
            )

        if customer.required_cover_inr > prod.max_sum_assured_inr:
            suitable = False
            reasons.append(
                f"Required cover ₹{customer.required_cover_inr:,.0f} exceeds product max sum assured ₹{prod.max_sum_assured_inr:,.0f}."
            )
        elif customer.required_cover_inr < prod.min_sum_assured_inr:
            suitable = False
            reasons.append(
                f"Required cover ₹{customer.required_cover_inr:,.0f} below product minimum sum assured ₹{prod.min_sum_assured_inr:,.0f}."
            )

        if (
            customer.annual_budget_inr is not None
            and prod.indicative_annual_premium_inr is not None
            and prod.indicative_annual_premium_inr > customer.annual_budget_inr * Decimal("1.50")
        ):
            suitable = False
            reasons.append(
                f"Indicative premium ₹{prod.indicative_annual_premium_inr:,.0f} significantly exceeds stated budget ₹{customer.annual_budget_inr:,.0f}."
            )

        score = Decimal("0")
        if eligible and suitable:
            reasons.append(
                "Passed all deterministic entry-age, income, provenance, cover, and budget hard filters."
            )
            score = Decimal("80")
            if prod.category == "pure_term":
                score += Decimal("15")
            if (
                customer.annual_budget_inr is not None
                and prod.indicative_annual_premium_inr is not None
                and prod.indicative_annual_premium_inr <= customer.annual_budget_inr
            ):
                score += Decimal("5")
            eligible_products.append((score, prod, reasons))

        filter_results.append(
            HardFilterEvaluation(
                product_id=prod.product_id,
                product_code=prod.product_code,
                eligible=eligible,
                suitable=suitable,
                reasons=reasons,
                fit_score=score,
            )
        )

    if not eligible_products:
        return RecommendationEvaluationResult(
            outcome_state="no_match",
            missing_information_reasons=[
                "No products passed all deterministic eligibility and suitability hard filters."
            ],
            hard_filter_results=filter_results,
            ranked_candidates=[],
        )

    eligible_products.sort(
        key=lambda item: (
            -item[0],
            item[1].indicative_annual_premium_inr or Decimal("99999999"),
            item[1].product_code,
        )
    )
    ranked: list[RankedRecommendationItem] = []
    for idx, (score, prod, pass_reasons) in enumerate(eligible_products, start=1):
        notices = list(prod.limitations)
        if prod.is_synthetic_fixture:
            notices.append("Synthetic hackathon fixture only — not a live insurer policy offer.")
        ranked.append(
            RankedRecommendationItem(
                product_id=prod.product_id,
                product_code=prod.product_code,
                product_name=prod.product_name,
                insurer_name=prod.insurer_name,
                rank_position=idx,
                suitability_summary=f"Passed hard filters (score {score}/100); aligns with ₹{customer.required_cover_inr:,.0f} cover target.",
                why_recommended=sanitize_brochure_list(pass_reasons + prod.key_benefits[:2]),
                exclusions_to_note=sanitize_brochure_list(prod.key_exclusions),
                uncertainty_notices=sanitize_brochure_list(notices),
                is_synthetic_fixture=prod.is_synthetic_fixture,
            )
        )

    return RecommendationEvaluationResult(
        outcome_state="matched",
        missing_information_reasons=[],
        hard_filter_results=filter_results,
        ranked_candidates=ranked,
    )
