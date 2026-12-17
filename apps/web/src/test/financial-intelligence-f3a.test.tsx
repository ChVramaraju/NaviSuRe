import { beforeEach, describe, expect, it, vi } from "vitest";
import { createInitialOnboardingRecord } from "@/features/onboarding/model/onboardingState";
import { MOCK_CALCULATION_RUN, MOCK_CONSENTS, MOCK_DISCOVERY_PROFILE } from "@/services/mock-data";
import {
  calculationAssumptionsSchema,
  createInitialSupplementalEngineInputs,
  futureShieldScenarioRequestSchema,
  scenarioComparisonRequestSchema,
  supplementalAmountFieldSchema,
  supplementalEngineInputsSchema,
} from "@/features/financial-intelligence/model/financialIntelligenceSchemas";
import {
  evaluateFinancialAnalysisConsent,
  hydrateCustomerEngineDraft,
  SUPPLEMENTAL_FIELD_METADATA,
} from "@/features/financial-intelligence/model/hydrateCustomerEngineDraft";
import { PENDING_F3_BACKEND_CONTRACTS } from "@/features/financial-intelligence/model/financialIntelligenceTypes";
import {
  financialEngineService,
  futureShieldService,
} from "@/features/financial-intelligence/services/financialIntelligenceAdapter";
import {
  selectConsentGatedFinancialResults,
  useFinancialIntelligenceStore,
} from "@/features/financial-intelligence/store/useFinancialIntelligenceStore";

const BASE_ACCOUNT_PROFILE = {
  fullName: "Aarav Sharma",
  cityAndLocation: "Bengaluru",
  occupation: "Software Engineer",
  employmentStatus: "salaried" as const,
  retirementAge: 58,
  preferredPolicyDurationYears: 25,
};

function makeLiveRunPayload(runId = "live-run-001") {
  return {
    ...MOCK_CALCULATION_RUN,
    runId,
    profileSnapshotId: "live-cust-001",
    recommendedTenureYears: 25,
    provenance: {
      engineVersion: "1.4.0-python-engine",
      computedBy: "python_deterministic_engine" as const,
      computedAt: "2026-12-13T00:00:00Z",
      assumptions: {
        realDiscountRatePercent: 2.5,
        assumptionProfile: "baseline",
        illiquidRealEstateExcludedFromOffset: true,
      },
      missingInputs: [],
      limitations: ["Authoritative Python calculation."],
      dataOrigin: "live_verified" as const,
    },
  };
}

describe("Stage F3-A Financial Intelligence Contracts, Hydration Bridge, Consent Guard & Engine Adapter", () => {
  beforeEach(() => {
    useFinancialIntelligenceStore.getState().resetFinancialIntelligence();
    vi.restoreAllMocks();
  });

  it("enforces Unknown vs. Explicitly Zero (₹0), duplicate-tenure rejection, and boundary ack on submission only", () => {
    expect(supplementalAmountFieldSchema.safeParse({ value: 0, status: "unknown" }).success).toBe(
      false,
    );
    expect(supplementalAmountFieldSchema.safeParse({ value: null, status: "unknown" }).success).toBe(
      true,
    );
    expect(supplementalAmountFieldSchema.safeParse({ value: 0, status: "zero" }).success).toBe(
      true,
    );
    expect(supplementalAmountFieldSchema.safeParse({ value: 5000, status: "zero" }).success).toBe(
      false,
    );

    // Partial supplemental drafts do NOT require calculation boundary acknowledgment
    expect(
      supplementalEngineInputsSchema.safeParse({
        ...createInitialSupplementalEngineInputs(),
        liquidSavings: { value: 450_000, status: "known" },
        illiquidPropertyAssets: { value: 6_500_000, status: "known" },
        annualPremiumBudget: { value: 36_000, status: "known" },
      }).success,
    ).toBe(true);

    // Non-health/job-loss boundary acknowledgment IS required at calculate submission boundary
    expect(
      calculationAssumptionsSchema.safeParse({
        assumptionProfile: "baseline",
        includeEmployerGroupCover: true,
        acknowledgesNonHealthJobLossBoundary: false,
      }).success,
    ).toBe(false);

    // Duplicate tenures must be rejected
    expect(
      scenarioComparisonRequestSchema.safeParse({
        annualPremiumBudget: { value: 30_000, status: "known" },
        tenuresYears: [15, 15, 28],
        assumptionProfile: "baseline",
        coverageFocus: "balanced_needs",
      }).success,
    ).toBe(false);

    expect(
      futureShieldScenarioRequestSchema.safeParse({
        incomeShockPercent: 95,
        expenseIncreasePercent: 20,
        tenureYears: 20,
        proposedCoverInr: 10_000_000,
      }).success,
    ).toBe(false);
  });

  it("reuses all F4 onboarding & F2-C fields, preserves Unknown/Zero/Not Applicable, and avoids fake default names on partial drafts", () => {
    // 1. Full multi-category customer with unknown DOB, EMI & employer cover
    const onboarding = createInitialOnboardingRecord();
    onboarding.personal.fullName = { ...onboarding.personal.fullName, value: "Kavya Menon", status: "known" };
    onboarding.personal.dateOfBirth = { ...onboarding.personal.dateOfBirth, value: null, status: "unknown" };
    onboarding.personal.ageYears = { ...onboarding.personal.ageYears, value: 34, status: "known" };
    onboarding.personal.cityAndLocation = { ...onboarding.personal.cityAndLocation, value: "Kochi", status: "known" };
    onboarding.personal.incomeSource = { ...onboarding.personal.incomeSource, value: "IT Salary", status: "known" };
    onboarding.family.maritalStatus = { ...onboarding.family.maritalStatus, value: "married", status: "known" };
    onboarding.family.dependentCount = { ...onboarding.family.dependentCount, value: 2, status: "known" };
    onboarding.family.dependentRelationships = {
      ...onboarding.family.dependentRelationships,
      value: "Spouse, 1 child",
      status: "known",
    };
    onboarding.family.dependentAgeSummary = {
      ...onboarding.family.dependentAgeSummary,
      value: "Spouse 34, Child 5",
      status: "known",
    };
    onboarding.family.financialSupportLevel = {
      ...onboarding.family.financialSupportLevel,
      value: "primary",
      status: "known",
    };
    onboarding.responsibilities.approximateMonthlyIncomeInr = {
      ...onboarding.responsibilities.approximateMonthlyIncomeInr,
      value: 180_000,
      status: "known",
    };
    onboarding.responsibilities.incomeFrequency = {
      ...onboarding.responsibilities.incomeFrequency,
      value: "monthly",
      status: "known",
    };
    onboarding.responsibilities.loanType = {
      ...onboarding.responsibilities.loanType,
      value: "Home Loan",
      status: "known",
    };
    onboarding.responsibilities.monthlyEmiInr = {
      ...onboarding.responsibilities.monthlyEmiInr,
      value: null,
      status: "unknown",
    };
    onboarding.protection.hasEmployerLifeInsurance = {
      ...onboarding.protection.hasEmployerLifeInsurance,
      value: true,
      status: "known",
    };
    onboarding.protection.approximateCoverageAmountInr = {
      ...onboarding.protection.approximateCoverageAmountInr,
      value: null,
      status: "unknown",
    };

    const supplemental = createInitialSupplementalEngineInputs();
    supplemental.liquidSavings = { value: 600_000, status: "known" };
    supplemental.illiquidPropertyAssets = { value: 8_500_000, status: "known" };

    const draft = hydrateCustomerEngineDraft({
      onboardingRecord: onboarding,
      accountProfile: BASE_ACCOUNT_PROFILE,
      consents: MOCK_CONSENTS,
      supplementalInputs: supplemental,
    });

    expect(draft.displayName).toBe("Kavya Menon");
    expect(draft.displayNameOrigin).toBe("f4_onboarding");
    expect(draft.reusedFromF4AndF2C.cityAndLocation.value).toBe("Kochi");
    expect(draft.reusedFromF4AndF2C.incomeSource.value).toBe("IT Salary");
    expect(draft.reusedFromF4AndF2C.maritalStatus.value).toBe("married");
    expect(draft.reusedFromF4AndF2C.dependentRelationships.value).toBe("Spouse, 1 child");
    expect(draft.reusedFromF4AndF2C.dependentAgeSummary.value).toBe("Spouse 34, Child 5");
    expect(draft.reusedFromF4AndF2C.financialSupportLevel.value).toBe("primary");
    expect(draft.reusedFromF4AndF2C.incomeFrequency.value).toBe("monthly");
    expect(draft.reusedFromF4AndF2C.loanType.value).toBe("Home Loan");
    expect(draft.reusedFromF4AndF2C.dateOfBirth.status).toBe("unknown");
    expect(draft.unknownFields).toEqual(
      expect.arrayContaining(["Date of birth", "Monthly EMI", "Existing life cover amount"]),
    );
    expect(draft.illiquidPropertyContextInr).toBe(8_500_000);
    expect(SUPPLEMENTAL_FIELD_METADATA).toHaveLength(6);

    // 1b. Empty onboarding falls back transparently to Synthetic Baseline Fixture with illiquid property separated
    const emptyFallbackDraft = hydrateCustomerEngineDraft({
      onboardingRecord: createInitialOnboardingRecord(),
      accountProfile: BASE_ACCOUNT_PROFILE,
      consents: MOCK_CONSENTS,
      syntheticFallback: MOCK_DISCOVERY_PROFILE,
    });
    expect(emptyFallbackDraft.sourceOrigin).toBe("synthetic_baseline_fixture");
    expect(emptyFallbackDraft.illiquidPropertyContextInr).toBe(5_500_000);
    expect(emptyFallbackDraft.supplemental.liquidSavings.value).toBe(450_000);

    // 2. Partial onboarding without fullName must NOT silently substitute Aarav Sharma synthetic default
    const partialNoName = createInitialOnboardingRecord();
    partialNoName.personal.ageYears = { ...partialNoName.personal.ageYears, value: 29, status: "known" };
    const partialDraft = hydrateCustomerEngineDraft({
      onboardingRecord: partialNoName,
      accountProfile: BASE_ACCOUNT_PROFILE,
      accountProfileOrigin: "synthetic_demo",
      consents: MOCK_CONSENTS,
    });
    expect(partialDraft.sourceOrigin).toBe("session_onboarding");
    expect(partialDraft.displayName).toBeNull();
    expect(partialDraft.displayNameOrigin).toBe("none");

    // 3. Explicitly Zero loans & zero insurance + Not Applicable loan subfields
    const zeroRecord = createInitialOnboardingRecord();
    zeroRecord.responsibilities.hasExistingLoans = {
      ...zeroRecord.responsibilities.hasExistingLoans,
      value: false,
      status: "known",
    };
    zeroRecord.responsibilities.loanType = {
      ...zeroRecord.responsibilities.loanType,
      value: null,
      status: "not_applicable",
    };
    zeroRecord.responsibilities.outstandingLoanBalanceInr = {
      ...zeroRecord.responsibilities.outstandingLoanBalanceInr,
      value: null,
      status: "not_applicable",
    };
    zeroRecord.responsibilities.monthlyEmiInr = {
      ...zeroRecord.responsibilities.monthlyEmiInr,
      value: null,
      status: "not_applicable",
    };
    zeroRecord.protection.hasIndividualLifeInsurance = {
      ...zeroRecord.protection.hasIndividualLifeInsurance,
      value: false,
      status: "known",
    };
    zeroRecord.protection.hasEmployerLifeInsurance = {
      ...zeroRecord.protection.hasEmployerLifeInsurance,
      value: false,
      status: "known",
    };
    zeroRecord.protection.approximateCoverageAmountInr = {
      ...zeroRecord.protection.approximateCoverageAmountInr,
      value: 0,
      status: "zero",
    };
    const zeroDraft = hydrateCustomerEngineDraft({
      onboardingRecord: zeroRecord,
      accountProfile: BASE_ACCOUNT_PROFILE,
      consents: MOCK_CONSENTS,
    });
    expect(zeroDraft.reusedFromF4AndF2C.monthlyEmiInr.status).toBe("not_applicable");
    expect(zeroDraft.reusedFromF4AndF2C.existingCombinedCoverInr.status).toBe("zero");
    expect(zeroDraft.reusedFromF4AndF2C.existingCombinedCoverInr.value).toBe(0);
    expect(zeroDraft.zeroFields).toContain("Existing life cover amount");
    expect(zeroDraft.missingOrIncompleteFields).not.toContain("Monthly EMI");
  });

  it("enforces financial_analysis consent across all 5 endpoints and purges cached results on revocation", async () => {
    const store = useFinancialIntelligenceStore.getState();
    const validDraft = hydrateCustomerEngineDraft({
      onboardingRecord: createInitialOnboardingRecord(),
      accountProfile: BASE_ACCOUNT_PROFILE,
      consents: MOCK_CONSENTS,
    });

    // Populate cached results while consent is granted
    await store.runNeedsAnalysis(validDraft, MOCK_CONSENTS, { serviceMode: "mock" });
    expect(
      selectConsentGatedFinancialResults(useFinancialIntelligenceStore.getState(), MOCK_CONSENTS)
        .activeRun?.runId,
    ).toBe("syn-calc-001");

    // Revoke consent -> selector immediately hides cached outputs without touching store
    const revokedConsents = MOCK_CONSENTS.map((c) =>
      c.purpose === "financial_analysis" ? { ...c, granted: false } : c,
    );
    expect(evaluateFinancialAnalysisConsent(revokedConsents).allowed).toBe(false);
    const gated = selectConsentGatedFinancialResults(
      useFinancialIntelligenceStore.getState(),
      revokedConsents,
    );
    expect(gated.allowed).toBe(false);
    expect(gated.activeRun).toBeNull();
    expect(gated.runHistory).toEqual([]);

    // All 5 service methods must return consent_paused
    const [calcR, listR, getR, cmpR, fsR] = await Promise.all([
      financialEngineService.calculate(
        validDraft,
        {
          assumptionProfile: "baseline",
          includeEmployerGroupCover: true,
          acknowledgesNonHealthJobLossBoundary: true,
        },
        revokedConsents,
        { serviceMode: "mock" },
      ),
      financialEngineService.listRuns(revokedConsents, { serviceMode: "mock" }),
      financialEngineService.getRun("syn-calc-001", revokedConsents, { serviceMode: "mock" }),
      financialEngineService.compareScenarios(
        {
          annualPremiumBudget: { value: 30_000, status: "known" },
          tenuresYears: [15, 28],
          assumptionProfile: "baseline",
          coverageFocus: "balanced_needs",
        },
        revokedConsents,
        { serviceMode: "mock" },
      ),
      futureShieldService.simulate(
        {
          incomeShockPercent: 25,
          expenseIncreasePercent: 15,
          tenureYears: 20,
          proposedCoverInr: 15_000_000,
        },
        revokedConsents,
        { serviceMode: "mock" },
      ),
    ]);

    for (const r of [calcR, listR, getR, cmpR, fsR]) {
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.mode).toBe("consent_paused");
        expect(r.recoveryRoute).toBe("/settings/privacy");
      }
    }

    // Triggering store action after revocation clears cached activeRun cleanly
    await store.runNeedsAnalysis(validDraft, revokedConsents, { serviceMode: "mock" });
    expect(useFinancialIntelligenceStore.getState().activeRun).toBeNull();
    expect(
      useFinancialIntelligenceStore.getState().capabilityFeedback.needsAnalysis.status,
    ).toBe("consent_paused");
  });

  it("maintains static synthetic fixture consistency (32-yr extended horizon & honest employer cover attribution)", async () => {
    const onboarding = createInitialOnboardingRecord();
    onboarding.personal.fullName = { ...onboarding.personal.fullName, value: "Meera", status: "known" };
    onboarding.protection.hasEmployerLifeInsurance = {
      ...onboarding.protection.hasEmployerLifeInsurance,
      value: null,
      status: "unknown",
    };

    const draft = hydrateCustomerEngineDraft({
      onboardingRecord: onboarding,
      accountProfile: BASE_ACCOUNT_PROFILE, // preferredPolicyDurationYears: 25
      consents: MOCK_CONSENTS,
    });

    // Reject unacknowledged calculate submission
    const rejected = await financialEngineService.calculate(
      draft,
      {
        assumptionProfile: "extended_horizon",
        includeEmployerGroupCover: true,
        acknowledgesNonHealthJobLossBoundary: false,
      },
      MOCK_CONSENTS,
      { serviceMode: "mock" },
    );
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) expect(rejected.mode).toBe("validation_error");

    const extendedRun = await financialEngineService.calculate(
      draft,
      {
        assumptionProfile: "extended_horizon",
        includeEmployerGroupCover: true,
        acknowledgesNonHealthJobLossBoundary: true,
      },
      MOCK_CONSENTS,
      { serviceMode: "mock" },
    );
    expect(extendedRun.ok).toBe(true);
    if (extendedRun.ok) {
      // Static fixture preserves 32-year horizon consistency matching extendedHorizonYears: 32
      expect(extendedRun.data.recommendedTenureYears).toBe(32);
      expect(extendedRun.data.provenance.assumptions.extendedHorizonYears).toBe(32);
      expect(extendedRun.data.profileSnapshotId).toBe("syn-profile-001");
      expect(extendedRun.data.syntheticLabel).toBe("Synthetic Demo Calculation");
      expect(extendedRun.data.isAuthoritativeLiveResult).toBe(false);
      // Session notice explicitly clarifies static fixture figures were NOT computed from Meera's session inputs
      expect(extendedRun.data.customerSessionNotices?.[0]).toMatch(/NOT calculated from Meera/i);
      // Unknown employer cover keeps portability caution active instead of treating null as absent
      expect(
        extendedRun.data.customerSessionNotices?.some((n) => /Unknown\/Not Provided/i.test(n)),
      ).toBe(true);
    }

    // listRuns & getRun work identically across baseline, conservative, extended_horizon, and unknown IDs
    const listRes = await financialEngineService.listRuns(MOCK_CONSENTS, { serviceMode: "mock" });
    expect(listRes.ok).toBe(true);
    if (listRes.ok) {
      expect(listRes.data).toHaveLength(3);
      expect(listRes.data[2]?.recommendedTenureYears).toBe(32);
    }

    const foundRun = await financialEngineService.getRun("syn-calc-extended-003", MOCK_CONSENTS, {
      serviceMode: "mock",
    });
    expect(foundRun.ok).toBe(true);
    if (foundRun.ok) expect(foundRun.data.recommendedTenureYears).toBe(32);

    const missingRun = await financialEngineService.getRun("does-not-exist", MOCK_CONSENTS, {
      serviceMode: "mock",
    });
    expect(missingRun.ok).toBe(false);
    if (!missingRun.ok) expect(missingRun.statusCode).toBe(404);
  });

  it("handles scenario comparisons honestly: arbitrary tenures, coverageFocus, zero-budget & budget-not-provided", async () => {
    // 1. Unsupported arbitrary tenure only -> explicit failure (never silent substitution)
    const unsupportedOnly = await financialEngineService.compareScenarios(
      {
        annualPremiumBudget: { value: 25_000, status: "known" },
        tenuresYears: [25],
        assumptionProfile: "baseline",
        coverageFocus: "balanced_needs",
      },
      MOCK_CONSENTS,
      { serviceMode: "mock" },
    );
    expect(unsupportedOnly.ok).toBe(false);
    if (!unsupportedOnly.ok) {
      expect(unsupportedOnly.mode).toBe("failed");
      expect(unsupportedOnly.message).toMatch(/25/i);
    }

    // 2. Partial overlap [15, 25] -> keeps 15yr option & transparently discloses 25yr unavailability
    const partial = await financialEngineService.compareScenarios(
      {
        annualPremiumBudget: { value: null, status: "not_provided" },
        tenuresYears: [15, 25],
        assumptionProfile: "baseline",
        coverageFocus: "hlv_full",
      },
      MOCK_CONSENTS,
      { serviceMode: "mock" },
    );
    expect(partial.ok).toBe(true);
    if (partial.ok) {
      expect(partial.data.options).toHaveLength(1);
      expect(partial.data.options[0]?.tenureYears).toBe(15);
      expect(partial.data.options[0]?.coverageFocus).toBe("hlv_full");
      expect(partial.data.options[0]?.proposedCoverInr).toBe(21_500_000);
      expect(partial.data.options[0]?.affordabilityStatus).toBe("budget_not_provided");
      expect(partial.data.unavailableTenures).toEqual([
        expect.objectContaining({ tenureYears: 25 }),
      ]);
    }

    // 3. Explicitly Zero (₹0) budget classifies every paid tier as exceeds_budget
    const zeroBudget = await financialEngineService.compareScenarios(
      {
        annualPremiumBudget: { value: 0, status: "zero" },
        tenuresYears: [15, 28],
        assumptionProfile: "conservative",
        coverageFocus: "gap_closing",
      },
      MOCK_CONSENTS,
      { serviceMode: "mock" },
    );
    expect(zeroBudget.ok).toBe(true);
    if (zeroBudget.ok) {
      expect(zeroBudget.data.statedBudgetInr).toBe(0);
      expect(zeroBudget.data.options.every((o) => o.affordabilityStatus === "exceeds_budget")).toBe(
        true,
      );
      expect(zeroBudget.data.options.every((o) => o.residualGapInr === 0)).toBe(true);
    }
  });

  it("enforces strict live-mode provenance validation, URL/method checks, and safe 403/503 failure states", async () => {
    const draft = hydrateCustomerEngineDraft({
      onboardingRecord: createInitialOnboardingRecord(),
      accountProfile: BASE_ACCOUNT_PROFILE,
      consents: MOCK_CONSENTS,
    });

    // Unconfigured live URL fails cleanly
    for (const res of [
      await financialEngineService.listRuns(MOCK_CONSENTS, {
        serviceMode: "live",
        liveApiBaseUrl: "",
      }),
      await financialEngineService.getRun("live-run-001", MOCK_CONSENTS, {
        serviceMode: "live",
        liveApiBaseUrl: "",
      }),
    ]) {
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.mode).toBe("failed");
    }

    // Valid HTTP 200 live responses with full provenance normalize consistently
    const liveUrl = "http://127.0.0.1:8000";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      const target = String(url);
      if (target.endsWith("/api/v1/financial-engine/runs") && init?.method === "POST") {
        return new Response(JSON.stringify(makeLiveRunPayload("live-calc-99")), { status: 200 });
      }
      if (target.endsWith("/api/v1/financial-engine/runs")) {
        return new Response(JSON.stringify([makeLiveRunPayload("live-calc-99")]), { status: 200 });
      }
      if (target.endsWith("/api/v1/financial-engine/runs/live-calc-99")) {
        return new Response(JSON.stringify(makeLiveRunPayload("live-calc-99")), { status: 200 });
      }
      if (target.endsWith("/api/v1/financial-engine/scenarios/compare")) {
        return new Response(
          JSON.stringify({
            comparisonId: "live-cmp-1",
            baselineRunId: "live-calc-99",
            computedAt: "2026-12-13T00:00:00Z",
            engineVersion: "1.4.0-python-engine",
            computedBy: "python_deterministic_engine",
            dataOrigin: "live_verified",
            statedBudgetInr: 30_000,
            statedBudgetStatus: "known",
            options: [
              {
                optionId: "opt-1",
                label: "25-Yr Verified Option",
                tenureYears: 25,
                proposedCoverInr: 20_000_000,
                indicativeAnnualPremiumMinInr: 21_000,
                indicativeAnnualPremiumMaxInr: 25_000,
                residualGapInr: 0,
                affordabilityStatus: "within_budget",
                assumptionProfile: "baseline",
                deltaFromBaselineSummary: "Covers calculated gap.",
                tradeoffNote: "Matches retirement horizon.",
              },
            ],
            caveatBanner: "Indicative only.",
            limitations: ["Verified calculation limits."],
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          scenarioId: "live-fs-1",
          input: {
            incomeShockPercent: 25,
            expenseIncreasePercent: 15,
            tenureYears: 25,
            proposedCoverInr: 18_000_000,
          },
          baselineShortfallInr: 2_000_000,
          stressedShortfallInr: 4_500_000,
          monthlySurplusBeforeInr: 65_000,
          monthlySurplusAfterInr: 12_000,
          premiumAffordabilityFlag: "strained_in_scenario",
          isHypotheticalSensitivityOnly: true,
          assumptionsAndLimitations: ["Hypothetical only."],
          dataOrigin: "live_verified",
          computedAt: "2026-12-13T00:00:00Z",
          engineVersion: "1.4.0-python-engine",
          computedBy: "python_deterministic_engine",
        }),
        { status: 200 },
      );
    });

    const [liveCalc, liveList, liveGet, liveCmp, liveFs] = await Promise.all([
      financialEngineService.calculate(
        draft,
        {
          assumptionProfile: "baseline",
          includeEmployerGroupCover: true,
          acknowledgesNonHealthJobLossBoundary: true,
        },
        MOCK_CONSENTS,
        { serviceMode: "live", liveApiBaseUrl: liveUrl },
      ),
      financialEngineService.listRuns(MOCK_CONSENTS, { serviceMode: "live", liveApiBaseUrl: liveUrl }),
      financialEngineService.getRun("live-calc-99", MOCK_CONSENTS, {
        serviceMode: "live",
        liveApiBaseUrl: liveUrl,
      }),
      financialEngineService.compareScenarios(
        {
          annualPremiumBudget: { value: 30_000, status: "known" },
          tenuresYears: [25],
          assumptionProfile: "baseline",
          coverageFocus: "balanced_needs",
          baselineRequiredCoverInr: 18_000_000,
          baselineGapInr: 13_000_000,
          customerAgeYears: 34,
        },
        MOCK_CONSENTS,
        { serviceMode: "live", liveApiBaseUrl: liveUrl },
      ),
      futureShieldService.simulate(
        {
          incomeShockPercent: 25,
          expenseIncreasePercent: 15,
          tenureYears: 25,
          proposedCoverInr: 18_000_000,
        },
        MOCK_CONSENTS,
        {
          serviceMode: "live",
          liveApiBaseUrl: liveUrl,
          futureShieldContext: {
            monthlyIncomeInr: 150_000,
            monthlyHouseholdExpensesInr: 60_000,
            baselineNetRequiredCoverInr: 18_000_000,
            ageYears: 34,
          },
        },
      ),
    ]);

    expect(fetchSpy).toHaveBeenCalledTimes(5);
    const scenarioCall = fetchSpy.mock.calls.find(([u]) =>
      String(u).endsWith("/api/v1/financial-engine/scenarios/compare"),
    );
    expect(scenarioCall?.[1]?.method).toBe("POST");
    expect(new Headers(scenarioCall?.[1]?.headers).get("content-type")).toBe("application/json");
    expect(new Headers(scenarioCall?.[1]?.headers).get("accept")).toBe("application/json");

    const fsCall = fetchSpy.mock.calls.find(([u]) =>
      String(u).endsWith("/api/v1/future-shield/simulate"),
    );
    expect(fsCall?.[1]?.method).toBe("POST");
    expect(new Headers(fsCall?.[1]?.headers).get("content-type")).toBe("application/json");

    expect(liveCalc.ok && liveCalc.data.isAuthoritativeLiveResult && liveCalc.data.syntheticLabel === null).toBe(true);
    expect(liveList.ok && liveList.data[0]?.isAuthoritativeLiveResult && liveList.data[0]?.syntheticLabel === null).toBe(true);
    expect(liveGet.ok && liveGet.data.isAuthoritativeLiveResult && liveGet.data.syntheticLabel === null).toBe(true);
    expect(liveCmp.ok && liveCmp.data.isAuthoritativeLiveResult && liveCmp.data.syntheticLabel === null).toBe(true);
    expect(liveFs.ok && liveFs.data.isAuthoritativeLiveResult && liveFs.data.syntheticLabel === null).toBe(true);

    // Mixed-case "MOCK" engineVersion and tampered computedBy MUST fail contract validation (502)
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ...makeLiveRunPayload("tampered-case"),
          provenance: {
            ...makeLiveRunPayload("tampered-case").provenance,
            engineVersion: "1.0.0-MOCK-Preview",
          },
        }),
        { status: 200 },
      ),
    );
    const mixedCaseMock = await financialEngineService.getRun("tampered-case", MOCK_CONSENTS, {
      serviceMode: "live",
      liveApiBaseUrl: liveUrl,
    });
    expect(mixedCaseMock.ok).toBe(false);
    if (!mixedCaseMock.ok) {
      expect(mixedCaseMock.mode).toBe("failed");
      expect(mixedCaseMock.statusCode).toBe(502);
    }

    // Tampered/invalid provenance on HTTP 200 MUST fail contract validation (never marked live_verified)
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ...makeLiveRunPayload("tampered"),
          provenance: {
            ...makeLiveRunPayload("tampered").provenance,
            computedBy: "mock_deterministic_fixture",
          },
        }),
        { status: 200 },
      ),
    );
    const badProvenance = await financialEngineService.getRun("tampered", MOCK_CONSENTS, {
      serviceMode: "live",
      liveApiBaseUrl: liveUrl,
    });
    expect(badProvenance.ok).toBe(false);
    if (!badProvenance.ok) {
      expect(badProvenance.mode).toBe("failed");
      expect(badProvenance.statusCode).toBe(502);
    }

    // Live 403, 404, 503, and network rejection return safe failures without mock fallback
    fetchSpy.mockResolvedValueOnce(new Response("Forbidden", { status: 403 }));
    const live403 = await financialEngineService.listRuns(MOCK_CONSENTS, {
      serviceMode: "live",
      liveApiBaseUrl: liveUrl,
    });
    expect(live403.ok).toBe(false);
    if (!live403.ok) expect(live403.statusCode).toBe(403);

    fetchSpy.mockResolvedValueOnce(new Response("Not Found", { status: 404 }));
    const live404 = await financialEngineService.getRun("missing-live-id", MOCK_CONSENTS, {
      serviceMode: "live",
      liveApiBaseUrl: liveUrl,
    });
    expect(live404.ok).toBe(false);
    if (!live404.ok) expect(live404.statusCode).toBe(404);

    fetchSpy.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const liveNetworkErr = await financialEngineService.compareScenarios(
      {
        annualPremiumBudget: { value: 30_000, status: "known" },
        tenuresYears: [25],
        assumptionProfile: "baseline",
        coverageFocus: "balanced_needs",
        baselineRequiredCoverInr: 18_000_000,
        baselineGapInr: 13_000_000,
        customerAgeYears: 34,
      },
      MOCK_CONSENTS,
      { serviceMode: "live", liveApiBaseUrl: liveUrl },
    );
    expect(liveNetworkErr.ok).toBe(false);
    if (!liveNetworkErr.ok) {
      expect(liveNetworkErr.mode).toBe("failed");
      expect(liveNetworkErr.message).toMatch(/Failed to fetch/i);
    }

    fetchSpy.mockResolvedValueOnce(new Response("Unavailable", { status: 503 }));
    const live503 = await futureShieldService.simulate(
      {
        incomeShockPercent: 20,
        expenseIncreasePercent: 10,
        tenureYears: 20,
        proposedCoverInr: 10_000_000,
      },
      MOCK_CONSENTS,
      {
        serviceMode: "live",
        liveApiBaseUrl: liveUrl,
        futureShieldContext: {
          monthlyIncomeInr: 150_000,
          monthlyHouseholdExpensesInr: 60_000,
          baselineNetRequiredCoverInr: 18_000_000,
          ageYears: 34,
        },
      },
    );
    expect(live503.ok).toBe(false);
    if (!live503.ok) expect(live503.statusCode).toBe(503);

    expect(PENDING_F3_BACKEND_CONTRACTS.length).toBeGreaterThanOrEqual(4);
  });

  it("isolates capability feedback, generates non-colliding save IDs, manages history, and resets cleanly", async () => {
    const store = useFinancialIntelligenceStore.getState();

    // Error on scenarios must not overwrite needsAnalysis or futureShield feedback
    await store.runScenarioComparison(
      {
        annualPremiumBudget: { value: 30_000, status: "known" },
        tenuresYears: [25],
        assumptionProfile: "baseline",
        coverageFocus: "balanced_needs",
      },
      MOCK_CONSENTS,
      { serviceMode: "mock" },
    );
    expect(useFinancialIntelligenceStore.getState().capabilityFeedback.scenarios.status).toBe("error");
    expect(useFinancialIntelligenceStore.getState().capabilityFeedback.needsAnalysis.status).toBe("idle");

    await store.loadCalculationHistory(MOCK_CONSENTS, { serviceMode: "mock" });
    expect(useFinancialIntelligenceStore.getState().runHistory).toHaveLength(3);
    expect(useFinancialIntelligenceStore.getState().capabilityFeedback.history.status).toBe("success");
    expect(useFinancialIntelligenceStore.getState().capabilityFeedback.scenarios.status).toBe("error");

    store.clearFeedback("scenarios");
    expect(useFinancialIntelligenceStore.getState().capabilityFeedback.scenarios.status).toBe("idle");

    store.updateAssumptions({ assumptionProfile: "extended_horizon" });
    expect(useFinancialIntelligenceStore.getState().staleRunReason).toMatch(/Assumption profile changed/i);

    store.selectHistoryRun("syn-calc-extended-003");
    expect(useFinancialIntelligenceStore.getState().activeRun?.recommendedTenureYears).toBe(32);
    expect(useFinancialIntelligenceStore.getState().staleRunReason).toBeNull();

    store.markRunsStale("Manual profile discrepancy noted.");
    expect(useFinancialIntelligenceStore.getState().staleRunReason).toBe(
      "Manual profile discrepancy noted.",
    );

    // Save -> delete -> re-save produces non-colliding IDs
    await store.runScenarioComparison(
      {
        annualPremiumBudget: { value: 30_000, status: "known" },
        tenuresYears: [15, 28],
        assumptionProfile: "baseline",
        coverageFocus: "balanced_needs",
      },
      MOCK_CONSENTS,
      { serviceMode: "mock" },
    );
    store.saveCurrentComparison("Compare A");
    store.saveCurrentComparison("Compare B");
    const firstId = useFinancialIntelligenceStore.getState().savedComparisons[1]!.savedId;
    const secondId = useFinancialIntelligenceStore.getState().savedComparisons[0]!.savedId;
    expect(firstId).not.toBe(secondId);

    store.removeSavedComparison(secondId);
    store.saveCurrentComparison("Compare C");
    const thirdId = useFinancialIntelligenceStore.getState().savedComparisons[0]!.savedId;
    expect(thirdId).not.toBe(firstId);
    expect(thirdId).not.toBe(secondId);

    // FutureShield save, removal & purgeUnconsentedCachedResults helper check
    await store.runFutureShieldSimulation(
      {
        incomeShockPercent: 25,
        expenseIncreasePercent: 15,
        tenureYears: 25,
        proposedCoverInr: 18_350_000,
        presetLabel: "Moderate Pressure",
      },
      MOCK_CONSENTS,
      { serviceMode: "mock" },
    );
    store.saveCurrentSensitivityRun("Shock Run A");
    const fsId = useFinancialIntelligenceStore.getState().savedSensitivityRuns[0]!.savedId;
    store.removeSavedSensitivityRun(fsId);
    expect(useFinancialIntelligenceStore.getState().savedSensitivityRuns).toHaveLength(0);

    store.purgeUnconsentedCachedResults();
    expect(useFinancialIntelligenceStore.getState().activeRun).toBeNull();
    expect(useFinancialIntelligenceStore.getState().latestComparison).toBeNull();
    expect(useFinancialIntelligenceStore.getState().latestSensitivityRun).toBeNull();

    store.resetFinancialIntelligence();
    expect(useFinancialIntelligenceStore.getState().activeRun).toBeNull();
    expect(useFinancialIntelligenceStore.getState().savedComparisons).toHaveLength(0);
    expect(useFinancialIntelligenceStore.getState().staleRunReason).toBeNull();
  });
});
