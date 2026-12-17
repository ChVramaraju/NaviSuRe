"""Customer Onboarding Discovery Drafts & Immutable Snapshot Endpoints."""

from __future__ import annotations

import json
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_principal, get_rls_session
from app.core.security import AuthenticatedPrincipal
from app.domain.financial_engine.models import NumericFieldInput

router = APIRouter(prefix="/onboarding", tags=["onboarding-discovery"])


def _to_db_status(s: str) -> str:
    return "zero" if s == "explicit_zero" else s


class DiscoveryDraftUpsert(BaseModel):
    model_config = ConfigDict(extra="forbid")

    age_years: int | None = Field(default=None, ge=18, le=85)
    occupation: str | None = Field(default=None, max_length=120)
    employment_status: (
        Literal["salaried", "self_employed", "business", "homemaker", "retired", "other"] | None
    ) = None
    marital_status: (
        Literal["single", "married", "widowed", "separated", "prefer_not_to_say"] | None
    ) = None
    financially_supports_dependents: bool | None = None
    financial_support_level: Literal["primary", "partial", "none"] | None = None
    tobacco_use: bool | None = None
    annual_income: NumericFieldInput = Field(default_factory=NumericFieldInput)
    monthly_expenses: NumericFieldInput = Field(default_factory=NumericFieldInput)
    annual_premium_budget: NumericFieldInput = Field(default_factory=NumericFieldInput)
    completion_percent: int = Field(default=0, ge=0, le=100)
    missing_fields: list[str] = Field(default_factory=list)


class OnboardingConfirmRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    pending_ai_extraction_count: int = Field(default=0, ge=0)


@router.get("/profile")
async def get_discovery_profile(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    row = (
        (
            await db.execute(
                text(
                    """
                SELECT
                  p.user_id, p.profile_code, p.age_years, p.occupation, p.employment_status,
                  p.marital_status, p.financially_supports_dependents, p.financial_support_level,
                  p.tobacco_use, p.annual_income_inr, p.annual_income_status::text AS annual_income_status,
                  p.monthly_expenses_inr, p.monthly_expenses_status::text AS monthly_expenses_status,
                  p.annual_premium_budget_inr, p.annual_premium_budget_status::text AS annual_premium_budget_status,
                  p.completion_percent, p.missing_fields, p.customer_confirmed, p.confirmed_at,
                  p.data_origin::text AS data_origin,
                  snap.snapshot_payload,
                  snap.created_at AS snapshot_created_at
                FROM public.customer_profiles p
                LEFT JOIN LATERAL (
                  SELECT snapshot_payload, created_at
                  FROM public.customer_discovery_snapshots s
                  WHERE s.user_id = p.user_id
                  ORDER BY s.created_at DESC
                  LIMIT 1
                ) snap ON true
                WHERE p.user_id = :uid
                """
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    return {"profile": dict(row) if row else None}


@router.put("/profile")
async def upsert_discovery_profile(
    payload: DiscoveryDraftUpsert,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    inc_status = _to_db_status(payload.annual_income.status)
    exp_status = _to_db_status(payload.monthly_expenses.status)
    bud_status = _to_db_status(payload.annual_premium_budget.status)

    inc_val = Decimal("0") if inc_status == "zero" else payload.annual_income.value
    exp_val = Decimal("0") if exp_status == "zero" else payload.monthly_expenses.value
    bud_val = Decimal("0") if bud_status == "zero" else payload.annual_premium_budget.value

    prof_code = f"prof-{str(principal.user_id)[:8]}"
    row = (
        (
            await db.execute(
                text(
                    """
                INSERT INTO public.customer_profiles (
                  user_id, profile_code, age_years, occupation, employment_status,
                  marital_status, financially_supports_dependents, financial_support_level,
                  tobacco_use, annual_income_inr, annual_income_status,
                  monthly_expenses_inr, monthly_expenses_status,
                  annual_premium_budget_inr, annual_premium_budget_status,
                  completion_percent, missing_fields, data_origin
                )
                VALUES (
                  :uid, :pcode, :age, :occ, :emp, :mar, :sup, :suplvl, :tob,
                  :inc, CAST(:inc_s AS public.onboarding_field_status),
                  :exp, CAST(:exp_s AS public.onboarding_field_status),
                  :bud, CAST(:bud_s AS public.onboarding_field_status),
                  :comp, :missing, 'live_verified'
                )
                ON CONFLICT (user_id) DO UPDATE
                  SET age_years = EXCLUDED.age_years,
                      occupation = EXCLUDED.occupation,
                      employment_status = EXCLUDED.employment_status,
                      marital_status = EXCLUDED.marital_status,
                      financially_supports_dependents = EXCLUDED.financially_supports_dependents,
                      financial_support_level = EXCLUDED.financial_support_level,
                      tobacco_use = EXCLUDED.tobacco_use,
                      annual_income_inr = EXCLUDED.annual_income_inr,
                      annual_income_status = EXCLUDED.annual_income_status,
                      monthly_expenses_inr = EXCLUDED.monthly_expenses_inr,
                      monthly_expenses_status = EXCLUDED.monthly_expenses_status,
                      annual_premium_budget_inr = EXCLUDED.annual_premium_budget_inr,
                      annual_premium_budget_status = EXCLUDED.annual_premium_budget_status,
                      completion_percent = EXCLUDED.completion_percent,
                      missing_fields = EXCLUDED.missing_fields,
                      customer_confirmed = false
                RETURNING user_id, profile_code, completion_percent, customer_confirmed, updated_at
                """
                ),
                {
                    "uid": str(principal.user_id),
                    "pcode": prof_code,
                    "age": payload.age_years,
                    "occ": payload.occupation,
                    "emp": payload.employment_status,
                    "mar": payload.marital_status,
                    "sup": payload.financially_supports_dependents,
                    "suplvl": payload.financial_support_level,
                    "tob": payload.tobacco_use,
                    "inc": inc_val,
                    "inc_s": inc_status,
                    "exp": exp_val,
                    "exp_s": exp_status,
                    "bud": bud_val,
                    "bud_s": bud_status,
                    "comp": payload.completion_percent,
                    "missing": payload.missing_fields,
                },
            )
        )
        .mappings()
        .one()
    )
    return dict(row)


@router.post("/confirm", status_code=status.HTTP_201_CREATED)
async def confirm_discovery_snapshot(
    payload: OnboardingConfirmRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    """F4-D Server Confirmation Gate: blocks confirmation if any pending AI extractions remain."""
    if payload.pending_ai_extraction_count > 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Resolve all pending AI extraction suggestions (accept or dismiss) before final confirmation.",
        )

    prof = (
        (
            await db.execute(
                text(
                    """
                UPDATE public.customer_profiles
                SET customer_confirmed = true, confirmed_at = now()
                WHERE user_id = :uid
                RETURNING user_id, profile_code, age_years, annual_income_inr,
                          annual_income_status::text AS annual_income_status,
                          monthly_expenses_inr, annual_premium_budget_inr,
                          missing_fields, completion_percent
                """
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    if prof is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Discovery profile not found"
        )

    snap_json = {k: (str(v) if isinstance(v, Decimal) else v) for k, v in dict(prof).items()}

    snap = (
        (
            await db.execute(
                text(
                    """
                INSERT INTO public.customer_discovery_snapshots (
                  user_id, snapshot_payload, missing_fields, completion_percent, data_origin
                )
                VALUES (:uid, CAST(:rec AS jsonb), :missing, :comp, 'live_verified')
                RETURNING id, completion_percent, created_at
                """
                ),
                {
                    "uid": str(principal.user_id),
                    "rec": json.dumps(snap_json, default=str),
                    "missing": list(prof["missing_fields"]),
                    "comp": int(prof["completion_percent"]),
                },
            )
        )
        .mappings()
        .one()
    )
    return dict(snap)
