"""Deterministic Financial Engine & FutureShield unit tests (`FIN-001`..`FIN-005`)."""

from __future__ import annotations

from decimal import Decimal

import pytest
from pydantic import ValidationError

from app.domain.financial_engine import (
    ENGINE_VERSION,
    FinancialCalculationRequest,
    FutureShieldRequest,
    NumericFieldInput,
    ScenarioComparisonRequest,
    calculate_financial_needs,
    compare_financial_scenarios,
    simulate_futureshield,
)


def test_unknown_never_collapses_into_zero() -> None:
    with pytest.raises(ValidationError):
        NumericFieldInput(value=Decimal("100"), status="explicit_zero")

    unk = NumericFieldInput(value=Decimal("50000"), status="unknown")
    assert unk.value is None
    assert unk.status == "unknown"

    zero = NumericFieldInput(value=Decimal("0"), status="explicit_zero")
    assert zero.value == Decimal("0")
    assert zero.status == "explicit_zero"


def test_real_estate_never_offsets_cover_and_unknown_employer_cover_disclosed() -> None:
    req = FinancialCalculationRequest(
        age_years=34,
        retirement_age=60,
        preferred_policy_duration_years=25,
        dependent_count=2,
        financially_supports_dependents=True,
        annual_income_inr=NumericFieldInput(value=Decimal("1800000"), status="known"),
        monthly_household_expenses_inr=NumericFieldInput(value=Decimal("75000"), status="known"),
        outstanding_liabilities_inr=NumericFieldInput(value=Decimal("3000000"), status="known"),
        monthly_emi_inr=NumericFieldInput(value=Decimal("38000"), status="known"),
        future_goals_target_inr=NumericFieldInput(value=Decimal("4000000"), status="known"),
        liquid_eligible_assets_inr=NumericFieldInput(value=Decimal("1200000"), status="known"),
        illiquid_property_assets_inr=NumericFieldInput(value=Decimal("15000000"), status="known"),
        existing_individual_cover_inr=NumericFieldInput(value=Decimal("5000000"), status="known"),
        existing_employer_cover_inr=NumericFieldInput(status="unknown"),
        annual_premium_budget_inr=NumericFieldInput(value=Decimal("35000"), status="known"),
        assumption_profile="baseline",
        include_employer_group_cover=True,
    )
    res = calculate_financial_needs(req)

    assert res.engine_version == ENGINE_VERSION
    assert res.computed_by == "python_deterministic_engine"
    assert res.liquid_offset_applied_inr == Decimal("1200000.00")
    assert res.illiquid_property_excluded_inr == Decimal("15000000.00")
    # 1.5 Cr property CANNOT shrink net_required_cover_inr
    assert res.net_required_cover_inr == res.recommended_cover_inr - Decimal("1200000.00")
    assert res.protection_gap_inr == res.net_required_cover_inr - Decimal("5000000.00")
    assert "existing_employer_cover_inr" in res.unknown_inputs
    assert any("does not provide health insurance or job-loss" in lim for lim in res.limitations)


def test_employer_cover_toggle_deterministically_changes_gap_without_double_counting() -> None:
    base_kwargs = dict(
        age_years=32,
        annual_income_inr=NumericFieldInput(value=Decimal("1500000"), status="known"),
        monthly_household_expenses_inr=NumericFieldInput(value=Decimal("60000"), status="known"),
        outstanding_liabilities_inr=NumericFieldInput(value=Decimal("1000000"), status="known"),
        existing_individual_cover_inr=NumericFieldInput(value=Decimal("2500000"), status="known"),
        existing_employer_cover_inr=NumericFieldInput(value=Decimal("3000000"), status="known"),
    )
    with_emp = calculate_financial_needs(
        FinancialCalculationRequest(**base_kwargs, include_employer_group_cover=True)
    )
    without_emp = calculate_financial_needs(
        FinancialCalculationRequest(**base_kwargs, include_employer_group_cover=False)
    )
    assert without_emp.protection_gap_inr - with_emp.protection_gap_inr == Decimal("3000000.00")


def test_scenario_comparison_flags_overage_tenures() -> None:
    scen = compare_financial_scenarios(
        ScenarioComparisonRequest(
            baseline_net_required_cover_inr=Decimal("15000000"),
            baseline_gap_inr=Decimal("12000000"),
            age_years=50,
            annual_premium_budget_inr=NumericFieldInput(value=Decimal("45000"), status="known"),
            tenures_years=[20, 30, 40],
            coverage_focus="gap_closing",
        )
    )
    assert [o.tenure_years for o in scen.options] == [20, 30]
    assert [u.tenure_years for u in scen.unavailable_tenures] == [40]


def test_futureshield_preserves_hypothetical_only_boundary() -> None:
    fs = simulate_futureshield(
        FutureShieldRequest(
            monthly_income_inr=Decimal("150000"),
            monthly_expenses_inr=Decimal("70000"),
            monthly_emi_inr=Decimal("35000"),
            liquid_savings_inr=Decimal("600000"),
            baseline_required_cover_inr=Decimal("20000000"),
            existing_cover_inr=Decimal("5000000"),
            income_shock_percent=Decimal("40"),
            expense_increase_percent=Decimal("15"),
            tenure_years=25,
            proposed_cover_inr=Decimal("15000000"),
        )
    )
    assert fs.is_hypothetical_sensitivity_only is True
    assert fs.baseline_monthly_surplus_inr == Decimal("45000.00")
    assert fs.stressed_monthly_surplus_inr == Decimal("-25500.00")
    assert fs.monthly_shortfall_inr == Decimal("25500.00")
    assert fs.stress_tier == "severe_strain"
    assert "not a guaranteed forecast" in fs.disclaimer
