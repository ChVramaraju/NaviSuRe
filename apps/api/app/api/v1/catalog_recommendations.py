"""Public Insurance Catalog & Suitability-Gated Recommendations (`PROD-*`)."""

from __future__ import annotations

import secrets
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.deps import get_current_principal, get_public_session, get_rls_session
from app.core.security import AuthenticatedPrincipal
from app.domain.recommendations import (
    EligibilityCustomerInput,
    ProductCatalogCandidate,
    evaluate_suitability_and_rank,
)
from app.services.ml_worker_client import rerank_passages_via_worker

router = APIRouter(tags=["catalog-and-recommendations"])


class RecommendationEvaluateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    age_years: int | None = Field(default=None, ge=18, le=85)
    annual_income_inr: Decimal | None = Field(default=None, ge=Decimal("0"))
    required_cover_inr: Decimal | None = Field(default=None, ge=Decimal("0"))
    annual_budget_inr: Decimal | None = Field(default=None, ge=Decimal("0"))
    preferred_tenure_years: int = Field(default=25, ge=5, le=50)


@router.get("/catalog/insurers")
async def list_public_insurers(
    db: Annotated[AsyncSession, Depends(get_public_session)],
) -> list[dict[str, object]]:
    rows = (
        (
            await db.execute(
                text(
                    """
                SELECT id, insurer_code, display_name, short_code, category,
                       regulatory_ref, readiness_state, freshness_note, is_synthetic_fixture
                FROM public.insurers
                ORDER BY category, insurer_code
                """
                )
            )
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


@router.get("/catalog/products")
async def list_public_products(
    db: Annotated[AsyncSession, Depends(get_public_session)],
) -> list[dict[str, object]]:
    rows = (
        (
            await db.execute(
                text(
                    """
                SELECT
                  p.id, p.product_code, p.product_name, p.category::text AS category,
                  p.publication_state::text AS publication_state, p.is_synthetic_fixture,
                  ins.display_name AS insurer_name,
                  pv.product_version, pv.min_entry_age, pv.max_entry_age,
                  pv.min_sum_assured_inr, pv.max_sum_assured_inr,
                  pv.min_tenure_years, pv.max_tenure_years, pv.indicative_annual_premium_inr,
                  pv.provenance_tier::text AS provenance_tier, pv.publisher, pv.source_url,
                  pv.document_title, pv.checksum, pv.review_status
                FROM public.insurance_products p
                JOIN public.insurers ins ON ins.id = p.insurer_id
                LEFT JOIN public.product_versions pv ON pv.product_id = p.id AND pv.is_current = true
                ORDER BY p.product_code
                """
                )
            )
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


@router.post("/recommendations/evaluate", status_code=status.HTTP_201_CREATED)
async def evaluate_recommendations(
    payload: RecommendationEvaluateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Run DB-backed deterministic hard filters FIRST; optional BGE rerank ONLY on eligible items."""
    consented = (
        await db.execute(
            text(
                "SELECT public.navisure_has_consent(CAST(:uid AS uuid), 'insurance_suitability_matching'::public.consent_purpose);"
            ),
            {"uid": str(principal.user_id)},
        )
    ).scalar_one()
    if not consented:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Active 'insurance_suitability_matching' consent is required for personalized suitability matching.",
        )

    prod_rows = (
        (
            await db.execute(
                text(
                    """
                SELECT
                  p.id::text AS product_id, p.product_code, p.product_name,
                  ins.display_name AS insurer_name, p.category::text AS category,
                  p.publication_state::text AS publication_state, p.is_synthetic_fixture,
                  pv.provenance_tier::text AS provenance_tier,
                  pv.min_entry_age, pv.max_entry_age,
                  pv.min_sum_assured_inr, pv.max_sum_assured_inr,
                  pv.min_tenure_years, pv.max_tenure_years,
                  pv.indicative_annual_premium_inr,
                  pv.key_benefits, pv.key_exclusions, pv.limitations
                FROM public.insurance_products p
                JOIN public.insurers ins ON ins.id = p.insurer_id
                JOIN public.product_versions pv ON pv.product_id = p.id AND pv.is_current = true
                """
                )
            )
        )
        .mappings()
        .all()
    )

    candidates_in = [
        ProductCatalogCandidate(
            product_id=r["product_id"],
            product_code=r["product_code"],
            product_name=r["product_name"],
            insurer_name=r["insurer_name"],
            category=r["category"],
            publication_state=r["publication_state"],
            provenance_tier=r["provenance_tier"],
            min_entry_age=int(r["min_entry_age"]),
            max_entry_age=int(r["max_entry_age"]),
            min_sum_assured_inr=Decimal(str(r["min_sum_assured_inr"])),
            max_sum_assured_inr=Decimal(str(r["max_sum_assured_inr"])),
            min_tenure_years=int(r["min_tenure_years"]),
            max_tenure_years=int(r["max_tenure_years"]),
            indicative_annual_premium_inr=(
                Decimal(str(r["indicative_annual_premium_inr"]))
                if r["indicative_annual_premium_inr"] is not None
                else None
            ),
            key_benefits=list(r["key_benefits"]),
            key_exclusions=list(r["key_exclusions"]),
            limitations=list(r["limitations"]),
            is_synthetic_fixture=bool(r["is_synthetic_fixture"]),
        )
        for r in prod_rows
    ]

    rule_row = (
        (
            await db.execute(
                text(
                    "SELECT COALESCE(MAX(min_monthly_income_inr), 20000) AS floor_inr FROM public.eligibility_rules WHERE active = true AND min_monthly_income_inr > 0"
                )
            )
        )
        .mappings()
        .first()
    )
    db_income_floor = (
        Decimal(str(rule_row["floor_inr"])) if rule_row and rule_row["floor_inr"] else Decimal("20000")
    )

    evaluation = evaluate_suitability_and_rank(
        EligibilityCustomerInput(
            age_years=payload.age_years,
            annual_income_inr=payload.annual_income_inr,
            required_cover_inr=payload.required_cover_inr,
            annual_budget_inr=payload.annual_budget_inr,
            preferred_tenure_years=payload.preferred_tenure_years,
        ),
        candidates_in,
        min_monthly_income_floor_inr=db_income_floor,
    )

    rerank_telemetry: dict[str, object] | None = None
    if len(evaluation.ranked_candidates) >= 2:
        passages = [
            f"{c.product_name} ({c.insurer_name}): {c.suitability_summary} {' '.join(c.why_recommended)}"
            for c in evaluation.ranked_candidates
        ]
        rerank_telemetry = await rerank_passages_via_worker(
            settings.ml_worker_url,
            f"Term life protection cover {payload.required_cover_inr} INR tenure {payload.preferred_tenure_years} years",
            passages,
        )

    run_code = f"rec-{secrets.token_hex(6)}"
    rec_run = (
        (
            await db.execute(
                text(
                    """
                INSERT INTO public.recommendation_runs (
                  run_code, user_id, outcome_state, missing_information_reasons,
                  hard_filters_executed_first, data_origin
                )
                VALUES (
                  :rcode, :uid, CAST(:ostate AS public.recommendation_outcome_state),
                  :mreasons, true, 'live_verified'
                )
                RETURNING id, run_code, created_at
                """
                ),
                {
                    "rcode": run_code,
                    "uid": str(principal.user_id),
                    "ostate": evaluation.outcome_state,
                    "mreasons": evaluation.missing_information_reasons,
                },
            )
        )
        .mappings()
        .one()
    )
    run_id = str(rec_run["id"])

    for hf in evaluation.hard_filter_results:
        await db.execute(
            text(
                """
                INSERT INTO public.recommendation_hard_filter_results (
                  recommendation_run_id, product_id, eligible, suitable, reasons
                )
                VALUES (:rid, :pid, :el, :su, :rs)
                """
            ),
            {
                "rid": run_id,
                "pid": hf.product_id,
                "el": hf.eligible,
                "su": hf.suitable,
                "rs": hf.reasons,
            },
        )

    for cand in evaluation.ranked_candidates:
        await db.execute(
            text(
                """
                INSERT INTO public.recommendation_candidates (
                  recommendation_run_id, product_id, rank_position, suitability_summary,
                  why_recommended, exclusions_to_note, uncertainty_notices
                )
                VALUES (:rid, :pid, :pos, :sum, :why, :excl, :unc)
                """
            ),
            {
                "rid": run_id,
                "pid": cand.product_id,
                "pos": cand.rank_position,
                "sum": cand.suitability_summary,
                "why": cand.why_recommended,
                "excl": cand.exclusions_to_note,
                "unc": cand.uncertainty_notices,
            },
        )

    return {
        "run_id": run_id,
        "run_code": rec_run["run_code"],
        "outcome_state": evaluation.outcome_state,
        "missing_information_reasons": evaluation.missing_information_reasons,
        "hard_filters_count": len(evaluation.hard_filter_results),
        "db_income_floor_inr": float(db_income_floor),
        "ml_rerank": rerank_telemetry,
        "ranked_candidates": [
            {
                "product_code": c.product_code,
                "product_name": c.product_name,
                "insurer_name": c.insurer_name,
                "rank_position": c.rank_position,
                "suitability_summary": c.suitability_summary,
                "why_recommended": c.why_recommended,
                "exclusions_to_note": c.exclusions_to_note,
                "uncertainty_notices": c.uncertainty_notices,
                "is_synthetic_fixture": c.is_synthetic_fixture,
            }
            for c in evaluation.ranked_candidates
        ],
    }
