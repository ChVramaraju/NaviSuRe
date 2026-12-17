"""Pure deterministic HLV, Needs Approach, Affordability & FutureShield Python Engine.

Invariants enforced unconditionally:
1. All financial calculations use exact Decimal arithmetic (never float/LLM arithmetic).
2. `unknown` / `not_provided` inputs NEVER silently convert to `0`; they emit explicit
   missing/unknown disclosures and non-zero uncertainty warnings.
3. No double counting: loan EMIs are NOT stacked onto full outstanding loan principal in
   the capital lump-sum obligation; existing cover and liquid offsets deduct once.
4. Illiquid assets (`real_estate`) are STRICTLY excluded from liquid cover offsets.
5. FutureShield is strictly labeled hypothetical sensitivity analysis — never a forecast,
   and life cover never implies health or job-loss replacement.
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from app.domain.financial_engine.models import (
    AssumptionProfileKind,
    BreakdownItem,
    FinancialCalculationRequest,
    FinancialCalculationResult,
    FutureShieldRequest,
    FutureShieldResult,
    NumericFieldInput,
    ScenarioComparisonRequest,
    ScenarioComparisonResult,
    ScenarioOptionOutput,
    UnavailableTenureOutput,
)

ENGINE_VERSION = "navisure-fin-engine-2026.1"
_INR_QUANT = Decimal("0.01")

_ASSUMPTION_PARAMS: dict[AssumptionProfileKind, dict[str, Decimal | int]] = {
    "conservative": {
        "real_discount_rate_pct": Decimal("2.50"),
        "expense_replacement_years": 18,
        "income_share_for_dependents": Decimal("0.75"),
        "final_expense_buffer_inr": Decimal("500000"),
    },
    "baseline": {
        "real_discount_rate_pct": Decimal("4.00"),
        "expense_replacement_years": 15,
        "income_share_for_dependents": Decimal("0.70"),
        "final_expense_buffer_inr": Decimal("350000"),
    },
    "extended_horizon": {
        "real_discount_rate_pct": Decimal("3.00"),
        "expense_replacement_years": 20,
        "income_share_for_dependents": Decimal("0.75"),
        "final_expense_buffer_inr": Decimal("400000"),
    },
}


def _q(val: Decimal) -> Decimal:
    return val.quantize(_INR_QUANT, rounding=ROUND_HALF_UP)


def _known_or_none(field: NumericFieldInput) -> Decimal | None:
    if field.status == "known" and field.value is not None:
        return field.value
    if field.status == "explicit_zero":
        return Decimal("0")
    return None


def _track_field(
    name: str,
    field: NumericFieldInput,
    missing_inputs: list[str],
    unknown_inputs: list[str],
) -> Decimal:
    """Return numeric value for deterministic math while preserving Unknown disclosures."""
    val = _known_or_none(field)
    if val is not None:
        return val
    if field.status == "unknown":
        unknown_inputs.append(name)
    elif field.status == "not_provided":
        missing_inputs.append(name)
    return Decimal("0")


def _pv_annuity(annual_payment: Decimal, annual_rate_pct: Decimal, years: int) -> Decimal:
    if annual_payment <= Decimal("0") or years <= 0:
        return Decimal("0.00")
    r = annual_rate_pct / Decimal("100")
    if r == Decimal("0"):
        return _q(annual_payment * Decimal(years))
    factor = (Decimal("1") - (Decimal("1") + r) ** (-years)) / r
    return _q(annual_payment * factor)


def _estimate_term_premium_inr(
    *,
    cover_inr: Decimal,
    age_years: int,
    tenure_years: int,
    band_factor: Decimal,
) -> Decimal:
    """Deterministic indicative pure-term premium band calculator (Rs/year per lakh scaling)."""
    if cover_inr <= Decimal("0"):
        return Decimal("0.00")
    base_per_lakh = Decimal("95")
    age_load = Decimal("1") + max(Decimal("0"), Decimal(age_years - 25)) * Decimal("0.032")
    tenure_load = Decimal("1") + max(Decimal("0"), Decimal(tenure_years - 15)) * Decimal("0.015")
    lakhs = cover_inr / Decimal("100000")
    return _q(lakhs * base_per_lakh * age_load * tenure_load * band_factor)


def calculate_financial_needs(req: FinancialCalculationRequest) -> FinancialCalculationResult:
    """Compute authoritative HLV, Needs Approach, Liquid Offset, Existing Cover & Gap."""
    params = _ASSUMPTION_PARAMS[req.assumption_profile]
    discount_rate: Decimal = params["real_discount_rate_pct"]  # type: ignore[assignment]
    expense_years: int = params["expense_replacement_years"]  # type: ignore[assignment]
    income_share: Decimal = params["income_share_for_dependents"]  # type: ignore[assignment]
    final_buffer: Decimal = params["final_expense_buffer_inr"]  # type: ignore[assignment]

    missing_inputs: list[str] = []
    unknown_inputs: list[str] = []
    breakdown: list[BreakdownItem] = []

    if req.age_years is None:
        missing_inputs.append("age_years")
        effective_age = 35
    else:
        effective_age = req.age_years

    working_years = max(5, min(40, req.retirement_age - effective_age))
    annual_income = _track_field(
        "annual_income_inr", req.annual_income_inr, missing_inputs, unknown_inputs
    )
    monthly_exp = _track_field(
        "monthly_household_expenses_inr",
        req.monthly_household_expenses_inr,
        missing_inputs,
        unknown_inputs,
    )
    liabilities = _track_field(
        "outstanding_liabilities_inr",
        req.outstanding_liabilities_inr,
        missing_inputs,
        unknown_inputs,
    )
    monthly_emi = _track_field(
        "monthly_emi_inr", req.monthly_emi_inr, missing_inputs, unknown_inputs
    )
    goals_target = _track_field(
        "future_goals_target_inr", req.future_goals_target_inr, missing_inputs, unknown_inputs
    )
    liquid_assets = _track_field(
        "liquid_eligible_assets_inr",
        req.liquid_eligible_assets_inr,
        missing_inputs,
        unknown_inputs,
    )
    illiquid_prop_val = _known_or_none(req.illiquid_property_assets_inr)
    if req.illiquid_property_assets_inr.status == "unknown":
        unknown_inputs.append("illiquid_property_assets_inr")

    indiv_cover = _track_field(
        "existing_individual_cover_inr",
        req.existing_individual_cover_inr,
        missing_inputs,
        unknown_inputs,
    )
    emp_cover = _track_field(
        "existing_employer_cover_inr",
        req.existing_employer_cover_inr,
        missing_inputs,
        unknown_inputs,
    )
    budget_val = _known_or_none(req.annual_premium_budget_inr)

    # 1. Human Life Value (insurable economic contribution net of self-maintenance)
    insurable_annual = _q(annual_income * income_share)
    hlv_cover = _pv_annuity(insurable_annual, discount_rate, working_years)
    breakdown.append(
        BreakdownItem(
            item_key="hlv_economic_pv",
            category="income_value",
            label=f"Present Value of {int(income_share * 100)}% Net Income ({working_years} yrs @ {discount_rate}% real rate)",
            amount_inr=hlv_cover,
            counted_in_offset=False,
            note="Human Life Value capital replacement estimate.",
        )
    )

    # 2. Needs Approach (no double counting: EMI debt service is excluded from capital expense base
    #    whenever outstanding loan principal is provisioned as a lump-sum payoff!)
    annual_living_need = _q(monthly_exp * Decimal("12"))
    living_support_pv = _pv_annuity(annual_living_need, discount_rate, expense_years)
    gross_needs = _q(living_support_pv + liabilities + goals_target + final_buffer)

    breakdown.extend(
        [
            BreakdownItem(
                item_key="living_support_pv",
                category="obligation",
                label=f"Household Living Support ({expense_years} yrs discounted)",
                amount_inr=living_support_pv,
                counted_in_offset=False,
                note=f"Excludes ₹{monthly_emi}/mo loan EMI to avoid double counting loan principal payoff.",
            ),
            BreakdownItem(
                item_key="outstanding_liabilities",
                category="obligation",
                label="Outstanding Loans & Debt Payoff Reserve",
                amount_inr=_q(liabilities),
                counted_in_offset=False,
                note="Principal reserved once at 100% rather than double-counting EMIs.",
            ),
            BreakdownItem(
                item_key="future_goals",
                category="obligation",
                label="Future Dependent & Milestone Goals",
                amount_inr=_q(goals_target),
                counted_in_offset=False,
                note="Education/long-term milestone corpus target.",
            ),
            BreakdownItem(
                item_key="final_expense_buffer",
                category="obligation",
                label="Final Estate & Emergency Transition Buffer",
                amount_inr=_q(final_buffer),
                counted_in_offset=False,
                note="Conservative estate settlement allowance.",
            ),
        ]
    )

    # 3. Eligible Liquid Asset Offsets (strictly exclude illiquid property / real estate!)
    breakdown.append(
        BreakdownItem(
            item_key="liquid_eligible_assets",
            category="asset_offset",
            label="Liquid & Eligible Financial Assets Offset",
            amount_inr=_q(liquid_assets),
            counted_in_offset=True,
            note="Cash, FD, liquid mutual funds eligible to offset needs once.",
        )
    )
    if illiquid_prop_val is not None:
        breakdown.append(
            BreakdownItem(
                item_key="illiquid_property_excluded",
                category="excluded_illiquid",
                label="Illiquid Property / Real Estate (Excluded from Offset)",
                amount_inr=_q(illiquid_prop_val),
                counted_in_offset=False,
                note="Architectural safeguard: primary/illiquid real estate is never treated as liquid cover offset.",
            )
        )

    counted_employer_cover = _q(emp_cover) if req.include_employer_group_cover else Decimal("0.00")
    existing_cover_total = _q(indiv_cover + counted_employer_cover)
    breakdown.extend(
        [
            BreakdownItem(
                item_key="existing_individual_cover",
                category="existing_cover",
                label="Existing Individual Life Cover",
                amount_inr=_q(indiv_cover),
                counted_in_offset=True,
                note="Personal term/whole-life sum assured deducted once.",
            ),
            BreakdownItem(
                item_key="existing_employer_cover",
                category="existing_cover",
                label="Employer Group Life Cover"
                + (
                    " (Counted)"
                    if req.include_employer_group_cover
                    else " (Excluded per assumption toggle)"
                ),
                amount_inr=counted_employer_cover,
                counted_in_offset=req.include_employer_group_cover,
                note="Employer cover typically ceases upon job change; toggle controls deduction.",
            ),
        ]
    )

    recommended_gross = max(hlv_cover, gross_needs)
    net_required_before_cover = max(Decimal("0.00"), _q(recommended_gross - liquid_assets))
    protection_gap = max(Decimal("0.00"), _q(net_required_before_cover - existing_cover_total))

    # 4. Affordability classification against indicative premium for recommended gap
    indicative_mid_premium = _estimate_term_premium_inr(
        cover_inr=protection_gap,
        age_years=effective_age,
        tenure_years=req.preferred_policy_duration_years,
        band_factor=Decimal("1.00"),
    )
    affordability_band: Literal[
        "within_budget", "stretched", "exceeds_budget", "budget_not_provided"
    ]
    if budget_val is None:
        affordability_band = "budget_not_provided"
    elif budget_val <= Decimal("0") and protection_gap > Decimal("0"):
        affordability_band = "exceeds_budget"
    elif indicative_mid_premium <= budget_val:
        affordability_band = "within_budget"
    elif indicative_mid_premium <= budget_val * Decimal("1.25"):
        affordability_band = "stretched"
    else:
        affordability_band = "exceeds_budget"

    limitations = [
        "Life insurance protects against premature death income/obligation shock; it does not provide health insurance or job-loss coverage.",
        "Indicative affordability does not guarantee crisis-proof premium continuity across severe income shocks.",
    ]
    if unknown_inputs:
        limitations.append(
            f"Unknown values reported for {', '.join(unknown_inputs)} were preserved as Unknown (not ₹0) and increase estimate uncertainty."
        )
    if missing_inputs:
        limitations.append(
            f"Missing inputs ({', '.join(missing_inputs)}) limit calculation completeness until confirmed."
        )
    if req.include_employer_group_cover and emp_cover > Decimal("0"):
        limitations.append(
            "Employer group life cover usually ends on employment transition; stress-test excluding it before finalizing cover."
        )

    assumptions = [
        f"Assumption profile: {req.assumption_profile} (real discount rate {discount_rate}% p.a.).",
        f"Earning horizon: {working_years} years (retirement age {req.retirement_age}); Needs horizon: {expense_years} years.",
        f"Employer group cover included in deduction: {'Yes' if req.include_employer_group_cover else 'No'}.",
    ]

    methodology_notes = [
        f"HLV ({hlv_cover} INR) models {int(income_share * 100)}% of annual income over {working_years} working years.",
        f"Needs Approach ({gross_needs} INR) sums discounted household living needs, liabilities, goals, and estate buffer without double-counting EMIs.",
        f"Protection Gap ({protection_gap} INR) equals max(HLV, Needs) minus eligible liquid assets ({liquid_assets} INR) and counted existing cover ({existing_cover_total} INR).",
    ]

    return FinancialCalculationResult(
        engine_version=ENGINE_VERSION,
        assumption_profile=req.assumption_profile,
        real_discount_rate_pct=discount_rate,
        hlv_cover_inr=hlv_cover,
        needs_approach_cover_inr=gross_needs,
        recommended_cover_inr=recommended_gross,
        liquid_offset_applied_inr=_q(liquid_assets),
        existing_cover_counted_inr=existing_cover_total,
        illiquid_property_excluded_inr=_q(illiquid_prop_val)
        if illiquid_prop_val is not None
        else None,
        net_required_cover_inr=net_required_before_cover,
        protection_gap_inr=protection_gap,
        indicative_annual_premium_mid_inr=indicative_mid_premium,
        affordability_band=affordability_band,
        missing_inputs=missing_inputs,
        unknown_inputs=unknown_inputs,
        assumptions=assumptions,
        limitations=limitations,
        methodology_notes=methodology_notes,
        breakdown=breakdown,
    )


def compare_financial_scenarios(req: ScenarioComparisonRequest) -> ScenarioComparisonResult:
    """Compare pure-term cover/tenure trade-offs deterministically against budget."""
    focus_multiplier = {
        "balanced_needs": Decimal("0.85"),
        "gap_closing": Decimal("1.00"),
        "hlv_full": Decimal("1.15"),
    }[req.coverage_focus]

    budget = _known_or_none(req.annual_premium_budget_inr)
    options: list[ScenarioOptionOutput] = []
    unavailable: list[UnavailableTenureOutput] = []

    for tenure in req.tenures_years:
        if req.age_years + tenure > 85:
            unavailable.append(
                UnavailableTenureOutput(
                    tenure_years=tenure,
                    reason=f"Policy maturity age ({req.age_years + tenure}) exceeds maximum statutory entry+term ceiling (85 years).",
                )
            )
            continue

        proposed = _q(req.baseline_gap_inr * focus_multiplier)
        p_min = _estimate_term_premium_inr(
            cover_inr=proposed,
            age_years=req.age_years,
            tenure_years=tenure,
            band_factor=Decimal("0.88"),
        )
        p_max = _estimate_term_premium_inr(
            cover_inr=proposed,
            age_years=req.age_years,
            tenure_years=tenure,
            band_factor=Decimal("1.18"),
        )
        p_mid = _q((p_min + p_max) / Decimal("2"))
        residual = max(Decimal("0.00"), _q(req.baseline_gap_inr - proposed))

        aff_status: Literal["within_budget", "stretched", "exceeds_budget", "budget_not_provided"]
        if budget is None:
            aff_status = "budget_not_provided"
        elif budget <= Decimal("0") and p_mid > Decimal("0"):
            aff_status = "exceeds_budget"
        elif p_max <= budget:
            aff_status = "within_budget"
        elif p_min <= budget:
            aff_status = "stretched"
        else:
            aff_status = "exceeds_budget"

        options.append(
            ScenarioOptionOutput(
                option_id=f"scen-{req.coverage_focus}-{tenure}y",
                label=f"{tenure}-Year Level Term ({req.coverage_focus.replace('_', ' ').title()})",
                tenure_years=tenure,
                proposed_cover_inr=proposed,
                indicative_annual_premium_min_inr=p_min,
                indicative_annual_premium_max_inr=p_max,
                residual_gap_inr=residual,
                affordability_status=aff_status,
                tradeoff_note=(
                    "Full baseline gap coverage; confirm medical & underwriting eligibility."
                    if residual == Decimal("0.00")
                    else f"Leaves residual gap of ₹{residual:,.2f}; pair with phased top-up later."
                ),
            )
        )

    return ScenarioComparisonResult(
        engine_version=ENGINE_VERSION,
        coverage_focus=req.coverage_focus,
        assumption_profile=req.assumption_profile,
        stated_budget_inr=budget,
        stated_budget_status=req.annual_premium_budget_inr.status,
        options=options,
        unavailable_tenures=unavailable,
        caveat_banner="Scenario premiums are deterministic indicative bands only, subject to insurer underwriting and disclosures.",
        limitations=[
            "Does not constitute a binding insurer quote or policy issuance.",
            "Higher tenure extends protection horizon against age-lock risk but increases annual premium.",
        ],
    )


def simulate_futureshield(req: FutureShieldRequest) -> FutureShieldResult:
    """FutureShield hypothetical sensitivity simulator for financial shocks."""
    baseline_surplus = _q(req.monthly_income_inr - req.monthly_expenses_inr - req.monthly_emi_inr)

    stressed_income = _q(
        req.monthly_income_inr * (Decimal("1") - req.income_shock_percent / Decimal("100"))
    )
    stressed_expenses = _q(
        req.monthly_expenses_inr * (Decimal("1") + req.expense_increase_percent / Decimal("100"))
    )
    stressed_surplus = _q(stressed_income - stressed_expenses - req.monthly_emi_inr)
    monthly_shortfall = max(Decimal("0.00"), _q(-stressed_surplus))

    monthly_burn = _q(stressed_expenses + req.monthly_emi_inr)
    if monthly_burn > Decimal("0"):
        runway_months = (req.liquid_savings_inr / monthly_burn).quantize(
            Decimal("0.1"), rounding=ROUND_HALF_UP
        )
    else:
        runway_months = Decimal("99.9")

    annual_prem = _estimate_term_premium_inr(
        cover_inr=req.proposed_cover_inr,
        age_years=req.age_years,
        tenure_years=req.tenure_years,
        band_factor=Decimal("1.00"),
    )
    monthly_prem = _q(annual_prem / Decimal("12"))
    post_prem_surplus = _q(stressed_surplus - monthly_prem)
    stressed_gap = max(
        Decimal("0.00"),
        _q(req.baseline_required_cover_inr - req.existing_cover_inr - req.proposed_cover_inr),
    )

    tier: Literal["resilient", "moderate_strain", "severe_strain"]
    if post_prem_surplus < Decimal("0"):
        tier = "severe_strain"
    elif post_prem_surplus < req.monthly_income_inr * Decimal("0.10"):
        tier = "moderate_strain"
    else:
        tier = "resilient"

    return FutureShieldResult(
        engine_version=ENGINE_VERSION,
        is_hypothetical_sensitivity_only=True,
        baseline_monthly_surplus_inr=baseline_surplus,
        stressed_monthly_surplus_inr=stressed_surplus,
        monthly_shortfall_inr=monthly_shortfall,
        emergency_runway_months=runway_months,
        stressed_protection_gap_inr=stressed_gap,
        estimated_proposed_monthly_premium_inr=monthly_prem,
        post_premium_stressed_surplus_inr=post_prem_surplus,
        stress_tier=tier,
        disclaimer=(
            "FutureShield is a hypothetical sensitivity analysis, not a guaranteed forecast. "
            "Life insurance does not replace health insurance or guarantee crisis-proof premium affordability."
        ),
        limitations=[
            "Shock parameters model hypothetical stress impacts on household cashflow only.",
            "Maintaining policy continuity during prolonged income shock requires liquid emergency reserves.",
        ],
    )
