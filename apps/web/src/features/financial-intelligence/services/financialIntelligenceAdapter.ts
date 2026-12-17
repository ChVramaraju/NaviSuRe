import { ApiClientError, apiFetchJson } from "@navisure/api-client";
import type {
  ConsentRecord,
  FutureShieldScenarioInput,
} from "@navisure/shared-types";
import { z } from "zod";
import { resolveConfiguredLiveApiBaseUrl } from "@/services/live-adapter";
import { MOCK_CALCULATION_RUN } from "@/services/mock-data";
import { getNaviSureService, getServiceMode } from "@/services/service-provider";
import {
  calculationAssumptionsSchema,
  futureShieldScenarioRequestSchema,
  liveFinancialCalculationRunSchema,
  liveFutureShieldResponseSchema,
  liveScenarioComparisonSchema,
  scenarioComparisonRequestSchema,
  supplementalEngineInputsSchema,
} from "../model/financialIntelligenceSchemas";
import { evaluateFinancialAnalysisConsent } from "../model/hydrateCustomerEngineDraft";
import type {
  AssumptionProfileKind,
  CalculationAssumptionsInput,
  FinancialAdapterCallOptions,
  FinancialCalculationDisplayRun,
  FinancialEngineServiceResult,
  FutureShieldSensitivityRun,
  HydratedCustomerEngineDraft,
  ScenarioComparisonRequest,
  ScenarioComparisonResult,
  ScenarioCoverageFocus,
  ScenarioOptionItem,
  UnavailableScenarioTenure,
} from "../model/financialIntelligenceTypes";

const LIVE_DEFAULT_METHODOLOGY_NOTES = [
  "Authoritative deterministic HLV & Needs Approach outputs computed by the backend Python engine.",
  "Illiquid real estate assets remain excluded from liquid cover offsets.",
  "Life insurance covers mortality protection only — never medical hospitalization or involuntary job-loss income.",
];

const MOCK_DEFAULT_METHODOLOGY_NOTES = [
  "Deterministic HLV & Needs Approach belong to the backend Python financial engine (Stage 3 / F8).",
  "Illiquid real estate assets are never deducted from life protection needs.",
  "Life insurance covers mortality protection only — never medical hospitalization or involuntary job-loss income.",
];

function resolveServiceMode(options?: FinancialAdapterCallOptions): "mock" | "live" {
  return options?.serviceMode ?? getServiceMode();
}

function resolveLiveBaseUrl(options?: FinancialAdapterCallOptions): string {
  return resolveConfiguredLiveApiBaseUrl(options?.liveApiBaseUrl);
}

function toBackendNumericField(
  field: { value?: number | null; status?: string } | undefined,
  fallbackValue: number | null = null,
) {
  const status = field?.status ?? (fallbackValue !== null ? "known" : "not_provided");
  if (status === "known") {
    const val = field?.value ?? fallbackValue ?? 0;
    return { value: String(val), status: "known" };
  }
  if (status === "zero" || status === "explicit_zero") {
    return { value: "0", status: "explicit_zero" };
  }
  return { value: null, status };
}

function toAnnualIncomeBackendField(draft: HydratedCustomerEngineDraft) {
  const field = draft.reusedFromF4AndF2C.monthlyIncomeInr;
  if (field.status === "known" && field.value !== null) {
    const factor = draft.reusedFromF4AndF2C.incomeFrequency.value === "annual" ? 1 : 12;
    return { value: String(field.value * factor), status: "known" };
  }
  return toBackendNumericField(field);
}

function adaptFastApiCalculationResponse(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const obj = raw as Record<string, unknown>;
  if ("runId" in obj && "provenance" in obj) return raw;
  const calc = (obj.calculation as Record<string, unknown> | undefined) ?? obj;
  if (!("engine_version" in calc) && !("hlv_recommended_cover_inr" in calc) && !("hlv_cover_inr" in calc)) {
    return raw;
  }
  const hlv = Number(calc.hlv_cover_inr ?? calc.hlv_recommended_cover_inr ?? 0);
  const needs = Number(calc.needs_approach_cover_inr ?? 0);
  const netReq = Number(calc.net_required_cover_inr ?? needs);
  const gap = Number(calc.protection_gap_inr ?? netReq);
  const liqOff = Number(calc.liquid_offset_applied_inr ?? calc.eligible_liquid_assets_offset_inr ?? 0);
  const existOff = Number(calc.existing_cover_counted_inr ?? calc.existing_life_cover_offset_inr ?? 0);
  const estPrem = Number(calc.indicative_annual_premium_mid_inr ?? calc.estimated_annual_premium_inr ?? 0);
  const rawAff = String(
    calc.affordability_band ??
      (calc.assumptions_json && typeof calc.assumptions_json === "object"
        ? (calc.assumptions_json as Record<string, unknown>).affordability_band
        : undefined) ??
      calc.affordability_status ??
      "budget_not_provided",
  );
  const aff =
    rawAff === "within_budget" ||
    rawAff === "stretched" ||
    rawAff === "exceeds_budget" ||
    rawAff === "budget_not_provided"
      ? rawAff
      : "budget_not_provided";
  return {
    runId: String(obj.run_id ?? obj.id ?? "live-run"),
    profileSnapshotId: String(obj.run_code ?? "live-snapshot"),
    hlvRecommendedCoverInr: hlv,
    needsApproachCoverInr: needs,
    itemizedBreakdown: {
      incomeReplacementInr: Number(calc.income_replacement_inr ?? hlv),
      liabilitiesToClearInr: Number(calc.liabilities_to_clear_inr ?? 0),
      educationAndLongTermGoalsInr: Number(calc.education_and_long_term_goals_inr ?? 0),
      eligibleLiquidAssetsOffsetInr: liqOff,
      existingLifeCoverOffsetInr: existOff,
    },
    netRequiredCoverInr: netReq,
    protectionGapInr: gap,
    recommendedTenureYears: Number(calc.recommended_tenure_years ?? 25),
    estimatedAffordablePremiumInr: estPrem,
    affordabilityStatus: aff,
    provenance: {
      engineVersion: String(calc.engine_version ?? "navisure-fin-engine-2026.1"),
      computedBy: String(calc.computed_by ?? "python_deterministic_engine"),
      computedAt: String(obj.created_at ?? new Date().toISOString()),
      assumptions: {
        assumptionProfile: String(calc.assumption_profile ?? "baseline"),
        illiquidRealEstateExcludedFromOffset: true,
        employerGroupCoverExcludedLongTermWarning: true,
      },
      missingInputs: Array.isArray(calc.missing_inputs) ? calc.missing_inputs : [],
      limitations: Array.isArray(calc.limitations) ? calc.limitations : [],
      dataOrigin: "live_verified",
    },
  };
}

function adaptFastApiScenarioResponse(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const obj = raw as Record<string, unknown>;
  if ("comparisonId" in obj && "options" in obj) return raw;
  if (!("engine_version" in obj) || !Array.isArray(obj.options)) return raw;
  return {
    comparisonId: `cmp-${Date.now()}`,
    baselineRunId: "live-baseline",
    computedAt: new Date().toISOString(),
    engineVersion: String(obj.engine_version ?? "navisure-fin-engine-2026.1"),
    computedBy: String(obj.computed_by ?? "python_deterministic_engine"),
    dataOrigin: "live_verified",
    statedBudgetInr: obj.stated_budget_inr !== null ? Number(obj.stated_budget_inr) : null,
    statedBudgetStatus: String(obj.stated_budget_status ?? "not_provided"),
    coverageFocus: obj.coverage_focus ? String(obj.coverage_focus) : "balanced_needs",
    options: (obj.options as Array<Record<string, unknown>>).map((opt) => ({
      optionId: String(opt.option_id ?? "opt"),
      label: String(opt.label ?? "Option"),
      tenureYears: Number(opt.tenure_years ?? 25),
      proposedCoverInr: Number(opt.proposed_cover_inr ?? 0),
      indicativeAnnualPremiumMinInr: Number(opt.indicative_annual_premium_min_inr ?? 0),
      indicativeAnnualPremiumMaxInr: Number(opt.indicative_annual_premium_max_inr ?? 0),
      residualGapInr: Number(opt.residual_gap_inr ?? 0),
      affordabilityStatus: String(opt.affordability_status ?? "budget_not_provided"),
      assumptionProfile: String(obj.assumption_profile ?? "baseline"),
      coverageFocus: obj.coverage_focus ? String(obj.coverage_focus) : "balanced_needs",
      deltaFromBaselineSummary: String(opt.tradeoff_note ?? "Deterministic scenario option"),
      tradeoffNote: String(opt.tradeoff_note ?? ""),
    })),
    unavailableTenures: Array.isArray(obj.unavailable_tenures)
      ? (obj.unavailable_tenures as Array<Record<string, unknown>>).map((u) => ({
          tenureYears: Number(u.tenure_years ?? 40),
          reason: String(u.reason ?? "Exceeds maximum policy age."),
        }))
      : [],
    caveatBanner: String(obj.caveat_banner ?? "Indicative premium ranges only."),
    limitations: Array.isArray(obj.limitations) ? obj.limitations : [],
  };
}

function adaptFastApiFutureShieldResponse(
  raw: unknown,
  input: FutureShieldScenarioInput,
  baselineGapInr = 0,
): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const obj = raw as Record<string, unknown>;
  if ("scenarioId" in obj && "baselineShortfallInr" in obj) return raw;
  const sim = obj.simulation as Record<string, unknown> | undefined;
  if (!sim) return raw;
  const tier = String(sim.stress_tier ?? "moderate_strain");
  const flag =
    tier === "resilient"
      ? "sustainable_in_scenario"
      : tier === "severe_strain"
        ? "unaffordable_in_scenario"
        : "strained_in_scenario";
  return {
    scenarioId: String(obj.scenario_id ?? `fs-${Date.now()}`),
    input,
    baselineShortfallInr: Number(sim.baseline_protection_gap_inr ?? baselineGapInr),
    stressedShortfallInr: Number(sim.stressed_protection_gap_inr ?? 0),
    monthlySurplusBeforeInr: Number(sim.baseline_monthly_surplus_inr ?? 0),
    monthlySurplusAfterInr: Number(sim.post_premium_stressed_surplus_inr ?? 0),
    premiumAffordabilityFlag: flag,
    isHypotheticalSensitivityOnly: true,
    assumptionsAndLimitations: [
      String(sim.disclaimer ?? "Hypothetical sensitivity analysis only."),
      ...(Array.isArray(sim.limitations) ? (sim.limitations as string[]) : []),
    ],
    dataOrigin: "live_verified",
    computedAt: String(obj.created_at ?? new Date().toISOString()),
    engineVersion: String(sim.engine_version ?? "navisure-fin-engine-2026.1"),
    computedBy: String(sim.computed_by ?? "python_deterministic_engine"),
  };
}

function buildStaticFixtureRun(
  baseRun: typeof MOCK_CALCULATION_RUN,
  assumptionProfile: AssumptionProfileKind,
): FinancialCalculationDisplayRun {
  return {
    ...baseRun,
    provenance: {
      ...baseRun.provenance,
      engineVersion: "0.0.0-f3-mock-fixture",
      computedBy: "mock_deterministic_fixture",
      assumptions: {
        ...baseRun.provenance.assumptions,
        assumptionProfile,
        illiquidRealEstateExcludedFromOffset: true,
        employerGroupCoverExcludedLongTermWarning: true,
      },
      limitations: [
        "Synthetic Demo Calculation only — fixed demonstration fixture (syn-profile-001), never calculated from live personalized engine rules or verified financial advice.",
        ...baseRun.provenance.limitations,
      ],
      dataOrigin: "mock_adapter",
    },
    syntheticLabel: "Synthetic Demo Calculation",
    isAuthoritativeLiveResult: false,
    selectedAssumptionProfile: assumptionProfile,
    methodologyNotes: [...MOCK_DEFAULT_METHODOLOGY_NOTES],
    customerSessionNotices: [],
  };
}

function attachSessionNoticesToFixture(
  fixtureRun: FinancialCalculationDisplayRun,
  draft: HydratedCustomerEngineDraft,
  overrideTimestamp: string,
): FinancialCalculationDisplayRun {
  const notices: string[] = [];

  if (draft.sourceOrigin === "session_onboarding") {
    const label = draft.displayName ?? "your session onboarding draft";
    notices.push(
      `Static Synthetic Demo Fixture (${fixtureRun.profileSnapshotId}): Numeric values shown come from a precomputed demonstration profile and were NOT calculated from ${label}'s edited session values. Personalized Python engine calculations run in Stage 3 / F8.`,
    );
  } else {
    notices.push(
      `Static Synthetic Demo Fixture (${fixtureRun.profileSnapshotId}): Displaying precomputed synthetic baseline numbers because no session onboarding entries exist yet.`,
    );
  }

  const empField = draft.reusedFromF4AndF2C.hasEmployerLifeInsurance;
  const employerCoverAbsent = empField.status === "known" && empField.value === false;
  if (!employerCoverAbsent) {
    notices.push(
      empField.status === "unknown" || empField.status === "not_provided"
        ? "Employer life cover presence is Unknown/Not Provided in session — group-cover portability caution remains active."
        : "Employer-linked group life cover ends upon changing employers; baseline fixture flags employer cover separately.",
    );
  }

  if (draft.unknownFields.length > 0) {
    notices.push(
      `Preserved Unknown (Not Zero) session fields without zero-substitution: ${draft.unknownFields.join(", ")}.`,
    );
  }

  if (draft.missingOrIncompleteFields.length > 0) {
    notices.push(
      `Session fields still incomplete/not provided: ${draft.missingOrIncompleteFields.join(", ")}.`,
    );
  }

  return {
    ...fixtureRun,
    provenance: {
      ...fixtureRun.provenance,
      computedAt: overrideTimestamp,
    },
    customerSessionNotices: notices,
  };
}

function normalizeLiveCalculationRun(
  raw: z.infer<typeof liveFinancialCalculationRunSchema>,
): FinancialCalculationDisplayRun {
  const profileRaw = raw.provenance.assumptions["assumptionProfile"];
  const selectedAssumptionProfile: AssumptionProfileKind =
    profileRaw === "conservative" || profileRaw === "extended_horizon"
      ? profileRaw
      : "baseline";

  return {
    ...raw,
    syntheticLabel: null,
    isAuthoritativeLiveResult: true,
    selectedAssumptionProfile,
    methodologyNotes: [...LIVE_DEFAULT_METHODOLOGY_NOTES],
    customerSessionNotices: [],
  };
}

/**
 * Curated precomputed synthetic fixture catalog keyed by assumption profile.
 * Internally self-consistent for syn-profile-001 — never overwritten by contradictory session tenures.
 */
const PRECOMPUTED_FIXTURE_RUNS: Record<AssumptionProfileKind, FinancialCalculationDisplayRun> = {
  baseline: buildStaticFixtureRun(MOCK_CALCULATION_RUN, "baseline"),
  conservative: buildStaticFixtureRun(
    {
      ...MOCK_CALCULATION_RUN,
      runId: "syn-calc-conservative-002",
      hlvRecommendedCoverInr: 23_200_000,
      needsApproachCoverInr: 22_000_000,
      netRequiredCoverInr: 22_000_000,
      protectionGapInr: 20_000_000,
      recommendedTenureYears: 28,
      estimatedAffordablePremiumInr: 28_900,
      affordabilityStatus: "within_budget",
      provenance: {
        ...MOCK_CALCULATION_RUN.provenance,
        assumptions: {
          realDiscountRatePercent: 1.5,
          illiquidRealEstateExcludedFromOffset: true,
          employerGroupCoverExcludedLongTermWarning: true,
        },
      },
    },
    "conservative",
  ),
  extended_horizon: buildStaticFixtureRun(
    {
      ...MOCK_CALCULATION_RUN,
      runId: "syn-calc-extended-003",
      hlvRecommendedCoverInr: 24_800_000,
      needsApproachCoverInr: 23_500_000,
      netRequiredCoverInr: 23_500_000,
      protectionGapInr: 21_500_000,
      recommendedTenureYears: 32,
      estimatedAffordablePremiumInr: 31_400,
      affordabilityStatus: "within_budget",
      provenance: {
        ...MOCK_CALCULATION_RUN.provenance,
        assumptions: {
          realDiscountRatePercent: 2.0,
          extendedHorizonYears: 32,
          illiquidRealEstateExcludedFromOffset: true,
          employerGroupCoverExcludedLongTermWarning: true,
        },
      },
    },
    "extended_horizon",
  ),
};

interface ScenarioFixtureTemplate {
  optionId: string;
  label: string;
  tenureYears: number;
  proposedCoverInr: number;
  indicativeAnnualPremiumMinInr: number;
  indicativeAnnualPremiumMaxInr: number;
  residualGapInr: number;
  deltaFromBaselineSummary: string;
  tradeoffNote: string;
}

const SCENARIO_FIXTURES_BY_FOCUS: Record<ScenarioCoverageFocus, ScenarioFixtureTemplate[]> = {
  balanced_needs: [
    {
      optionId: "syn-scen-bal-15yr",
      label: "15-Year Core Debt & Income Cushion",
      tenureYears: 15,
      proposedCoverInr: 15_000_000,
      indicativeAnnualPremiumMinInr: 14_500,
      indicativeAnnualPremiumMaxInr: 18_200,
      residualGapInr: 5_350_000,
      deltaFromBaselineSummary:
        "Synthetic ₹1.50 Cr 15-yr tier — prioritizes immediate liabilities over full horizon.",
      tradeoffNote: "Lower outlay than retirement-aligned terms; leaves later years uncovered.",
    },
    {
      optionId: "syn-scen-bal-20yr",
      label: "20-Year Family Milestone Coverage",
      tenureYears: 20,
      proposedCoverInr: 18_350_000,
      indicativeAnnualPremiumMinInr: 19_800,
      indicativeAnnualPremiumMaxInr: 24_500,
      residualGapInr: 2_000_000,
      deltaFromBaselineSummary:
        "Synthetic ₹1.84 Cr 20-yr tier — targets dependent education window.",
      tradeoffNote: "Balances milestone cover while staying below longer 28-yr premiums.",
    },
    {
      optionId: "syn-scen-bal-28yr",
      label: "28-Year Retirement-Aligned Needs Cover",
      tenureYears: 28,
      proposedCoverInr: 20_350_000,
      indicativeAnnualPremiumMinInr: 24_800,
      indicativeAnnualPremiumMaxInr: 29_900,
      residualGapInr: 0,
      deltaFromBaselineSummary:
        "Synthetic ₹2.04 Cr 28-yr tier — aligns policy expiry with age-60 fixture target.",
      tradeoffNote: "Closes synthetic fixture gap with higher multi-decade premium commitment.",
    },
    {
      optionId: "syn-scen-bal-35yr",
      label: "35-Year Extended Dependency Protection",
      tenureYears: 35,
      proposedCoverInr: 21_500_000,
      indicativeAnnualPremiumMinInr: 32_500,
      indicativeAnnualPremiumMaxInr: 39_800,
      residualGapInr: 0,
      deltaFromBaselineSummary:
        "Synthetic ₹2.15 Cr 35-yr tier — longest fixed horizon in fixture catalog.",
      tradeoffNote: "Significantly higher annual outlay; may strain conservative cashflow.",
    },
  ],
  gap_closing: [
    {
      optionId: "syn-scen-gap-15yr",
      label: "15-Year Exact Protection Gap Bridge",
      tenureYears: 15,
      proposedCoverInr: 18_350_000,
      indicativeAnnualPremiumMinInr: 17_200,
      indicativeAnnualPremiumMaxInr: 21_400,
      residualGapInr: 0,
      deltaFromBaselineSummary:
        "Synthetic ₹1.84 Cr 15-yr gap-closing tier — matches net protection gap.",
      tradeoffNote: "Covers net shortfall quickly at moderate premium, shorter horizon.",
    },
    {
      optionId: "syn-scen-gap-20yr",
      label: "20-Year Full Gap Replacement Tier",
      tenureYears: 20,
      proposedCoverInr: 18_350_000,
      indicativeAnnualPremiumMinInr: 19_800,
      indicativeAnnualPremiumMaxInr: 24_500,
      residualGapInr: 0,
      deltaFromBaselineSummary:
        "Synthetic ₹1.84 Cr 20-yr gap-closing tier — zero residual fixture gap.",
      tradeoffNote: "Extends gap protection across child higher-education horizon.",
    },
    {
      optionId: "syn-scen-gap-28yr",
      label: "28-Year Sustained Gap Coverage",
      tenureYears: 28,
      proposedCoverInr: 18_350_000,
      indicativeAnnualPremiumMinInr: 22_900,
      indicativeAnnualPremiumMaxInr: 27_600,
      residualGapInr: 0,
      deltaFromBaselineSummary:
        "Synthetic ₹1.84 Cr 28-yr gap-closing tier — avoids reliance on temporary employer cover.",
      tradeoffNote: "Lower than ₹2.04 Cr gross needs tier while neutralizing baseline gap.",
    },
    {
      optionId: "syn-scen-gap-35yr",
      label: "35-Year Long-Horizon Gap Shield",
      tenureYears: 35,
      proposedCoverInr: 18_350_000,
      indicativeAnnualPremiumMinInr: 28_400,
      indicativeAnnualPremiumMaxInr: 34_200,
      residualGapInr: 0,
      deltaFromBaselineSummary:
        "Synthetic ₹1.84 Cr 35-yr gap-closing tier — extended post-retirement buffer.",
      tradeoffNote: "Higher premium duration cost for extended horizon beyond age 60.",
    },
  ],
  hlv_full: [
    {
      optionId: "syn-scen-hlv-15yr",
      label: "15-Year HLV Ceiling Benchmark",
      tenureYears: 15,
      proposedCoverInr: 21_500_000,
      indicativeAnnualPremiumMinInr: 20_400,
      indicativeAnnualPremiumMaxInr: 25_200,
      residualGapInr: 0,
      deltaFromBaselineSummary:
        "Synthetic ₹2.15 Cr 15-yr HLV ceiling — full earnings-capitalization cover.",
      tradeoffNote: "Shorter horizon keeps HLV-scale annual premium within moderate range.",
    },
    {
      optionId: "syn-scen-hlv-20yr",
      label: "20-Year HLV Full Protection Benchmark",
      tenureYears: 20,
      proposedCoverInr: 21_500_000,
      indicativeAnnualPremiumMinInr: 23_100,
      indicativeAnnualPremiumMaxInr: 28_400,
      residualGapInr: 0,
      deltaFromBaselineSummary:
        "Synthetic ₹2.15 Cr 20-yr HLV ceiling — full income-value protection.",
      tradeoffNote: "Noticeably higher premium than balanced needs options.",
    },
    {
      optionId: "syn-scen-hlv-28yr",
      label: "28-Year Retirement-Aligned HLV Ceiling",
      tenureYears: 28,
      proposedCoverInr: 21_500_000,
      indicativeAnnualPremiumMinInr: 26_500,
      indicativeAnnualPremiumMaxInr: 32_100,
      residualGapInr: 0,
      deltaFromBaselineSummary:
        "Synthetic ₹2.15 Cr 28-yr HLV ceiling — covers full earning horizon to age 60.",
      tradeoffNote: "Premium sensitivity rises; check stated annual budget comfort carefully.",
    },
    {
      optionId: "syn-scen-hlv-35yr",
      label: "35-Year Extended HLV Ceiling",
      tenureYears: 35,
      proposedCoverInr: 21_500_000,
      indicativeAnnualPremiumMinInr: 32_500,
      indicativeAnnualPremiumMaxInr: 39_800,
      residualGapInr: 0,
      deltaFromBaselineSummary:
        "Synthetic ₹2.15 Cr 35-yr HLV ceiling — maximum fixture horizon.",
      tradeoffNote: "Highest annual outlay; exceeds typical conservative annual budget targets.",
    },
  ],
};

function classifyBudgetStatusFromFixtureBand(
  option: Pick<
    ScenarioOptionItem,
    "indicativeAnnualPremiumMinInr" | "indicativeAnnualPremiumMaxInr"
  >,
  budget: ScenarioComparisonRequest["annualPremiumBudget"],
): ScenarioOptionItem["affordabilityStatus"] {
  if (budget.status !== "known" || budget.value === null) {
    return budget.status === "zero" ? "exceeds_budget" : "budget_not_provided";
  }
  if (budget.value >= option.indicativeAnnualPremiumMaxInr) {
    return "within_budget";
  }
  if (budget.value >= option.indicativeAnnualPremiumMinInr) {
    return "stretched";
  }
  return "exceeds_budget";
}

function handleLiveError(
  err: unknown,
  endpointLabel: string,
): FinancialEngineServiceResult<never> {
  if (err instanceof ApiClientError) {
    return {
      ok: false,
      mode: "failed",
      statusCode: err.status,
      message: `${endpointLabel} returned HTTP ${err.status} (${err.code}). Entered inputs remain preserved locally.`,
    };
  }
  const detail = err instanceof Error ? err.message : "Network or service error.";
  return {
    ok: false,
    mode: "failed",
    message: `${endpointLabel} is unavailable (${detail}). Entered inputs remain preserved locally.`,
  };
}

export const financialEngineService = {
  /**
   * Executes or loads a deterministic Financial Needs Analysis run (`FIN-001`).
   * Enforces `financial_analysis` consent and strict Mock vs. Live separation.
   */
  async calculate(
    draft: HydratedCustomerEngineDraft,
    assumptions: CalculationAssumptionsInput,
    consents: ConsentRecord[],
    options?: FinancialAdapterCallOptions,
  ): Promise<FinancialEngineServiceResult<FinancialCalculationDisplayRun>> {
    const consentCheck = evaluateFinancialAnalysisConsent(consents);
    if (!consentCheck.allowed) {
      return {
        ok: false,
        mode: "consent_paused",
        message: consentCheck.message,
        recoveryRoute: consentCheck.recoveryRoute,
      };
    }

    const parsedAssumptions = calculationAssumptionsSchema.safeParse(assumptions);
    if (!parsedAssumptions.success) {
      return {
        ok: false,
        mode: "validation_error",
        message:
          parsedAssumptions.error.issues[0]?.message ??
          "Invalid calculation assumptions supplied.",
      };
    }

    const parsedSupplemental = supplementalEngineInputsSchema.safeParse(draft.supplemental);
    if (!parsedSupplemental.success) {
      return {
        ok: false,
        mode: "validation_error",
        message:
          parsedSupplemental.error.issues[0]?.message ??
          "Supplemental engine inputs violate bounds or Unknown/Zero rules.",
      };
    }

    const mode = resolveServiceMode(options);
    if (mode === "live") {
      const baseUrl = resolveLiveBaseUrl(options);
      if (!baseUrl) {
        return {
          ok: false,
          mode: "failed",
          message:
            "Live Python Financial Engine endpoint is not configured yet. Your confirmed inputs remain preserved in this session.",
        };
      }
      const hasAnyCoreInput =
        draft.reusedFromF4AndF2C.ageYears.status === "known" ||
        draft.reusedFromF4AndF2C.monthlyIncomeInr.status === "known" ||
        draft.reusedFromF4AndF2C.monthlyHouseholdExpensesInr.status === "known";
      if (!hasAnyCoreInput) {
        return {
          ok: false,
          mode: "validation_error",
          recoveryRoute: "/onboarding",
          message:
            "Customer onboarding profile has no age, income, or expense details yet. Complete Guided Onboarding first so the Python engine calculates from your actual details rather than synthetic assumptions.",
        };
      }
      try {
        const rawLive = await apiFetchJson<unknown>(
          { baseUrl },
          "/api/v1/financial-engine/runs",
          {
            method: "POST",
            body: JSON.stringify({
              age_years: draft.reusedFromF4AndF2C.ageYears.value,
              retirement_age: draft.reusedFromF4AndF2C.retirementAge ?? 60,
              preferred_policy_duration_years:
                draft.reusedFromF4AndF2C.preferredPolicyDurationYears ?? 25,
              dependent_count: draft.reusedFromF4AndF2C.dependentCount.value ?? 0,
              financially_supports_dependents:
                draft.reusedFromF4AndF2C.financiallySupportsDependents.value,
              annual_income_inr: toAnnualIncomeBackendField(draft),
              monthly_household_expenses_inr: toBackendNumericField(
                draft.reusedFromF4AndF2C.monthlyHouseholdExpensesInr,
              ),
              outstanding_liabilities_inr: toBackendNumericField(
                draft.reusedFromF4AndF2C.outstandingLoanBalanceInr,
              ),
              monthly_emi_inr: toBackendNumericField(draft.reusedFromF4AndF2C.monthlyEmiInr),
              future_goals_target_inr: toBackendNumericField(
                draft.supplemental.futureGoalsTarget,
              ),
              liquid_eligible_assets_inr: toBackendNumericField(
                draft.supplemental.liquidSavings,
              ),
              illiquid_property_assets_inr: toBackendNumericField(
                draft.supplemental.illiquidPropertyAssets,
              ),
              existing_individual_cover_inr: toBackendNumericField(
                draft.supplemental.individualCoverBreakdown,
              ),
              existing_employer_cover_inr: toBackendNumericField(
                draft.supplemental.employerGroupCoverBreakdown,
              ),
              annual_premium_budget_inr: toBackendNumericField(
                draft.supplemental.annualPremiumBudget,
              ),
              assumption_profile: parsedAssumptions.data.assumptionProfile,
              include_employer_group_cover: parsedAssumptions.data.includeEmployerGroupCover,
              acknowledges_non_health_job_loss_boundary:
                parsedAssumptions.data.acknowledgesNonHealthJobLossBoundary,
            }),
          },
        );
        const verified = liveFinancialCalculationRunSchema.safeParse(
          adaptFastApiCalculationResponse(rawLive),
        );
        if (!verified.success) {
          return {
            ok: false,
            mode: "failed",
            statusCode: 502,
            message:
              verified.error.issues[0]?.message ??
              "Live Financial Engine response failed required provenance contract validation.",
          };
        }
        return {
          ok: true,
          mode: "live_verified",
          dataOrigin: "live_verified",
          message: "Authoritative Python financial engine calculation completed.",
          data: normalizeLiveCalculationRun(verified.data),
        };
      } catch (err) {
        return handleLiveError(err, "Python Financial Engine API");
      }
    }

    const selectedFixture = PRECOMPUTED_FIXTURE_RUNS[parsedAssumptions.data.assumptionProfile];
    const runResult = attachSessionNoticesToFixture(
      selectedFixture,
      draft,
      new Date().toISOString(),
    );

    return {
      ok: true,
      mode: "mock_synthetic",
      dataOrigin: "mock_adapter",
      message:
        "Synthetic Demo Calculation loaded from static F3 demonstration fixture (syn-profile-001). Authoritative calculations belong to the Python engine (Stage 3 / F8).",
      data: runResult,
    };
  },

  /**
   * Lists calculation run history (`FIN-001` calculation audit table).
   */
  async listRuns(
    consents: ConsentRecord[],
    options?: FinancialAdapterCallOptions,
  ): Promise<FinancialEngineServiceResult<FinancialCalculationDisplayRun[]>> {
    const consentCheck = evaluateFinancialAnalysisConsent(consents);
    if (!consentCheck.allowed) {
      return {
        ok: false,
        mode: "consent_paused",
        message: consentCheck.message,
        recoveryRoute: consentCheck.recoveryRoute,
      };
    }

    const mode = resolveServiceMode(options);
    if (mode === "live") {
      const baseUrl = resolveLiveBaseUrl(options);
      if (!baseUrl) {
        return {
          ok: false,
          mode: "failed",
          message:
            "Live Financial Engine history endpoint is not configured yet (Stage 3 / Stage F8 pending).",
        };
      }
      try {
        const rawRuns = await apiFetchJson<unknown>(
          { baseUrl },
          "/api/v1/financial-engine/runs",
        );
        const adaptedRuns = Array.isArray(rawRuns)
          ? rawRuns.map(adaptFastApiCalculationResponse)
          : rawRuns;
        const verifiedList = z.array(liveFinancialCalculationRunSchema).safeParse(adaptedRuns);
        if (!verifiedList.success) {
          return {
            ok: false,
            mode: "failed",
            statusCode: 502,
            message:
              verifiedList.error.issues[0]?.message ??
              "Live Financial Engine history failed provenance contract validation.",
          };
        }
        return {
          ok: true,
          mode: "live_verified",
          dataOrigin: "live_verified",
          message: "Loaded verified financial calculation history.",
          data: verifiedList.data.map(normalizeLiveCalculationRun),
        };
      } catch (err) {
        return handleLiveError(err, "Financial Engine Run History API");
      }
    }

    const serviceRuns = await getNaviSureService().listCalculationRuns();
    const primaryRun = serviceRuns[0] ?? MOCK_CALCULATION_RUN;
    const historyList: FinancialCalculationDisplayRun[] = [
      buildStaticFixtureRun(primaryRun, "baseline"),
      PRECOMPUTED_FIXTURE_RUNS.conservative,
      PRECOMPUTED_FIXTURE_RUNS.extended_horizon,
    ];

    return {
      ok: true,
      mode: "mock_synthetic",
      dataOrigin: "mock_adapter",
      message: "Loaded static synthetic calculation run history.",
      data: historyList,
    };
  },

  /**
   * Fetches one specific calculation run by ID for audit comparison.
   */
  async getRun(
    runId: string,
    consents: ConsentRecord[],
    options?: FinancialAdapterCallOptions,
  ): Promise<FinancialEngineServiceResult<FinancialCalculationDisplayRun>> {
    const consentCheck = evaluateFinancialAnalysisConsent(consents);
    if (!consentCheck.allowed) {
      return {
        ok: false,
        mode: "consent_paused",
        message: consentCheck.message,
        recoveryRoute: consentCheck.recoveryRoute,
      };
    }

    const mode = resolveServiceMode(options);
    if (mode === "live") {
      const baseUrl = resolveLiveBaseUrl(options);
      if (!baseUrl) {
        return {
          ok: false,
          mode: "failed",
          message: "Live Financial Engine run lookup is pending Stage 3 / F8 backend integration.",
        };
      }
      try {
        const rawRun = await apiFetchJson<unknown>(
          { baseUrl },
          `/api/v1/financial-engine/runs/${encodeURIComponent(runId)}`,
        );
        const verified = liveFinancialCalculationRunSchema.safeParse(
          adaptFastApiCalculationResponse(rawRun),
        );
        if (!verified.success) {
          return {
            ok: false,
            mode: "failed",
            statusCode: 502,
            message:
              verified.error.issues[0]?.message ??
              "Live calculation run lookup failed provenance contract validation.",
          };
        }
        return {
          ok: true,
          mode: "live_verified",
          dataOrigin: "live_verified",
          message: "Loaded verified calculation run snapshot.",
          data: normalizeLiveCalculationRun(verified.data),
        };
      } catch (err) {
        return handleLiveError(err, "Financial Engine Run Detail API");
      }
    }

    const allFixtures = Object.values(PRECOMPUTED_FIXTURE_RUNS);
    const matched = allFixtures.find((entry) => entry.runId === runId);
    if (!matched) {
      return {
        ok: false,
        mode: "failed",
        statusCode: 404,
        message: `Synthetic calculation run "${runId}" was not found in fixture history.`,
      };
    }

    return {
      ok: true,
      mode: "mock_synthetic",
      dataOrigin: "mock_adapter",
      message: "Loaded static synthetic calculation run snapshot.",
      data: matched,
    };
  },

  /**
   * Compares coverage tiers, tenures, and affordability against stated budget (`FIN-002`).
   * Strictly matches requested tenures against curated fixtures — never silently substitutes unrelated tenures.
   */
  async compareScenarios(
    request: ScenarioComparisonRequest,
    consents: ConsentRecord[],
    options?: FinancialAdapterCallOptions,
  ): Promise<FinancialEngineServiceResult<ScenarioComparisonResult>> {
    const consentCheck = evaluateFinancialAnalysisConsent(consents);
    if (!consentCheck.allowed) {
      return {
        ok: false,
        mode: "consent_paused",
        message: consentCheck.message,
        recoveryRoute: consentCheck.recoveryRoute,
      };
    }

    const parsed = scenarioComparisonRequestSchema.safeParse(request);
    if (!parsed.success) {
      return {
        ok: false,
        mode: "validation_error",
        message:
          parsed.error.issues[0]?.message ?? "Invalid scenario comparison parameters.",
      };
    }

    const mode = resolveServiceMode(options);
    if (mode === "live") {
      const baseUrl = resolveLiveBaseUrl(options);
      if (!baseUrl) {
        return {
          ok: false,
          mode: "failed",
          message:
            "Live Scenario & Affordability comparison endpoint is not configured. Selected parameters stay preserved.",
        };
      }
      if (
        request.baselineRequiredCoverInr === undefined ||
        request.baselineRequiredCoverInr === null ||
        request.customerAgeYears === undefined ||
        request.customerAgeYears === null
      ) {
        return {
          ok: false,
          mode: "validation_error",
          recoveryRoute: "/needs-analysis",
          message:
            "A verified Needs Analysis calculation run and customer entry age are required before comparing live scenarios. No synthetic ₹1.50 Cr / age 34 assumptions will be substituted.",
        };
      }
      try {
        const rawLive = await apiFetchJson<unknown>(
          { baseUrl },
          "/api/v1/financial-engine/scenarios/compare",
          {
            method: "POST",
            body: JSON.stringify({
              baseline_net_required_cover_inr: String(request.baselineRequiredCoverInr),
              baseline_gap_inr: String(request.baselineGapInr ?? request.baselineRequiredCoverInr),
              age_years: request.customerAgeYears,
              annual_premium_budget_inr: toBackendNumericField(parsed.data.annualPremiumBudget),
              tenures_years: parsed.data.tenuresYears,
              assumption_profile: parsed.data.assumptionProfile,
              coverage_focus: parsed.data.coverageFocus,
            }),
          },
        );
        const verified = liveScenarioComparisonSchema.safeParse(
          adaptFastApiScenarioResponse(rawLive),
        );
        if (!verified.success) {
          return {
            ok: false,
            mode: "failed",
            statusCode: 502,
            message:
              verified.error.issues[0]?.message ??
              "Live Scenario Comparison response failed provenance contract validation.",
          };
        }
        return {
          ok: true,
          mode: "live_verified",
          dataOrigin: "live_verified",
          message: "Completed live deterministic scenario comparison.",
          data: {
            ...verified.data,
            coverageFocus: verified.data.coverageFocus ?? parsed.data.coverageFocus,
            options: verified.data.options.map((opt) => ({
              ...opt,
              coverageFocus: opt.coverageFocus ?? parsed.data.coverageFocus,
            })),
            unavailableTenures: verified.data.unavailableTenures ?? [],
            syntheticLabel: null,
            isAuthoritativeLiveResult: true,
          },
        };
      } catch (err) {
        return handleLiveError(err, "Scenario Comparison API");
      }
    }

    const focusCatalog = SCENARIO_FIXTURES_BY_FOCUS[parsed.data.coverageFocus];
    const optionsList: ScenarioOptionItem[] = [];
    const unavailableTenures: UnavailableScenarioTenure[] = [];

    for (const tenure of parsed.data.tenuresYears) {
      const matched = focusCatalog.find((entry) => entry.tenureYears === tenure);
      if (!matched) {
        unavailableTenures.push({
          tenureYears: tenure,
          reason: `No precomputed synthetic demo fixture for ${tenure}-year tenure in mock catalog (available demo tenures: 15, 20, 28, 35 yrs; live arbitrary tenures compute in Stage 3 Python engine).`,
        });
      } else {
        optionsList.push({
          ...matched,
          assumptionProfile: parsed.data.assumptionProfile,
          coverageFocus: parsed.data.coverageFocus,
          affordabilityStatus: classifyBudgetStatusFromFixtureBand(
            matched,
            parsed.data.annualPremiumBudget,
          ),
        });
      }
    }

    if (optionsList.length === 0) {
      return {
        ok: false,
        mode: "failed",
        statusCode: 404,
        message: `Requested tenure(s) [${parsed.data.tenuresYears.join(", ")} yrs] are not precomputed in the mock scenario fixture catalog. Choose from 15, 20, 28, or 35 years in Local Preview, or wait for the Stage 3 Python engine.`,
      };
    }

    return {
      ok: true,
      mode: "mock_synthetic",
      dataOrigin: "mock_adapter",
      message:
        unavailableTenures.length > 0
          ? `Synthetic Demo Calculation loaded ${optionsList.length} matching fixture tenure(s); ${unavailableTenures.length} requested tenure(s) unavailable in mock catalog.`
          : "Synthetic Demo Calculation comparison loaded across curated scenario fixtures.",
      data: {
        comparisonId: `syn-cmp-${parsed.data.assumptionProfile}-${parsed.data.coverageFocus}`,
        baselineRunId: parsed.data.runId ?? MOCK_CALCULATION_RUN.runId,
        computedAt: new Date().toISOString(),
        engineVersion: "0.0.0-f3-mock-fixture",
        computedBy: "mock_deterministic_fixture",
        dataOrigin: "mock_adapter",
        syntheticLabel: "Synthetic Demo Calculation",
        isAuthoritativeLiveResult: false,
        statedBudgetInr:
          parsed.data.annualPremiumBudget.status === "known"
            ? parsed.data.annualPremiumBudget.value
            : parsed.data.annualPremiumBudget.status === "zero"
              ? 0
              : null,
        statedBudgetStatus: parsed.data.annualPremiumBudget.status,
        coverageFocus: parsed.data.coverageFocus,
        options: optionsList,
        unavailableTenures,
        caveatBanner:
          "Synthetic Demo Calculation — Indicative premium bands are illustrative fixtures only, not an insurer quote, and never guarantee crisis-proof premium affordability.",
        limitations: [
          "Life insurance covers mortality protection only; never medical hospitalization or job-loss replacement.",
          "Live policy pricing requires eligibility hard filters and verified catalog data in Stage 4 / F4.",
        ],
      },
    };
  },

  async listScenarioRuns(
    consents: ConsentRecord[],
    options?: FinancialAdapterCallOptions,
  ): Promise<FinancialEngineServiceResult<ScenarioComparisonResult[]>> {
    const consentCheck = evaluateFinancialAnalysisConsent(consents);
    if (!consentCheck.allowed) {
      return {
        ok: false,
        mode: "consent_paused",
        message: consentCheck.message,
        recoveryRoute: consentCheck.recoveryRoute,
      };
    }
    const mode = resolveServiceMode(options);
    if (mode !== "live") {
      return { ok: true, mode: "mock_synthetic", dataOrigin: "mock_adapter", message: "Mock mode history.", data: [] };
    }
    const baseUrl = resolveLiveBaseUrl(options);
    if (!baseUrl) {
      return { ok: false, mode: "failed", message: "Live API base URL not configured." };
    }
    try {
      const raw = await apiFetchJson<Array<Record<string, unknown>>>(
        { baseUrl },
        "/api/v1/financial-engine/scenarios",
      );
      if (!Array.isArray(raw)) return { ok: true, mode: "live_verified", dataOrigin: "live_verified", message: "Loaded scenario history.", data: [] };
      const mapped: ScenarioComparisonResult[] = [];
      for (const row of raw) {
        const adapted = adaptFastApiScenarioResponse(row.results_json);
        const verified = liveScenarioComparisonSchema.safeParse(adapted);
        if (verified.success) {
          const resolvedFocus = verified.data.coverageFocus ?? "balanced_needs";
          mapped.push({
            ...verified.data,
            comparisonId: String(row.id ?? verified.data.comparisonId),
            baselineRunId: String(row.base_calculation_run_id ?? verified.data.baselineRunId),
            computedAt: String(row.created_at ?? verified.data.computedAt),
            coverageFocus: resolvedFocus,
            options: verified.data.options.map((opt) => ({
              ...opt,
              coverageFocus: opt.coverageFocus ?? resolvedFocus,
            })),
            unavailableTenures: verified.data.unavailableTenures ?? [],
            syntheticLabel: null,
            isAuthoritativeLiveResult: true,
          });
        }
      }
      return {
        ok: true,
        mode: "live_verified",
        dataOrigin: "live_verified",
        message: "Loaded saved live scenario comparisons.",
        data: mapped,
      };
    } catch (err) {
      return handleLiveError(err, "Scenario History API");
    }
  },
};

export const futureShieldService = {
  /**
   * Executes a FutureShield hypothetical stress sensitivity scenario (`FIN-003`).
   * Validates live responses strictly and wraps mock adapter runs honestly.
   */
  async simulate(
    input: FutureShieldScenarioInput & { presetId?: string; presetLabel?: string },
    consents: ConsentRecord[],
    options?: FinancialAdapterCallOptions,
  ): Promise<FinancialEngineServiceResult<FutureShieldSensitivityRun>> {
    const consentCheck = evaluateFinancialAnalysisConsent(consents);
    if (!consentCheck.allowed) {
      return {
        ok: false,
        mode: "consent_paused",
        message: consentCheck.message,
        recoveryRoute: consentCheck.recoveryRoute,
      };
    }

    const parsed = futureShieldScenarioRequestSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        mode: "validation_error",
        message:
          parsed.error.issues[0]?.message ??
          "Invalid FutureShield stress parameters supplied.",
      };
    }

    const mode = resolveServiceMode(options);
    if (mode === "live") {
      const baseUrl = resolveLiveBaseUrl(options);
      if (!baseUrl) {
        return {
          ok: false,
          mode: "failed",
          message:
            "Live FutureShield Python simulation endpoint is not configured. Your stress controls remain preserved.",
        };
      }
      const fsCtx = options?.futureShieldContext;
      if (
        !fsCtx ||
        typeof fsCtx.monthlyIncomeInr !== "number" ||
        fsCtx.monthlyIncomeInr <= 0 ||
        typeof fsCtx.monthlyHouseholdExpensesInr !== "number" ||
        typeof fsCtx.baselineNetRequiredCoverInr !== "number" ||
        typeof fsCtx.ageYears !== "number"
      ) {
        return {
          ok: false,
          mode: "validation_error",
          recoveryRoute: "/needs-analysis",
          message:
            "FutureShield live stress testing requires your actual monthly income, expenses, entry age, and a completed Needs Analysis calculation run. Synthetic baseline cashflows will not be substituted.",
        };
      }
      try {
        const baselineReq = fsCtx.baselineNetRequiredCoverInr;
        const existingCov = fsCtx.existingCoverInr ?? 0;
        const rawLive = await apiFetchJson<unknown>(
          { baseUrl },
          "/api/v1/future-shield/simulate",
          {
            method: "POST",
            body: JSON.stringify({
              monthly_income_inr: String(fsCtx.monthlyIncomeInr),
              monthly_expenses_inr: String(fsCtx.monthlyHouseholdExpensesInr),
              monthly_emi_inr: String(fsCtx.monthlyEmiInr ?? 0),
              liquid_savings_inr: String(fsCtx.liquidSavingsInr ?? 0),
              baseline_required_cover_inr: String(baselineReq),
              existing_cover_inr: String(existingCov),
              income_shock_percent: String(parsed.data.incomeShockPercent),
              expense_increase_percent: String(parsed.data.expenseIncreasePercent),
              tenure_years: parsed.data.tenureYears,
              proposed_cover_inr: String(parsed.data.proposedCoverInr),
              age_years: fsCtx.ageYears,
            }),
          },
        );
        const verified = liveFutureShieldResponseSchema.safeParse(
          adaptFastApiFutureShieldResponse(
            rawLive,
            {
              incomeShockPercent: parsed.data.incomeShockPercent,
              expenseIncreasePercent: parsed.data.expenseIncreasePercent,
              tenureYears: parsed.data.tenureYears,
              proposedCoverInr: parsed.data.proposedCoverInr,
            },
            Math.max(0, baselineReq - existingCov),
          ),
        );
        if (!verified.success) {
          return {
            ok: false,
            mode: "failed",
            statusCode: 502,
            message:
              verified.error.issues[0]?.message ??
              "Live FutureShield simulation response failed provenance contract validation.",
          };
        }
        return {
          ok: true,
          mode: "live_verified",
          dataOrigin: "live_verified",
          message: "Completed live deterministic FutureShield sensitivity run.",
          data: {
            ...verified.data,
            syntheticLabel: null,
            isAuthoritativeLiveResult: true,
            presetId: parsed.data.presetId,
            presetLabel: parsed.data.presetLabel,
          },
        };
      } catch (err) {
        return handleLiveError(err, "FutureShield Simulation API");
      }
    }

    const serviceResult = await getNaviSureService().runFutureShieldScenario({
      incomeShockPercent: parsed.data.incomeShockPercent,
      expenseIncreasePercent: parsed.data.expenseIncreasePercent,
      tenureYears: parsed.data.tenureYears,
      proposedCoverInr: parsed.data.proposedCoverInr,
    });

    return {
      ok: true,
      mode: "mock_synthetic",
      dataOrigin: "mock_adapter",
      message:
        "Synthetic Demo Calculation sensitivity run completed. Outputs remain strictly hypothetical.",
      data: {
        ...serviceResult,
        isHypotheticalSensitivityOnly: true,
        computedAt: new Date().toISOString(),
        engineVersion: "0.0.0-f3-mock-fixture",
        computedBy: "mock_deterministic_fixture",
        syntheticLabel: "Synthetic Demo Calculation",
        isAuthoritativeLiveResult: false,
        presetId: parsed.data.presetId,
        presetLabel: parsed.data.presetLabel,
        assumptionsAndLimitations: [
          "Synthetic Demo Calculation — Hypothetical sensitivity analysis only, never a guaranteed future forecast.",
          "Does not substitute for emergency medical insurance or involuntary job-loss income replacement.",
          ...serviceResult.assumptionsAndLimitations,
        ],
      },
    };
  },

  async listRuns(
    consents: ConsentRecord[],
    options?: FinancialAdapterCallOptions,
  ): Promise<FinancialEngineServiceResult<FutureShieldSensitivityRun[]>> {
    const consentCheck = evaluateFinancialAnalysisConsent(consents);
    if (!consentCheck.allowed) {
      return {
        ok: false,
        mode: "consent_paused",
        message: consentCheck.message,
        recoveryRoute: consentCheck.recoveryRoute,
      };
    }
    const mode = resolveServiceMode(options);
    if (mode !== "live") {
      return { ok: true, mode: "mock_synthetic", dataOrigin: "mock_adapter", message: "Mock mode history.", data: [] };
    }
    const baseUrl = resolveLiveBaseUrl(options);
    if (!baseUrl) {
      return { ok: false, mode: "failed", message: "Live API base URL not configured." };
    }
    try {
      const raw = await apiFetchJson<Array<Record<string, unknown>>>(
        { baseUrl },
        "/api/v1/future-shield/runs",
      );
      if (!Array.isArray(raw)) {
        return { ok: true, mode: "live_verified", dataOrigin: "live_verified", message: "Loaded FutureShield runs.", data: [] };
      }
      const mapped: FutureShieldSensitivityRun[] = raw.map((row) => ({
        scenarioId: String(row.id ?? row.scenario_code ?? "fs-live"),
        input: {
          incomeShockPercent: Number(row.income_shock_percent ?? 0),
          expenseIncreasePercent: Number(row.expense_increase_percent ?? 0),
          tenureYears: Number(row.tenure_years ?? 20),
          proposedCoverInr: Number(row.proposed_cover_inr ?? 1000000),
        },
        baselineShortfallInr: Number(row.baseline_shortfall_inr ?? 0),
        stressedShortfallInr: Number(row.stressed_shortfall_inr ?? 0),
        monthlySurplusBeforeInr: Number(row.monthly_surplus_before_inr ?? 0),
        monthlySurplusAfterInr: Number(row.monthly_surplus_after_inr ?? 0),
        premiumAffordabilityFlag:
          row.premium_affordability_flag === "sustainable_in_scenario" ||
          row.premium_affordability_flag === "unaffordable_in_scenario"
            ? row.premium_affordability_flag
            : "strained_in_scenario",
        isHypotheticalSensitivityOnly: true,
        assumptionsAndLimitations: Array.isArray(row.assumptions_and_limitations)
          ? (row.assumptions_and_limitations as string[])
          : ["Hypothetical sensitivity analysis only."],
        dataOrigin: "live_verified",
        computedAt: String(row.created_at ?? new Date().toISOString()),
        engineVersion: String(row.engine_version ?? "navisure-fin-engine-2026.1"),
        computedBy: "python_deterministic_engine",
        syntheticLabel: null,
        isAuthoritativeLiveResult: true,
      }));
      return {
        ok: true,
        mode: "live_verified",
        dataOrigin: "live_verified",
        message: "Loaded saved live FutureShield simulations.",
        data: mapped,
      };
    } catch (err) {
      return handleLiveError(err, "FutureShield History API");
    }
  },
};
