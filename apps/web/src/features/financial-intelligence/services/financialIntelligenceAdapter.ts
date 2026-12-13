import { ApiClientError, apiFetchJson } from "@navisure/api-client";
import type {
  ConsentRecord,
  FutureShieldScenarioInput,
} from "@navisure/shared-types";
import { z } from "zod";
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
  return (options?.liveApiBaseUrl ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "").trim();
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
            "Live Python Financial Engine endpoint is not configured yet (Stage 3 / Stage F8 backend integration pending). Your confirmed inputs remain preserved in this session.",
        };
      }
      try {
        const rawLive = await apiFetchJson<unknown>(
          { baseUrl },
          "/api/v1/financial-engine/runs",
          {
            method: "POST",
            body: JSON.stringify({
              draft,
              assumptions: parsedAssumptions.data,
            }),
          },
        );
        const verified = liveFinancialCalculationRunSchema.safeParse(rawLive);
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
        const verifiedList = z.array(liveFinancialCalculationRunSchema).safeParse(rawRuns);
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
        const verified = liveFinancialCalculationRunSchema.safeParse(rawRun);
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
            "Live Scenario & Affordability comparison endpoint is pending Stage 3 backend integration. Selected parameters stay preserved.",
        };
      }
      try {
        const rawLive = await apiFetchJson<unknown>(
          { baseUrl },
          "/api/v1/financial-engine/scenarios/compare",
          {
            method: "POST",
            body: JSON.stringify(parsed.data),
          },
        );
        const verified = liveScenarioComparisonSchema.safeParse(rawLive);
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
            "Live FutureShield Python simulation endpoint is pending Stage 3 / Stage 7 backend integration. Your stress controls remain preserved.",
        };
      }
      try {
        const rawLive = await apiFetchJson<unknown>(
          { baseUrl },
          "/api/v1/future-shield/simulate",
          {
            method: "POST",
            body: JSON.stringify(parsed.data),
          },
        );
        const verified = liveFutureShieldResponseSchema.safeParse(rawLive);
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
};
