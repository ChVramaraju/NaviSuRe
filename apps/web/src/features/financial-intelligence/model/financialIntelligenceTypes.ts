import type {
  CalculationProvenance,
  ConsentRecord,
  CustomerDiscoveryProfile,
  DataOrigin,
  FinancialCalculationRun,
  FutureShieldScenarioInput,
  FutureShieldScenarioResult,
} from "@navisure/shared-types";
import type {
  EmploymentType,
  IncomeFrequency,
  MaritalStatus,
  OnboardingFieldStatus,
  SupportLevel,
} from "@/features/onboarding/model/onboardingState";

export type {
  CalculationProvenance,
  ConsentRecord,
  CustomerDiscoveryProfile,
  DataOrigin,
  EmploymentType,
  FinancialCalculationRun,
  FutureShieldScenarioInput,
  FutureShieldScenarioResult,
  IncomeFrequency,
  MaritalStatus,
  SupportLevel,
};

export type EngineFieldStatus = Exclude<OnboardingFieldStatus, "awaiting_clarification">;

export interface EngineTypedFieldState<T> {
  value: T | null;
  status: EngineFieldStatus;
  sourceOrigin: "f4_onboarding" | "f2c_account" | "f3_supplemental" | "synthetic_baseline" | "none";
}

export type EngineNumericFieldState = EngineTypedFieldState<number>;

export interface SupplementalFieldDescriptor {
  key: keyof SupplementalEngineInputs;
  label: string;
  whyRequested: string;
  unitLabel: string;
  allowsUnknown: boolean;
  allowsZero: boolean;
  excludedFromLiquidOffset?: boolean;
}

export interface SupplementalEngineInputs {
  liquidSavings: { value: number | null; status: EngineFieldStatus };
  illiquidPropertyAssets: { value: number | null; status: EngineFieldStatus };
  futureGoalsTarget: { value: number | null; status: EngineFieldStatus };
  annualPremiumBudget: { value: number | null; status: EngineFieldStatus };
  individualCoverBreakdown: { value: number | null; status: EngineFieldStatus };
  employerGroupCoverBreakdown: { value: number | null; status: EngineFieldStatus };
}

export type AssumptionProfileKind = "conservative" | "baseline" | "extended_horizon";
export type ScenarioCoverageFocus = "balanced_needs" | "gap_closing" | "hlv_full";

export interface CalculationAssumptionsInput {
  assumptionProfile: AssumptionProfileKind;
  includeEmployerGroupCover: boolean;
  acknowledgesNonHealthJobLossBoundary: boolean;
}

export interface FinancialConsentGuardResult {
  allowed: boolean;
  status: "granted" | "revoked_or_disabled";
  updatedAt: string | null;
  message: string;
  recoveryRoute: "/settings/privacy" | "/onboarding/consent";
}

export interface HydratedCustomerEngineDraft {
  sourceOrigin: "session_onboarding" | "synthetic_baseline_fixture" | "live_empty_profile";
  sourceLabel:
    | "Confirmed / In-Session Onboarding"
    | "Synthetic Baseline Fixture"
    | "Onboarding Needed (No Profile Yet)";
  onboardingAddressedCount: number;
  onboardingTotalCount: number;
  customerConfirmedOnboarding: boolean;
  consentGuard: FinancialConsentGuardResult;
  displayName: string | null;
  displayNameOrigin: "f4_onboarding" | "f2c_account" | "synthetic_baseline" | "none";
  reusedFromF4AndF2C: {
    dateOfBirth: EngineTypedFieldState<string>;
    ageYears: EngineTypedFieldState<number>;
    cityAndLocation: EngineTypedFieldState<string>;
    occupation: EngineTypedFieldState<string>;
    employmentType: EngineTypedFieldState<EmploymentType>;
    incomeSource: EngineTypedFieldState<string>;
    maritalStatus: EngineTypedFieldState<MaritalStatus>;
    dependentCount: EngineTypedFieldState<number>;
    dependentRelationships: EngineTypedFieldState<string>;
    dependentAgeSummary: EngineTypedFieldState<string>;
    financiallySupportsDependents: EngineTypedFieldState<boolean>;
    financialSupportLevel: EngineTypedFieldState<SupportLevel>;
    monthlyIncomeInr: EngineTypedFieldState<number>;
    incomeFrequency: EngineTypedFieldState<IncomeFrequency>;
    monthlyHouseholdExpensesInr: EngineTypedFieldState<number>;
    hasExistingLoans: EngineTypedFieldState<boolean>;
    loanType: EngineTypedFieldState<string>;
    outstandingLoanBalanceInr: EngineTypedFieldState<number>;
    monthlyEmiInr: EngineTypedFieldState<number>;
    futureResponsibilitiesSummary: EngineTypedFieldState<string>;
    futureGoalHorizonYears: EngineTypedFieldState<number>;
    hasIndividualLifeInsurance: EngineTypedFieldState<boolean>;
    hasEmployerLifeInsurance: EngineTypedFieldState<boolean>;
    existingCombinedCoverInr: EngineTypedFieldState<number>;
    policyStatus: EngineTypedFieldState<string>;
    retirementAge: number;
    preferredPolicyDurationYears: number;
  };
  supplemental: SupplementalEngineInputs;
  /** Non-liquid property is kept strictly separate and NEVER counted in liquid cover offsets. */
  illiquidPropertyContextInr: number | null;
  unknownFields: string[];
  zeroFields: string[];
  missingOrIncompleteFields: string[];
  limitations: string[];
}

export interface FinancialCalculationDisplayRun extends FinancialCalculationRun {
  syntheticLabel: "Synthetic Demo Calculation" | null;
  isAuthoritativeLiveResult: boolean;
  methodologyNotes: string[];
  selectedAssumptionProfile: AssumptionProfileKind;
  /** Static demo profile notices kept separate from the fixture's internal provenance. */
  customerSessionNotices?: string[];
}

export interface ScenarioComparisonRequest {
  runId?: string;
  annualPremiumBudget: { value: number | null; status: EngineFieldStatus };
  tenuresYears: number[];
  assumptionProfile: AssumptionProfileKind;
  coverageFocus: ScenarioCoverageFocus;
  baselineRequiredCoverInr?: number;
  baselineGapInr?: number;
  customerAgeYears?: number;
}

export interface ScenarioOptionItem {
  optionId: string;
  label: string;
  tenureYears: number;
  proposedCoverInr: number;
  indicativeAnnualPremiumMinInr: number;
  indicativeAnnualPremiumMaxInr: number;
  residualGapInr: number;
  affordabilityStatus: "within_budget" | "stretched" | "exceeds_budget" | "budget_not_provided";
  assumptionProfile: AssumptionProfileKind;
  coverageFocus: ScenarioCoverageFocus;
  deltaFromBaselineSummary: string;
  tradeoffNote: string;
}

export interface UnavailableScenarioTenure {
  tenureYears: number;
  reason: string;
}

export interface ScenarioComparisonResult {
  comparisonId: string;
  baselineRunId: string;
  computedAt: string;
  engineVersion: string;
  computedBy: "python_deterministic_engine" | "mock_deterministic_fixture";
  dataOrigin: DataOrigin;
  syntheticLabel: "Synthetic Demo Calculation" | null;
  isAuthoritativeLiveResult: boolean;
  statedBudgetInr: number | null;
  statedBudgetStatus: EngineFieldStatus;
  coverageFocus: ScenarioCoverageFocus;
  options: ScenarioOptionItem[];
  unavailableTenures: UnavailableScenarioTenure[];
  caveatBanner: string;
  limitations: string[];
}

export interface SavedScenarioComparison {
  savedId: string;
  label: string;
  savedAt: string;
  dataOrigin: DataOrigin;
  persistenceMode: "local_preview_only" | "saved_live";
  comparison: ScenarioComparisonResult;
}

export interface FutureShieldSensitivityRun extends FutureShieldScenarioResult {
  computedAt: string;
  engineVersion: string;
  computedBy: "python_deterministic_engine" | "mock_deterministic_fixture";
  syntheticLabel: "Synthetic Demo Calculation" | null;
  isAuthoritativeLiveResult: boolean;
  presetId?: string;
  presetLabel?: string;
}

export interface SavedSensitivityRun {
  savedId: string;
  label: string;
  savedAt: string;
  persistenceMode: "local_preview_only" | "saved_live";
  result: FutureShieldSensitivityRun;
}

export type FinancialEngineServiceResult<T> =
  | {
      ok: true;
      mode: "mock_synthetic" | "live_verified";
      dataOrigin: DataOrigin;
      message: string;
      data: T;
    }
  | {
      ok: false;
      mode: "consent_paused" | "failed" | "validation_error";
      message: string;
      statusCode?: number;
      recoveryRoute?:
        | "/settings/privacy"
        | "/onboarding/consent"
        | "/onboarding"
        | "/needs-analysis";
    };

export interface FinancialAdapterCallOptions {
  serviceMode?: "mock" | "live";
  liveApiBaseUrl?: string;
  futureShieldContext?: {
    monthlyIncomeInr?: number;
    monthlyHouseholdExpensesInr?: number;
    monthlyEmiInr?: number;
    liquidSavingsInr?: number;
    baselineNetRequiredCoverInr?: number;
    existingCoverInr?: number;
    ageYears?: number;
  };
}

export interface BackendContractDependency {
  contractName: string;
  proposedMethodAndPath: string;
  ownerBranch: "ramaraju-backend" | "nikhil-database";
  currentState: "readme_stub_only" | "missing_shared_contract";
  requiredCapabilities: string[];
}

/**
 * Authoritative inventory of pending backend / database deliverables needed to replace
 * Stage F3 mock fixtures with live Python deterministic engine calls in Stage 3 / F8.
 */
export const PENDING_F3_BACKEND_CONTRACTS: BackendContractDependency[] = [
  {
    contractName: "financialEngineService.calculate",
    proposedMethodAndPath: "POST /api/v1/financial-engine/runs (FastAPI pending Stage 3)",
    ownerBranch: "ramaraju-backend",
    currentState: "readme_stub_only",
    requiredCapabilities: [
      "Deterministic Python HLV & Needs Approach engine with explicit unit/range checks",
      "Zero double counting; strict separation of liquid eligible offsets vs. illiquid assets",
      "Return CalculationProvenance (engineVersion, assumptions, missingInputs, limitations)",
      "Verify financial_analysis consent & authenticated owner identity via JWT",
    ],
  },
  {
    contractName: "financialEngineService.listRuns & getRun",
    proposedMethodAndPath: "GET /api/v1/financial-engine/runs & /runs/{run_id} (pending Stage 3)",
    ownerBranch: "ramaraju-backend",
    currentState: "readme_stub_only",
    requiredCapabilities: [
      "PostgreSQL calculation_runs, input_snapshots, and assumptions storage under RLS",
      "Return chronological run history scoped to authenticated customer_id",
    ],
  },
  {
    contractName: "financialEngineService.compareScenarios",
    proposedMethodAndPath: "POST /api/v1/financial-engine/scenarios/compare (pending Stage 3)",
    ownerBranch: "ramaraju-backend",
    currentState: "missing_shared_contract",
    requiredCapabilities: [
      "Server-calculated coverage-vs-premium bands across tenures & discount assumptions",
      "Preserve non-guaranteed affordability caveats and budget comparison flags",
    ],
  },
  {
    contractName: "futureShieldService.simulate",
    proposedMethodAndPath: "POST /api/v1/future-shield/simulate (pending Stage 3 / Stage 7)",
    ownerBranch: "ramaraju-backend",
    currentState: "readme_stub_only",
    requiredCapabilities: [
      "Deterministic baseline-vs-shock surplus and shortfall computation in Python",
      "Audit persistence in PostgreSQL scenario_runs with hypothetical-only metadata",
    ],
  },
  {
    contractName: "Calculation & Consent Schema + RLS",
    proposedMethodAndPath: "Alembic migrations for calculation_runs, scenario_runs, assets, consents",
    ownerBranch: "nikhil-database",
    currentState: "readme_stub_only",
    requiredCapabilities: [
      "Normalized tables with RLS policies enforcing user-owned financial data isolation",
      "Server-side append-only calculation audit & consent linkage",
    ],
  },
];
