"""Deterministic Financial Engine, Scenarios & FutureShield endpoints (`FIN-001`..`FIN-005`)."""

from __future__ import annotations

import json
import secrets
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_principal, get_rls_session
from app.core.security import AuthenticatedPrincipal
from app.domain.financial_engine import (
    FinancialCalculationRequest,
    FutureShieldRequest,
    ScenarioComparisonRequest,
    calculate_financial_needs,
    compare_financial_scenarios,
    simulate_futureshield,
)

router = APIRouter(tags=["financial-intelligence"])


async def _require_financial_consent(db: AsyncSession, user_id: str) -> None:
    granted = (
        await db.execute(
            text(
                "SELECT public.navisure_has_consent(CAST(:uid AS uuid), 'financial_analysis'::public.consent_purpose);"
            ),
            {"uid": user_id},
        )
    ).scalar_one()
    if not granted:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Active 'financial_analysis' consent is required to run or view financial calculations.",
        )


@router.post("/financial-engine/runs", status_code=status.HTTP_201_CREATED)
async def create_financial_calculation_run(
    payload: FinancialCalculationRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    await _require_financial_consent(db, str(principal.user_id))
    result = calculate_financial_needs(payload)

    snap = (
        (
            await db.execute(
                text(
                    "SELECT id FROM public.customer_discovery_snapshots WHERE user_id = :uid ORDER BY created_at DESC LIMIT 1"
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )

    if snap is None:
        # Auto-create minimal discovery snapshot from live request inputs under customer RLS
        await db.execute(
            text(
                """
                INSERT INTO public.customer_profiles (user_id, profile_code, age_years, data_origin)
                VALUES (:uid, :pcode, :age, 'live_verified')
                ON CONFLICT (user_id) DO NOTHING
                """
            ),
            {
                "uid": str(principal.user_id),
                "pcode": f"prof-{str(principal.user_id)[:8]}",
                "age": payload.age_years,
            },
        )
        snap = (
            (
                await db.execute(
                    text(
                        """
                    INSERT INTO public.customer_discovery_snapshots (
                      user_id, snapshot_payload, missing_fields, completion_percent, data_origin
                    )
                    VALUES (:uid, CAST(:rec AS jsonb), :missing, 50, 'live_verified')
                    RETURNING id
                    """
                    ),
                    {
                        "uid": str(principal.user_id),
                        "rec": payload.model_dump_json(),
                        "missing": result.missing_inputs + result.unknown_inputs,
                    },
                )
            )
            .mappings()
            .one()
        )

    run_code = f"calc-{secrets.token_hex(6)}"
    # Preserve constrained PostgreSQL column values while retaining full band inside assumptions_json
    db_affordability = (
        "within_budget"
        if result.affordability_band == "budget_not_provided"
        else result.affordability_band
    )
    est_premium = result.indicative_annual_premium_mid_inr

    row = (
        (
            await db.execute(
                text(
                    """
                INSERT INTO public.financial_calculation_runs (
                  run_code, user_id, profile_snapshot_id, engine_version, computed_by,
                  assumption_profile, assumptions_json, input_snapshot_json,
                  hlv_recommended_cover_inr, needs_approach_cover_inr, net_required_cover_inr,
                  protection_gap_inr, recommended_tenure_years, estimated_affordable_premium_inr,
                  affordability_status, missing_inputs, limitations,
                  acknowledges_non_health_job_loss_boundary, data_origin
                )
                VALUES (
                  :rcode, :uid, :snap_id, :ever, :comp,
                  :aprofile, CAST(:ajson AS jsonb), CAST(:ijson AS jsonb),
                  :hlv, :needs, :net_req,
                  :gap, :tenure, :est_prem,
                  :aff, :missing, :lims,
                  :ack, 'live_verified'
                )
                RETURNING id, run_code, created_at
                """
                ),
                {
                    "rcode": run_code,
                    "uid": str(principal.user_id),
                    "snap_id": str(snap["id"]),
                    "ever": result.engine_version,
                    "comp": result.computed_by,
                    "aprofile": result.assumption_profile,
                    "ajson": json.dumps(
                        {
                            "real_discount_rate_pct": str(result.real_discount_rate_pct),
                            "affordability_band": result.affordability_band,
                            "unknown_inputs": result.unknown_inputs,
                            "illiquid_property_excluded_inr": str(
                                result.illiquid_property_excluded_inr
                            )
                            if result.illiquid_property_excluded_inr is not None
                            else None,
                        }
                    ),
                    "ijson": payload.model_dump_json(),
                    "hlv": result.hlv_cover_inr,
                    "needs": result.needs_approach_cover_inr,
                    "net_req": result.net_required_cover_inr,
                    "gap": result.protection_gap_inr,
                    "tenure": payload.preferred_policy_duration_years,
                    "est_prem": est_premium,
                    "aff": db_affordability,
                    "missing": result.missing_inputs + result.unknown_inputs,
                    "lims": result.limitations,
                    "ack": payload.acknowledges_non_health_job_loss_boundary,
                },
            )
        )
        .mappings()
        .one()
    )

    await db.execute(
        text(
            """
            INSERT INTO public.financial_calculation_breakdowns (
              run_id, income_replacement_inr, liabilities_to_clear_inr,
              education_and_long_term_goals_inr, eligible_liquid_assets_offset_inr,
              existing_life_cover_offset_inr
            )
            VALUES (:rid, :inc, :liab, :goals, :liq, :exist)
            """
        ),
        {
            "rid": str(row["id"]),
            "inc": result.hlv_cover_inr,
            "liab": payload.outstanding_liabilities_inr.value or Decimal("0.00"),
            "goals": payload.future_goals_target_inr.value or Decimal("0.00"),
            "liq": result.liquid_offset_applied_inr,
            "exist": result.existing_cover_counted_inr,
        },
    )

    return {
        "run_id": str(row["id"]),
        "run_code": row["run_code"],
        "created_at": row["created_at"],
        "calculation": result.model_dump(mode="json"),
    }


@router.get("/financial-engine/runs")
async def list_financial_runs(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> list[dict[str, object]]:
    await _require_financial_consent(db, str(principal.user_id))
    rows = (
        (
            await db.execute(
                text(
                    """
                SELECT f.id, f.run_code, f.engine_version, f.computed_by, f.assumption_profile,
                       f.assumptions_json,
                       f.hlv_recommended_cover_inr, f.needs_approach_cover_inr, f.net_required_cover_inr,
                       f.protection_gap_inr, f.recommended_tenure_years,
                       f.estimated_affordable_premium_inr,
                       COALESCE(f.assumptions_json->>'affordability_band', f.affordability_status) AS affordability_status,
                       f.missing_inputs, f.limitations, f.data_origin::text AS data_origin, f.created_at,
                       b.income_replacement_inr, b.liabilities_to_clear_inr,
                       b.education_and_long_term_goals_inr, b.eligible_liquid_assets_offset_inr,
                       b.existing_life_cover_offset_inr
                FROM public.financial_calculation_runs f
                LEFT JOIN public.financial_calculation_breakdowns b ON b.run_id = f.id
                WHERE f.user_id = :uid
                ORDER BY f.created_at DESC
                LIMIT 25
                """
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


@router.get("/financial-engine/runs/{run_id}")
async def get_financial_run(
    run_id: str,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    await _require_financial_consent(db, str(principal.user_id))
    row = (
        (
            await db.execute(
                text(
                    """
                SELECT f.*,
                       COALESCE(f.assumptions_json->>'affordability_band', f.affordability_status) AS affordability_band,
                       b.income_replacement_inr, b.liabilities_to_clear_inr,
                       b.education_and_long_term_goals_inr, b.eligible_liquid_assets_offset_inr,
                       b.existing_life_cover_offset_inr
                FROM public.financial_calculation_runs f
                LEFT JOIN public.financial_calculation_breakdowns b ON b.run_id = f.id
                WHERE (f.id::text = :rid OR f.run_code = :rid)
                  AND f.user_id = :uid
                """
                ),
                {"rid": run_id, "uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Calculation run not found"
        )
    return dict(row)


@router.get("/financial-engine/scenarios")
async def list_financial_scenarios(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> list[dict[str, object]]:
    await _require_financial_consent(db, str(principal.user_id))
    rows = (
        (
            await db.execute(
                text(
                    """
                SELECT id, base_calculation_run_id, coverage_focus, annual_budget_inr,
                       annual_budget_status::text AS annual_budget_status,
                       selected_tenures_years, results_json, engine_version,
                       data_origin::text AS data_origin, created_at
                FROM public.financial_scenario_runs
                WHERE user_id = :uid
                ORDER BY created_at DESC
                LIMIT 15
                """
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


@router.get("/future-shield/runs")
async def list_futureshield_runs(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> list[dict[str, object]]:
    await _require_financial_consent(db, str(principal.user_id))
    rows = (
        (
            await db.execute(
                text(
                    """
                SELECT id, scenario_code, base_calculation_run_id,
                       income_shock_percent, expense_increase_percent, tenure_years,
                       proposed_cover_inr, baseline_shortfall_inr, stressed_shortfall_inr,
                       monthly_surplus_before_inr, monthly_surplus_after_inr,
                       premium_affordability_flag, is_hypothetical_sensitivity_only,
                       assumptions_and_limitations, engine_version,
                       data_origin::text AS data_origin, created_at
                FROM public.futureshield_scenario_runs
                WHERE user_id = :uid
                ORDER BY created_at DESC
                LIMIT 15
                """
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


@router.post("/financial-engine/scenarios/compare")
async def compare_scenarios_endpoint(
    payload: ScenarioComparisonRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    await _require_financial_consent(db, str(principal.user_id))
    result = compare_financial_scenarios(payload)

    base_run = (
        (
            await db.execute(
                text(
                    "SELECT id FROM public.financial_calculation_runs WHERE user_id = :uid ORDER BY created_at DESC LIMIT 1"
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    if base_run is not None and payload.tenures_years:
        await db.execute(
            text(
                """
                INSERT INTO public.financial_scenario_runs (
                  user_id, base_calculation_run_id, coverage_focus, annual_budget_inr,
                  annual_budget_status, selected_tenures_years, results_json, engine_version, data_origin
                )
                VALUES (
                  :uid, :bid, :cfoc, :bud, CAST(:bstat AS public.onboarding_field_status),
                  :tenures, CAST(:rjson AS jsonb), :ever, 'live_verified'
                )
                """
            ),
            {
                "uid": str(principal.user_id),
                "bid": str(base_run["id"]),
                "cfoc": result.coverage_focus,
                "bud": result.stated_budget_inr,
                "bstat": "zero"
                if result.stated_budget_status == "explicit_zero"
                else result.stated_budget_status,
                "tenures": payload.tenures_years[:4],
                "rjson": result.model_dump_json(),
                "ever": result.engine_version,
            },
        )

    return result.model_dump(mode="json")


@router.post("/future-shield/simulate", status_code=status.HTTP_201_CREATED)
async def simulate_futureshield_endpoint(
    payload: FutureShieldRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    await _require_financial_consent(db, str(principal.user_id))
    result = simulate_futureshield(payload)
    db_flag = {
        "resilient": "sustainable_in_scenario",
        "moderate_strain": "strained_in_scenario",
        "severe_strain": "unaffordable_in_scenario",
    }[result.stress_tier]
    scen_code = f"fs-{secrets.token_hex(6)}"

    row = (
        (
            await db.execute(
                text(
                    """
                INSERT INTO public.futureshield_scenario_runs (
                  scenario_code, user_id, income_shock_percent, expense_increase_percent,
                  tenure_years, proposed_cover_inr, baseline_shortfall_inr, stressed_shortfall_inr,
                  monthly_surplus_before_inr, monthly_surplus_after_inr, premium_affordability_flag,
                  is_hypothetical_sensitivity_only, assumptions_and_limitations, engine_version, data_origin
                )
                VALUES (
                  :scode, :uid, :ishock, :eshock, :ten, :pcov, :bshort, :sshort,
                  :sbefore, :safter, :pflag, true, :lims, :ever, 'live_verified'
                )
                RETURNING id, scenario_code, created_at
                """
                ),
                {
                    "scode": scen_code,
                    "uid": str(principal.user_id),
                    "ishock": payload.income_shock_percent,
                    "eshock": payload.expense_increase_percent,
                    "ten": payload.tenure_years,
                    "pcov": payload.proposed_cover_inr,
                    "bshort": max(
                        Decimal("0"),
                        payload.baseline_required_cover_inr - payload.existing_cover_inr,
                    ),
                    "sshort": result.stressed_protection_gap_inr,
                    "sbefore": result.baseline_monthly_surplus_inr,
                    "safter": result.post_premium_stressed_surplus_inr,
                    "pflag": db_flag,
                    "lims": [result.disclaimer] + result.limitations,
                    "ever": result.engine_version,
                },
            )
        )
        .mappings()
        .one()
    )

    return {
        "scenario_id": str(row["id"]),
        "scenario_code": row["scenario_code"],
        "created_at": row["created_at"],
        "simulation": result.model_dump(mode="json"),
    }
