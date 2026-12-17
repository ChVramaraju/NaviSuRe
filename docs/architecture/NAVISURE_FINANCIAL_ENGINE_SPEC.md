# NaviSuRe Financial Engine Specification

A deterministic, versioned Python domain module owns authoritative HLV, Needs Approach, protection gap, affordability and scenario calculations. The LLM may collect inputs and explain outputs but must not calculate or silently alter financial values.

Inputs: age/DOB, employment, income, household expenses, assets/savings/investments, liabilities/EMIs, dependents, goals/time horizons, existing cover, premium commitments, retirement age, duration preference, budget and explicit assumptions.

Outputs: method, assumptions, units, engine version, itemized obligations/assets/liabilities/existing cover, required cover, gap, affordability/scenarios where verified product data supports them, missing/invalid inputs and limitations. Validate units/ranges/dates/currency; avoid double counting and false precision; do not treat all assets as liquid. FutureShield is sensitivity analysis, not a guaranteed forecast. Test formulas, boundaries, invariants, rounding, missing data and regressions; independently review methodology before release.
