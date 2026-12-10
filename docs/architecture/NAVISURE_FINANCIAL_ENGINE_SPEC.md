# NaviSuRe Financial Engine Specification

## Ownership
A deterministic, versioned Python domain module owns authoritative financial calculations. The LLM may collect inputs and explain results but must not calculate or silently alter financial values.

## Inputs
Age/date of birth, occupation/employment, income, household expenses, assets/savings/investments, liabilities/EMIs, dependents, future goals and time horizons, existing life cover, premium commitments, retirement age, policy duration preference, budget, and explicitly recorded assumptions.

## Calculation outputs
- HLV estimate with method, assumptions, units, and version.
- Needs Approach estimate with itemized obligations, time horizons, eligible assets, liabilities, and existing cover.
- Required cover and protection gap.
- Affordability indicators and premium/coverage/tenure scenarios where supported by verified product data.
- Missing/invalid inputs and confidence/limitations.
- Reproducible calculation record with input snapshot and engine version.

## Controls
Validate units, ranges, dates, currency, missing values, and double counting. Keep gross/net assumptions explicit. Never treat all assets as automatically liquid/available. Avoid false precision. Separate life cover from health/job-loss benefits.

## Scenario analysis
FutureShield scenarios are hypothetical sensitivity analyses (e.g., income decrease or expense increase), not guaranteed forecasts or personalized investment advice. Show baseline, changed assumptions, delta, and limitations.

## Testing
Unit tests for formulas, boundary cases, invariants, rounding, missing inputs, and regression fixtures. Independently review calculation methodology before release. All outputs must be traceable to formula/version and inputs.
