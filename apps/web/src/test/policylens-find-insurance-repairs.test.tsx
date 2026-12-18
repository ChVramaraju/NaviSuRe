import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetchJson } from "@navisure/api-client";
import { WorkspaceRouteLoadingSkeleton } from "@/components/shared/workspace-route-loading";
import { generateNaviSuReAiReply } from "@/features/ai-assistant/services/navisureAiEngine";
import { generatePolicyLensAiReply } from "@/features/ai-assistant/services/policyLensAiEngine";
import { useAiAssistantStore } from "@/features/ai-assistant/store/useAiAssistantStore";
import { useCustomerWorkspaceStore } from "@/features/customer/store/useCustomerWorkspaceStore";
import {
  buildMockRecommendationQaTurn,
  evaluateCatalogEligibilityAndSuitability,
} from "@/features/insurance-discovery/model/evaluateDiscoveryEligibility";
import type { HydratedDiscoveryContext } from "@/features/insurance-discovery/model/insuranceDiscoveryTypes";
import { useInsuranceDiscoveryStore } from "@/features/insurance-discovery/store/useInsuranceDiscoveryStore";
import { PolicyAnalysisWorkbench } from "@/features/policylens/components/PolicyAnalysisWorkbench";
import { SYNTHETIC_POLICYLENS_ANALYSES } from "@/features/policylens/model/syntheticPolicyFixtures";
import { usePolicyLensStore } from "@/features/policylens/store/usePolicyLensStore";
import { createLiveServiceAdapter } from "@/services/live-adapter";

function setConsent(
  purpose:
    | "ai_advisory"
    | "policy_document_intelligence"
    | "financial_analysis"
    | "insurance_suitability_matching",
  desired: boolean,
) {
  const store = useCustomerWorkspaceStore.getState();
  const current = store.consents.find((c) => c.purpose === purpose)?.granted ?? false;
  if (current !== desired) {
    store.toggleConsentPurpose(purpose);
  }
}

describe("PolicyLens + Find My Insurance Regression Repairs", () => {
  beforeEach(() => {
    act(() => {
      useCustomerWorkspaceStore.getState().resetCustomerWorkspace();
      useInsuranceDiscoveryStore.getState().resetDiscoveryStore();
      usePolicyLensStore.getState().resetPolicyLensStore();
      useAiAssistantStore.getState().resetAllAssistants();
      setConsent("ai_advisory", true);
      setConsent("policy_document_intelligence", true);
      setConsent("financial_analysis", true);
      setConsent("insurance_suitability_matching", true);
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("answers distinct PolicyLens questions differently and marks unsupported clauses Unknown / Requires Review", () => {
    const doc1 = SYNTHETIC_POLICYLENS_ANALYSES[0]!;
    const qDeath = generatePolicyLensAiReply({
      question: "What does the Sum Assured death benefit clause state?",
      inputMode: "text",
      activeDocument: doc1,
    });
    const qUnknown = generatePolicyLensAiReply({
      question: "Does this policy guarantee lunar shuttle evacuation?",
      inputMode: "text",
      activeDocument: doc1,
    });

    expect(qDeath.content).not.toEqual(qUnknown.content);
    expect(qDeath.evidence?.verdictLabel).not.toBe("Unknown / Requires Review");
    expect(qUnknown.evidence?.verdictLabel).toBe("Unknown / Requires Review");
    expect(qUnknown.evidence?.verbatimQuotes).toHaveLength(0);

    const qGenericFalsePos = generatePolicyLensAiReply({
      question: "Does India term insurance pay solar flare damage?",
      inputMode: "text",
      activeDocument: doc1,
    });
    expect(qGenericFalsePos.evidence?.verdictLabel).toBe("Unknown / Requires Review");
    expect(qGenericFalsePos.evidence?.verbatimQuotes).toHaveLength(0);
  });

  it("isolates PolicyLens chat threads per document when switching analyses in PolicyAnalysisWorkbench", async () => {
    const user = userEvent.setup();
    const firstRender = render(
      <PolicyAnalysisWorkbench analysisId="syn-policylens-001" serviceMode="mock" />,
    );

    await user.type(
      screen.getByTestId("policylens-ai-chat-input"),
      "Does this document cover death benefit?",
    );
    await user.click(screen.getByTestId("policylens-ai-chat-submit"));
    const feed1 = await screen.findByTestId("policylens-ai-messages-feed");
    expect(feed1).toHaveTextContent(/death benefit/i);

    firstRender.unmount();

    render(<PolicyAnalysisWorkbench analysisId="syn-policylens-002" serviceMode="mock" />);
    expect(useAiAssistantStore.getState().policylens_ai.messages).toHaveLength(0);

    await user.type(
      screen.getByTestId("policylens-ai-chat-input"),
      "Does employer cover port after leaving?",
    );
    await user.click(screen.getByTestId("policylens-ai-chat-submit"));
    const feed2 = await screen.findByTestId("policylens-ai-messages-feed");
    expect(feed2).toHaveTextContent(/Clause 4\.3/i);
    expect(feed2).not.toHaveTextContent(/death benefit/i);

    expect(
      useAiAssistantStore.getState().policylensThreadsByDocId["syn-policylens-001"],
    ).toHaveLength(2);
    expect(
      useAiAssistantStore.getState().policylensThreadsByDocId["syn-policylens-002"],
    ).toHaveLength(2);
  }, 15000);

  it("keeps Find My Insurance product Q&A and NaviSuRe AI question-specific and product-isolated", () => {
    const catalog = useInsuranceDiscoveryStore.getState().products;
    const p1 = catalog[0]!;
    const p2 = catalog[1]!;

    const qaRiders = buildMockRecommendationQaTurn({
      product: p1,
      question: "What rider options are available?",
    });
    const qaFit = buildMockRecommendationQaTurn({
      product: p2,
      question: "Why is this plan recommended or suitable?",
    });
    const qaUnknown = buildMockRecommendationQaTurn({
      product: p1,
      question: "Does this plan cover lunar evacuation?",
    });
    const qaJobLoss = buildMockRecommendationQaTurn({
      product: p1,
      question: "Does pure term pay if I lose my job?",
    });

    expect(qaRiders.status).toBe("answered_with_evidence");
    expect(qaRiders.answer).toContain(p1.productName);
    expect(qaFit.status).toBe("answered_with_evidence");
    expect(qaFit.answer).toContain(p2.productName);
    expect(qaRiders.answer).not.toEqual(qaFit.answer);
    expect(qaUnknown.status).toBe("unknown_requires_review");
    expect(qaJobLoss.status).toBe("answered_with_evidence");
    expect(qaJobLoss.answer).toMatch(/does NOT substitute/i);

    const ctx: HydratedDiscoveryContext = {
      mode: "authenticated_customer",
      isAuthenticatedSession: true,
      suitabilityConsentGranted: true,
      aiAdvisoryConsentGranted: true,
      profileSource: "onboarding_and_f3",
      customerAge: 32,
      annualIncomeInr: 1_500_000,
      targetCoverGapInr: 12_000_000,
      needsApproachCoverInr: 15_000_000,
      hlvRecommendedCoverInr: 18_000_000,
      statedAnnualBudgetInr: 30_000,
      statedBudgetStatus: "known",
      preferredHorizonYears: 25,
      retirementAge: 60,
      dependentsCount: 2,
      hasExistingEmployerGroupCover: false,
      missingRequiredFields: [],
      notices: [],
    };

    const r1 = generateNaviSuReAiReply({
      question: "What riders are offered?",
      inputMode: "text",
      context: ctx,
      evaluationRun: null,
      products: catalog,
      shortlistedIds: [],
      selectedProductId: p1.productId,
    });
    const r2 = generateNaviSuReAiReply({
      question: "Explain the waiting period and exclusions",
      inputMode: "voice",
      context: ctx,
      evaluationRun: null,
      products: catalog,
      shortlistedIds: [],
      selectedProductId: p1.productId,
    });

    expect(r1.content).not.toEqual(r2.content);
    expect(r1.inputMode).toBe("text");
    expect(r2.inputMode).toBe("voice");
    expect(r2.content).toMatch(/waiting period/i);

    const evalRun = evaluateCatalogEligibilityAndSuitability({
      products: catalog,
      context: ctx,
      aiAdvisoryGranted: true,
    });
    const rBudget = generateNaviSuReAiReply({
      question: "Which of those pure term plans fits my budget best?",
      inputMode: "text",
      context: ctx,
      evaluationRun: evalRun,
      products: catalog,
      shortlistedIds: [],
      selectedProductId: p1.productId,
    });
    expect(rBudget.content).toMatch(/lowest indicative annual outlay/i);

    const rUnsupported = generateNaviSuReAiReply({
      question: "Does this plan cover lunar evacuation?",
      inputMode: "text",
      context: ctx,
      evaluationRun: evalRun,
      products: catalog,
      shortlistedIds: [],
      selectedProductId: p1.productId,
    });
    expect(rUnsupported.content).toMatch(/Unknown \/ Not Verified/i);
  });

  it("renders WorkspaceRouteLoadingSkeleton and deduplicates access-token lookups + sets timeout signal", async () => {
    render(<WorkspaceRouteLoadingSkeleton label="Loading Test Route..." />);
    expect(screen.getByTestId("workspace-route-loading")).toHaveTextContent("Loading Test Route...");

    const fetchSpy = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ consents: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    try {
      const tokenSpy = vi.fn().mockResolvedValue("jwt-single-lookup-token");
      const adapter = createLiveServiceAdapter({
        getAccessToken: tokenSpy,
        timeoutMs: 5_000,
      });
      await adapter.listConsents();

      expect(tokenSpy).toHaveBeenCalledTimes(1);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const reqInit = fetchSpy.mock.calls[0]?.[1] as RequestInit | undefined;
      expect(reqInit?.signal).toBeDefined();

      await apiFetchJson(
        { baseUrl: "http://127.0.0.1:58000", timeoutMs: 2_500 },
        "/api/v1/consents",
        { headers: { Authorization: "Bearer pre-set" } },
      );
      expect(tokenSpy).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
