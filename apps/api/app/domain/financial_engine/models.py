"""Typed Pydantic v2 contracts for NaviSuRe's deterministic financial engine."""

from __future__ import annotations

from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

FieldStatus = Literal["known", "explicit_zero", "unknown", "not_applicable", "not_provided"]
AssumptionProfileKind = Literal["conservative", "baseline", "extended_horizon"]
CoverageFocusKind = Literal["balanced_needs", "gap_closing", "hlv_full"]


class NumericFieldInput(BaseModel):
    """Explicit tri-state monetary/numeric input (Unknown MUST remain distinct from Explicit Zero)."""

    model_config = ConfigDict(extra="forbid")

    value: Decimal | None = Field(default=None, ge=Decimal("0"))
    status: FieldStatus = Field(default="not_provided")

    @model_validator(mode="after")
    def _validate_tri_state(self) -> NumericFieldInput:
        if self.status == "explicit_zero":
            if self.value is not None and self.value != Decimal("0"):
                raise ValueError("explicit_zero status requires value to be 0 or null")
            self.value = Decimal("0")
        elif self.status in ("unknown", "not_applicable", "not_provided"):
            self.value = None
        elif self.status == "known" and self.value is None:
            raise ValueError("known status requires a non-null numeric value")
        return self


class FinancialCalculationRequest(BaseModel):
    """Canonical inputs to the deterministic HLV, Needs Approach & Gap engine."""

    model_config = ConfigDict(extra="forbid")

    age_years: int | None = Field(default=None, ge=18, le=85)
    retirement_age: int = Field(default=60, ge=40, le=85)
    preferred_policy_duration_years: int = Field(default=25, ge=5, le=50)
    dependent_count: int = Field(default=0, ge=0, le=20)
    financially_supports_dependents: bool | None = None

    annual_income_inr: NumericFieldInput = Field(default_factory=NumericFieldInput)
    monthly_household_expenses_inr: NumericFieldInput = Field(default_factory=NumericFieldInput)
    outstanding_liabilities_inr: NumericFieldInput = Field(default_factory=NumericFieldInput)
    monthly_emi_inr: NumericFieldInput = Field(default_factory=NumericFieldInput)
    future_goals_target_inr: NumericFieldInput = Field(default_factory=NumericFieldInput)
    liquid_eligible_assets_inr: NumericFieldInput = Field(default_factory=NumericFieldInput)
    # Strictly isolated architectural guard: real estate/illiquid assets NEVER offset life cover!
    illiquid_property_assets_inr: NumericFieldInput = Field(default_factory=NumericFieldInput)
    existing_individual_cover_inr: NumericFieldInput = Field(default_factory=NumericFieldInput)
    existing_employer_cover_inr: NumericFieldInput = Field(default_factory=NumericFieldInput)
    annual_premium_budget_inr: NumericFieldInput = Field(default_factory=NumericFieldInput)

    assumption_profile: AssumptionProfileKind = Field(default="baseline")
    include_employer_group_cover: bool = Field(default=True)
    acknowledges_non_health_job_loss_boundary: bool = Field(default=True)


class BreakdownItem(BaseModel):
    item_key: str
    category: Literal[
        "obligation", "asset_offset", "existing_cover", "excluded_illiquid", "income_value"
    ]
    label: str
    amount_inr: Decimal
    counted_in_offset: bool
    note: str


class FinancialCalculationResult(BaseModel):
    engine_version: str
    computed_by: Literal["python_deterministic_engine"] = "python_deterministic_engine"
    assumption_profile: AssumptionProfileKind
    real_discount_rate_pct: Decimal
    hlv_cover_inr: Decimal
    needs_approach_cover_inr: Decimal
    recommended_cover_inr: Decimal
    liquid_offset_applied_inr: Decimal
    existing_cover_counted_inr: Decimal
    illiquid_property_excluded_inr: Decimal | None
    net_required_cover_inr: Decimal
    protection_gap_inr: Decimal
    indicative_annual_premium_mid_inr: Decimal = Decimal("0.00")
    affordability_band: Literal[
        "within_budget", "stretched", "exceeds_budget", "budget_not_provided"
    ]
    missing_inputs: list[str]
    unknown_inputs: list[str]
    assumptions: list[str]
    limitations: list[str]
    methodology_notes: list[str]
    breakdown: list[BreakdownItem]


class ScenarioComparisonRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    baseline_net_required_cover_inr: Decimal = Field(..., ge=Decimal("0"))
    baseline_gap_inr: Decimal = Field(..., ge=Decimal("0"))
    age_years: int = Field(default=34, ge=18, le=80)
    annual_premium_budget_inr: NumericFieldInput = Field(default_factory=NumericFieldInput)
    tenures_years: list[int] = Field(default_factory=lambda: [15, 20, 25, 30])
    assumption_profile: AssumptionProfileKind = Field(default="baseline")
    coverage_focus: CoverageFocusKind = Field(default="balanced_needs")


class ScenarioOptionOutput(BaseModel):
    option_id: str
    label: str
    tenure_years: int
    proposed_cover_inr: Decimal
    indicative_annual_premium_min_inr: Decimal
    indicative_annual_premium_max_inr: Decimal
    residual_gap_inr: Decimal
    affordability_status: Literal[
        "within_budget", "stretched", "exceeds_budget", "budget_not_provided"
    ]
    tradeoff_note: str


class UnavailableTenureOutput(BaseModel):
    tenure_years: int
    reason: str


class ScenarioComparisonResult(BaseModel):
    engine_version: str
    computed_by: Literal["python_deterministic_engine"] = "python_deterministic_engine"
    coverage_focus: CoverageFocusKind
    assumption_profile: AssumptionProfileKind
    stated_budget_inr: Decimal | None
    stated_budget_status: FieldStatus
    options: list[ScenarioOptionOutput]
    unavailable_tenures: list[UnavailableTenureOutput]
    caveat_banner: str
    limitations: list[str]


class FutureShieldRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    monthly_income_inr: Decimal = Field(..., gt=Decimal("0"))
    monthly_expenses_inr: Decimal = Field(..., ge=Decimal("0"))
    monthly_emi_inr: Decimal = Field(default=Decimal("0"), ge=Decimal("0"))
    liquid_savings_inr: Decimal = Field(default=Decimal("0"), ge=Decimal("0"))
    baseline_required_cover_inr: Decimal = Field(..., ge=Decimal("0"))
    existing_cover_inr: Decimal = Field(default=Decimal("0"), ge=Decimal("0"))

    income_shock_percent: Decimal = Field(..., ge=Decimal("0"), le=Decimal("90"))
    expense_increase_percent: Decimal = Field(..., ge=Decimal("0"), le=Decimal("150"))
    tenure_years: int = Field(..., ge=5, le=50)
    proposed_cover_inr: Decimal = Field(..., ge=Decimal("100000"), le=Decimal("500000000"))
    age_years: int = Field(default=35, ge=18, le=85)


class FutureShieldResult(BaseModel):
    engine_version: str
    computed_by: Literal["python_deterministic_engine"] = "python_deterministic_engine"
    is_hypothetical_sensitivity_only: Literal[True] = True
    baseline_monthly_surplus_inr: Decimal
    stressed_monthly_surplus_inr: Decimal
    monthly_shortfall_inr: Decimal
    emergency_runway_months: Decimal
    stressed_protection_gap_inr: Decimal
    estimated_proposed_monthly_premium_inr: Decimal
    post_premium_stressed_surplus_inr: Decimal
    stress_tier: Literal["resilient", "moderate_strain", "severe_strain"]
    disclaimer: str
    limitations: list[str]
