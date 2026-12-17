import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import enMessages from "../../messages/en.json";

vi.mock("next/navigation", () => ({
  usePathname: () => "/products",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
}));
import { hydrateCustomerEngineDraft } from "@/features/financial-intelligence/model/hydrateCustomerEngineDraft";
import {
  financialEngineService,
  futureShieldService,
} from "@/features/financial-intelligence/services/financialIntelligenceAdapter";
import { useFinancialIntelligenceStore } from "@/features/financial-intelligence/store/useFinancialIntelligenceStore";
import { ProductCatalogExperience } from "@/features/insurance-discovery/components/ProductCatalogExperience";
import { hydrateDiscoveryContext } from "@/features/insurance-discovery/model/evaluateDiscoveryEligibility";
import { recommendationService } from "@/features/insurance-discovery/services/insuranceDiscoveryAdapter";
import { useInsuranceDiscoveryStore } from "@/features/insurance-discovery/store/useInsuranceDiscoveryStore";
import { PolicyLensLandingExperience } from "@/features/policylens/components/PolicyLensLandingExperience";
import { usePolicyLensStore } from "@/features/policylens/store/usePolicyLensStore";
import { createInitialOnboardingRecord } from "@/features/onboarding/model/onboardingState";
import type { ConsentRecord } from "@navisure/shared-types";

function renderWithIntl(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      {ui}
    </NextIntlClientProvider>,
  );
}

const GRANTED_CONSENTS: ConsentRecord[] = [
  {
    purpose: "financial_analysis",
    granted: true,
    updatedAt: "2026-12-15T05:00:00Z",
    version: "2026-12-d2-v2",
    explanation: "Deterministic HLV & Needs Analysis consent",
  },
  {
    purpose: "insurance_suitability_matching",
    granted: true,
    updatedAt: "2026-12-15T05:00:00Z",
    version: "2026-12-d2-v2",
    explanation: "Personalized suitability matching consent",
  },
];

const EMPTY_ACCOUNT_PROFILE = {
  fullName: "",
  preferredLocale: "en" as const,
  themePreference: "system" as const,
  cityAndLocation: "",
  occupation: "",
  employmentStatus: "salaried" as const,
  retirementAge: 60,
  preferredPolicyDurationYears: 25,
};

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SERVICE_MODE", "live");
  vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "http://127.0.0.1:58000");
  useInsuranceDiscoveryStore.getState().resetDiscoveryStore();
  usePolicyLensStore.getState().resetPolicyLensStore();
  useFinancialIntelligenceStore.getState().resetFinancialIntelligence();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Phase C Live-Mode Financial Intelligence & Insurance Discovery Integration", () => {
  it("never falls back to Aarav synthetic fixtures when live onboarding profile is empty", () => {
    const emptyRecord = createInitialOnboardingRecord();
    const hydrated = hydrateCustomerEngineDraft({
      onboardingRecord: emptyRecord,
      accountProfile: EMPTY_ACCOUNT_PROFILE,
      accountProfileOrigin: "live_verified",
      consents: GRANTED_CONSENTS,
      serviceMode: "live",
    });

    expect(hydrated.sourceOrigin).toBe("live_empty_profile");
    expect(hydrated.sourceLabel).toBe("Onboarding Needed (No Profile Yet)");
    expect(hydrated.displayName).toBeNull();
    expect(hydrated.reusedFromF4AndF2C.ageYears.value).toBeNull();
    expect(hydrated.reusedFromF4AndF2C.monthlyIncomeInr.value).toBeNull();
    expect(hydrated.missingOrIncompleteFields.length).toBeGreaterThanOrEqual(2);
  });

  it("preserves budget_not_provided and rejects mock fallback across financialNeeds, scenarios, and FutureShield in live mode", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({
        id: "run-live-123",
        user_id: "user-live-1",
        engine_version: "navisure-fin-engine-2026.1",
        computed_by: "python_deterministic_engine",
        data_origin: "live_verified",
        hlv_cover_inr: "22500000.00",
        needs_approach_cover_inr: "19400000.00",
        recommended_cover_inr: "22500000.00",
        net_required_cover_inr: "22500000.00",
        protection_gap_inr: "20000000.00",
        liquid_offset_applied_inr: "0.00",
        existing_cover_counted_inr: "0.00",
        illiquid_property_excluded_inr: "0.00",
        real_discount_rate_pct: "3.5",
        assumption_profile: "baseline",
        affordability_band: "budget_not_provided",
        estimated_affordable_premium_inr: "24000.00",
        missing_inputs: [],
        unknown_inputs: [],
        assumptions: ["Baseline"],
        limitations: ["Life only"],
        methodology_notes: ["HLV"],
        breakdown: [
          {
            item_key: "hlv",
            category: "income_value",
            label: "HLV",
            amount_inr: "22500000.00",
            counted_in_offset: false,
            note: "Income replacement PV",
          },
        ],
        created_at: "2026-12-15T05:15:00Z",
      }),
    } as Response);

    const draft = hydrateCustomerEngineDraft({
      onboardingRecord: createInitialOnboardingRecord(),
      accountProfile: { ...EMPTY_ACCOUNT_PROFILE, fullName: "Ramaraju Real" },
      accountProfileOrigin: "live_verified",
      consents: GRANTED_CONSENTS,
      serviceMode: "live",
    });

    draft.reusedFromF4AndF2C.ageYears = {
      value: 31,
      status: "known",
      sourceOrigin: "f4_onboarding",
    };
    draft.reusedFromF4AndF2C.monthlyIncomeInr = {
      value: 150000,
      status: "known",
      sourceOrigin: "f4_onboarding",
    };
    draft.reusedFromF4AndF2C.monthlyHouseholdExpensesInr = {
      value: 60000,
      status: "known",
      sourceOrigin: "f4_onboarding",
    };

    const res = await financialEngineService.calculate(
      draft,
      {
        assumptionProfile: "baseline",
        includeEmployerGroupCover: true,
        acknowledgesNonHealthJobLossBoundary: true,
      },
      GRANTED_CONSENTS,
      { serviceMode: "live", liveApiBaseUrl: "http://127.0.0.1:58000" },
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.affordabilityStatus).toBe("budget_not_provided");
      expect(res.data.isAuthoritativeLiveResult).toBe(true);
      expect(res.data.syntheticLabel).toBeNull();
    }

    // Scenarios without customer inputs in live mode must fail validation without sending 15000000/34 fallbacks
    const badScenario = await financialEngineService.compareScenarios(
      {
        annualPremiumBudget: { value: 25000, status: "known" },
        tenuresYears: [10, 20, 30],
        assumptionProfile: "baseline",
        coverageFocus: "balanced_needs",
      },
      GRANTED_CONSENTS,
      { serviceMode: "live", liveApiBaseUrl: "http://127.0.0.1:58000" },
    );
    expect(badScenario.ok).toBe(false);

    // FutureShield without customer baseline in live mode must fail validation without sending 150000/60000/15000000 fallbacks
    const badFs = await futureShieldService.simulate(
      {
        incomeShockPercent: 25,
        expenseIncreasePercent: 0,
        tenureYears: 20,
        proposedCoverInr: 15000000,
      },
      GRANTED_CONSENTS,
      { serviceMode: "live", liveApiBaseUrl: "http://127.0.0.1:58000" },
    );
    expect(badFs.ok).toBe(false);
  });

  it("keeps live catalog empty with zero synthetic product seeding and rejects unverified evaluation inputs cleanly", async () => {
    expect(useInsuranceDiscoveryStore.getState().products).toHaveLength(0);
    expect(useInsuranceDiscoveryStore.getState().shortlistedProductIds).toHaveLength(0);

    // Discovery context never substitutes MOCK_CALCULATION_RUN (age 34 / 2.15 Cr) in live mode
    const ctx = hydrateDiscoveryContext({
      requestedMode: "authenticated_customer",
      consents: GRANTED_CONSENTS,
      isAuthenticatedSession: true,
      onboardingRecord: createInitialOnboardingRecord(),
      activeCalculationRun: null,
      serviceMode: "live",
    });
    expect(ctx.customerAge).toBeNull();
    expect(ctx.targetCoverGapInr).toBeNull();
    expect(ctx.profileSource).toBe("insufficient_customer_profile");

    // Live catalog fetch returning 0 verified products renders honest empty notice and never synthetic cards
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/recommendations/evaluate")) {
        return {
          ok: true,
          status: 201,
          json: async () => ({
            outcome_state: "insufficient_information",
            missing_information_reasons: ["Entry age and cover requirement are not provided yet."],
            ranked_candidates: [],
            hard_filter_results: [],
          }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ products: [] }),
      } as Response;
    });

    renderWithIntl(<ProductCatalogExperience serviceMode="live" hasLiveAuthSession={true} />);
    expect(
      await screen.findByText(/No Verified Live Insurer Products Published Yet/i),
    ).toBeInTheDocument();

    // recommendationService in live mode never fabricates 34 / 1500000 / 15000000 when customer context is incomplete
    const recRes = await recommendationService.evaluateAndRecommend({
      context: ctx,
      consents: GRANTED_CONSENTS,
      products: [],
      options: { serviceMode: "live", liveApiBaseUrl: "http://127.0.0.1:58000" },
    });
    const evalCall = fetchMock.mock.calls.find(([u]) => String(u).includes("/recommendations/evaluate"));
    expect(evalCall).toBeDefined();
    const sentBody = JSON.parse(String(evalCall?.[1]?.body ?? "{}")) as Record<string, unknown>;
    expect(sentBody.age_years).toBeNull();
    expect(sentBody.annual_income_inr).toBeNull();
    expect(sentBody.required_cover_inr).toBeNull();
    expect(recRes.ok).toBe(true);
    if (recRes.ok) {
      expect(recRes.data.outcomeState).toBe("insufficient_information");
      expect(recRes.data.recommendations).toEqual([]);
    }
  });

  it("keeps PolicyLens analyses empty with zero synthetic sample cards in live mode and explains staged plans on /products", async () => {
    expect(usePolicyLensStore.getState().analyses).toHaveLength(0);
    renderWithIntl(<PolicyLensLandingExperience serviceMode="live" />);
    expect(await screen.findByTestId("policylens-live-empty")).toBeInTheDocument();
    expect(screen.queryByText(/when Stage 4 backend connects/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/synthetic-employer-group-certificate/i)).not.toBeInTheDocument();

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/api/v1/insurers")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            insurers: [
              {
                insurerId: "ins-hdfc-life",
                displayName: "HDFC Life Insurance Company Limited",
                legalName: "HDFC Life Insurance Company Limited",
                brandName: "HDFC Life",
                shortCode: "HDFCL",
                category: "official_indian_insurer",
                regulatoryRef: "IRDAI Reg #101",
                readinessState: "on_hold",
                maintenanceHold: false,
                supportedCategories: ["pure_term"],
                isSyntheticFixture: false,
                dataOrigin: "live_verified",
                publishedProductCount: 0,
                underReviewProductCount: 5,
              },
            ],
          }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ dataOrigin: "live_verified", products: [] }),
      } as Response;
    });

    useInsuranceDiscoveryStore.getState().resetDiscoveryStore();
    renderWithIntl(<ProductCatalogExperience serviceMode="live" hasLiveAuthSession={true} />);
    expect(await screen.findByText(/5 real Indian life insurance plans are currently staged/i)).toBeInTheDocument();
  });
});
