"""Deterministic Pre-ML Hard Eligibility & Suitability Tests."""

from __future__ import annotations

from decimal import Decimal

from app.domain.recommendations import (
    EligibilityCustomerInput,
    ProductCatalogCandidate,
    evaluate_suitability_and_rank,
)


def _sample_products() -> list[ProductCatalogCandidate]:
    return [
        ProductCatalogCandidate(
            product_id="p1",
            product_code="syn-prod-01",
            product_name="NaviDemo Pure Term 1",
            insurer_name="Synthetic Insurer A",
            category="pure_term",
            publication_state="published_demo",
            provenance_tier="synthetic_demo",
            min_entry_age=18,
            max_entry_age=60,
            min_sum_assured_inr=Decimal("1000000"),
            max_sum_assured_inr=Decimal("50000000"),
            min_tenure_years=10,
            max_tenure_years=40,
            indicative_annual_premium_inr=Decimal("14000"),
            key_benefits=["High sum assured clarity"],
            key_exclusions=["Suicide waiting period"],
            limitations=["Synthetic fixture"],
            is_synthetic_fixture=True,
        ),
        ProductCatalogCandidate(
            product_id="p2",
            product_code="bad-unverified",
            product_name="Unverified Draft",
            insurer_name="Unknown Insurer",
            category="pure_term",
            publication_state="published_demo",
            provenance_tier="unknown_not_verified",
            min_entry_age=18,
            max_entry_age=60,
            min_sum_assured_inr=Decimal("1000000"),
            max_sum_assured_inr=Decimal("50000000"),
            min_tenure_years=10,
            max_tenure_years=40,
            indicative_annual_premium_inr=Decimal("9000"),
            key_benefits=[],
            key_exclusions=[],
            limitations=[],
            is_synthetic_fixture=True,
        ),
    ]


def test_insufficient_information_blocks_ranking() -> None:
    res = evaluate_suitability_and_rank(
        EligibilityCustomerInput(
            age_years=None,
            annual_income_inr=None,
            required_cover_inr=Decimal("10000000"),
            annual_budget_inr=None,
        ),
        _sample_products(),
    )
    assert res.outcome_state == "insufficient_information"
    assert len(res.missing_information_reasons) == 2
    assert res.ranked_candidates == []


def test_hard_filters_block_unverified_even_when_cheaper() -> None:
    res = evaluate_suitability_and_rank(
        EligibilityCustomerInput(
            age_years=34,
            annual_income_inr=Decimal("1200000"),
            required_cover_inr=Decimal("15000000"),
            annual_budget_inr=Decimal("25000"),
            preferred_tenure_years=25,
        ),
        _sample_products(),
    )
    assert res.outcome_state == "matched"
    assert [c.product_code for c in res.ranked_candidates] == ["syn-prod-01"]
    bad = [f for f in res.hard_filter_results if f.product_code == "bad-unverified"][0]
    assert bad.eligible is False
    assert bad.suitable is False


def test_no_match_when_income_below_floor() -> None:
    res = evaluate_suitability_and_rank(
        EligibilityCustomerInput(
            age_years=30,
            annual_income_inr=Decimal("120000"),  # Rs 10,000/mo < 20,000 floor
            required_cover_inr=Decimal("5000000"),
            annual_budget_inr=Decimal("10000"),
        ),
        _sample_products(),
    )
    assert res.outcome_state == "no_match"
    assert res.ranked_candidates == []
