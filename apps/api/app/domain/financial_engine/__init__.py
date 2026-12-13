"""Deterministic, versioned Python Financial Engine (`FIN-001`..`FIN-005`)."""

from app.domain.financial_engine.engine import (
    ENGINE_VERSION,
    calculate_financial_needs,
    compare_financial_scenarios,
    simulate_futureshield,
)
from app.domain.financial_engine.models import (
    AssumptionProfileKind,
    BreakdownItem,
    CoverageFocusKind,
    FinancialCalculationRequest,
    FinancialCalculationResult,
    FutureShieldRequest,
    FutureShieldResult,
    NumericFieldInput,
    ScenarioComparisonRequest,
    ScenarioComparisonResult,
)

__all__ = [
    "AssumptionProfileKind",
    "BreakdownItem",
    "CoverageFocusKind",
    "ENGINE_VERSION",
    "FinancialCalculationRequest",
    "FinancialCalculationResult",
    "FutureShieldRequest",
    "FutureShieldResult",
    "NumericFieldInput",
    "ScenarioComparisonRequest",
    "ScenarioComparisonResult",
    "calculate_financial_needs",
    "compare_financial_scenarios",
    "simulate_futureshield",
]
