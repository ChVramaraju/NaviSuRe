import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AssistantVoiceOrb } from "@/features/ai-assistant/components/AssistantVoiceOrb";
import { generateNaviSuReAiReply } from "@/features/ai-assistant/services/navisureAiEngine";
import { generatePolicyLensAiReply } from "@/features/ai-assistant/services/policyLensAiEngine";
import { useAiAssistantStore } from "@/features/ai-assistant/store/useAiAssistantStore";
import { useCustomerWorkspaceStore } from "@/features/customer/store/useCustomerWorkspaceStore";
import { PlanComparisonExperience } from "@/features/insurance-discovery/components/PlanComparisonExperience";
import { ProductCatalogExperience } from "@/features/insurance-discovery/components/ProductCatalogExperience";
import { RecommendationCandidateCard } from "@/features/insurance-discovery/components/RecommendationCandidateCard";
import { RecommendationsExperience } from "@/features/insurance-discovery/components/RecommendationsExperience";
import { sanitizeDiscoveryCopy } from "@/features/insurance-discovery/utils/formatDiscoveryDisplay";
import { useInsuranceDiscoveryStore } from "@/features/insurance-discovery/store/useInsuranceDiscoveryStore";
import { PolicyAnalysisWorkbench } from "@/features/policylens/components/PolicyAnalysisWorkbench";
import { PolicyComparisonExperience } from "@/features/policylens/components/PolicyComparisonExperience";
import { SYNTHETIC_POLICYLENS_ANALYSES } from "@/features/policylens/model/syntheticPolicyFixtures";
import { usePolicyLensStore } from "@/features/policylens/store/usePolicyLensStore";

let mockSearchParams = new URLSearchParams();
const routerPushMock = vi.fn((url: string) => {
  const [, query = ""] = url.split("?");
  mockSearchParams = new URLSearchParams(query);
});
const routerReplaceMock = vi.fn((url: string) => {
  const [, query = ""] = url.split("?");
  mockSearchParams = new URLSearchParams(query);
});

vi.mock("next/navigation", () => ({
  usePathname: () => "/recommendations",
  useSearchParams: () => mockSearchParams,
  useRouter: () => ({
    push: routerPushMock,
    replace: routerReplaceMock,
  }),
}));

afterEach(() => {
  mockSearchParams = new URLSearchParams();
  routerPushMock.mockClear();
  routerReplaceMock.mockClear();
  cleanup();
  vi.restoreAllMocks();
  act(() => {
    useCustomerWorkspaceStore.getState().resetCustomerWorkspace();
    useInsuranceDiscoveryStore.getState().resetDiscoveryStore();
    usePolicyLensStore.getState().resetPolicyLensStore();
    useAiAssistantStore.getState().resetAllAssistants();
  });
});

function setConsentState(
  purpose: "insurance_suitability_matching" | "policy_document_intelligence" | "ai_advisory",
  desired: boolean,
) {
  const store = useCustomerWorkspaceStore.getState();
  const current = store.consents.find((c) => c.purpose === purpose)?.granted ?? false;
  if (current !== desired) {
    store.toggleConsentPurpose(purpose);
  }
}

describe("INS-F4 Real-Insurer Readiness, 6-Tier Provenance, Dual AI Assistants & Voice System", () => {
  it("supports synthetic insurer filtering, pending Indian insurer registry disclosure, 6-tier dossier provenance, mobile filter drawer, and Ask NaviSuRe AI handoff", async () => {
    const user = userEvent.setup({ delay: null });
    const { rerender } = render(<ProductCatalogExperience serviceMode="mock" hasLiveAuthSession />);

    // Expand real Indian insurer readiness registry & assert honest Stage 4 pending posture
    await user.click(screen.getByTestId("toggle-insurer-readiness"));
    const readiness = screen.getByTestId("insurer-readiness-section");
    expect(readiness).toHaveTextContent("HDFC Life");
    expect(readiness).toHaveTextContent("LIC of India");
    expect(readiness).toHaveTextContent("ICICI Pru Life");
    expect(readiness).toHaveTextContent("SBI Life");
    expect(readiness).toHaveTextContent("Axis Max Life");
    expect(readiness).toHaveTextContent("Pending Stage 4");

    // Filter by Synthetic Insurer A reduces results cleanly
    await user.click(screen.getByTestId("insurer-filter-syn-ins-a"));
    expect(screen.getByTestId("catalog-result-count")).not.toHaveTextContent("Showing 14 of 14 plans");

    // Mobile filter sheet opens cleanly and exposes insurer + premium controls
    await user.click(screen.getByTestId("mobile-catalog-filter-open"));
    expect(screen.getByTestId("mobile-catalog-filter-sheet")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Close mobile filters/i }));

    await user.click(screen.getByRole("button", { name: /Reset Filters/i }));
    await user.click(screen.getByTestId("inspect-plan-syn-prod-01"));
    rerender(<ProductCatalogExperience serviceMode="mock" hasLiveAuthSession />);

    const dossier = await screen.findByTestId("product-dossier-sheet");
    expect(dossier).toHaveTextContent("Evidence Source & 6-Tier Provenance Metadata");
    expect(dossier).toHaveTextContent("Synthetic Insurer A (Demo Only)");

    // Clicking Ask NaviSuRe AI sets pending prompt cleanly
    await user.click(screen.getByTestId("dossier-ask-ai-link"));
    expect(useAiAssistantStore.getState().pendingNavisurePrompt).toMatch(/NaviDemo Shield Plan 1/i);
  }, 20000);

  it("drives multi-turn NaviSuRe AI, Voice Preview transcript edit/submit, executable shortlist actions, and revokes on D2 consent withdrawal", async () => {
    const user = userEvent.setup({ delay: null });
    act(() => {
      setConsentState("insurance_suitability_matching", true);
      setConsentState("ai_advisory", true);
      useInsuranceDiscoveryStore.getState().clearShortlist();
    });

    render(<RecommendationsExperience serviceMode="mock" hasLiveAuthSession />);
    await screen.findByTestId("eligibility-hard-filter-panel");

    // Ask ₹8 lakh income rule-of-thumb question
    await user.type(
      screen.getByTestId("navisure-ai-chat-input"),
      "My annual income is ₹8 lakh — how much term cover should I consider?",
    );
    await user.click(screen.getByTestId("navisure-ai-chat-submit"));

    const feed = await screen.findByTestId("navisure-ai-messages-feed");
    expect(feed).toHaveTextContent(/₹8 lakh/i);
    expect(feed).toHaveTextContent(/Python Financial Engine \(\/needs-analysis\)/i);

    // Ask about HDFC Life & verify honest non-fabrication
    await user.type(screen.getByTestId("navisure-ai-chat-input"), "Compare HDFC Life plans");
    await user.click(screen.getByTestId("navisure-ai-chat-submit"));
    expect(screen.getByTestId("navisure-ai-messages-feed")).toHaveTextContent(
      /HDFC Life.*pending Stage 4/i,
    );

    // Ask to shortlist top suitable plans & execute clickable action chip
    await user.type(screen.getByTestId("navisure-ai-chat-input"), "Shortlist top 2 options");
    await user.click(screen.getByTestId("navisure-ai-chat-submit"));

    const shortlistChips = await screen.findAllByTestId("assistant-action-shortlist_plan");
    expect(shortlistChips.length).toBeGreaterThan(0);
    await user.click(shortlistChips[0]!);
    expect(useInsuranceDiscoveryStore.getState().shortlistedProductIds.length).toBeGreaterThan(0);

    // Voice transcript sample -> edit -> submit voice turn
    await user.click(screen.getByTestId("navisure-ai-voice-sample-btn"));
    const previewInput = await screen.findByTestId("navisure-ai-transcript-input");
    await user.clear(previewInput);
    await user.type(previewInput, "What lower-premium options keep cover realistic?");
    await user.click(screen.getByTestId("navisure-ai-submit-voice-btn"));
    expect(screen.getByTestId("navisure-ai-messages-feed")).toHaveTextContent(/Voice Query/i);

    // Hands-free & mute toggles
    const handsFreeBtn = screen.getByTestId("navisure-ai-handsfree-toggle");
    await user.click(handsFreeBtn);
    expect(handsFreeBtn).toHaveAttribute("aria-checked", "true");
    await user.click(screen.getByTestId("navisure-ai-mute-toggle"));

    // Revoking ai_advisory immediately purges NaviSuRe AI thread & locks assistant
    act(() => {
      setConsentState("ai_advisory", false);
    });
    expect(await screen.findByTestId("navisure-ai-consent-blocked")).toBeInTheDocument();
    expect(useAiAssistantStore.getState().navisure_ai.messages).toHaveLength(0);
  }, 25000);

  it("renders all AssistantVoiceOrb states accessibly and enforces honest unavailable mic fallback", async () => {
    const user = userEvent.setup({ delay: null });
    const states = ["idle", "listening", "processing", "speaking", "interrupted", "unavailable"] as const;
    const { rerender } = render(
      <AssistantVoiceOrb orbState="idle" personaTitle="NaviSuRe AI" onPress={() => undefined} />,
    );

    for (const s of states) {
      rerender(
        <AssistantVoiceOrb orbState={s} personaTitle="NaviSuRe AI" onPress={() => undefined} />,
      );
      expect(screen.getByTestId("assistant-voice-orb-button")).toHaveAttribute("data-voice-state", s);
    }

    cleanup();

    // Pressing Voice Orb without SpeechRecognition emits honest unavailable state in jsdom
    act(() => {
      setConsentState("insurance_suitability_matching", true);
      setConsentState("ai_advisory", true);
    });
    render(<RecommendationsExperience serviceMode="mock" hasLiveAuthSession />);
    await user.click(screen.getByTestId("assistant-voice-orb-button"));
    expect(await screen.findByTestId("navisure-ai-voice-error")).toHaveTextContent(
      /Web Speech API.*unavailable/i,
    );
  }, 15000);

  it("renders Comparison Executive Summary Digest & Ask NaviSuRe AI on /compare", async () => {
    const user = userEvent.setup({ delay: null });
    act(() => {
      setConsentState("insurance_suitability_matching", true);
      setConsentState("ai_advisory", true);
      useInsuranceDiscoveryStore.getState().clearShortlist();
      useInsuranceDiscoveryStore.getState().toggleShortlistProduct("syn-prod-01");
      useInsuranceDiscoveryStore.getState().toggleShortlistProduct("syn-prod-04");
    });

    render(<PlanComparisonExperience serviceMode="mock" />);
    expect(screen.getByTestId("compare-summary-digest")).toHaveTextContent(/Material Differences/i);

    await user.type(
      screen.getByTestId("compare-ai-chat-input"),
      "What are the biggest differences between these shortlisted plans?",
    );
    await user.click(screen.getByTestId("compare-ai-chat-submit"));
    expect(await screen.findByTestId("compare-ai-messages-feed")).toHaveTextContent(
      /Comparing NaviDemo Shield Plan 1 vs\. NaviDemo Shield Plan 4/i,
    );
  }, 15000);

  it("synchronizes PolicyLens Document Preview pagination, renders Insights Summary, isolates PolicyLens AI, executes jump_to_clause, and purges on revocation", async () => {
    const user = userEvent.setup({ delay: null });
    act(() => {
      setConsentState("insurance_suitability_matching", true);
      setConsentState("policy_document_intelligence", true);
      setConsentState("ai_advisory", true);
      // Seed isolated NaviSuRe AI message to prove persona separation
      useAiAssistantStore.getState().appendUserAndAssistantMessages(
        "navisure_ai",
        {
          messageId: "seed-u",
          role: "user",
          content: "Product catalog query",
          createdAt: "2026-04-01T00:00:00.000Z",
          inputMode: "text",
          dataOrigin: "simulated_local_preview",
        },
        {
          messageId: "seed-a",
          role: "assistant",
          content: "Catalog summary",
          createdAt: "2026-04-01T00:00:00.000Z",
          inputMode: "text",
          dataOrigin: "simulated_local_preview",
        },
      );
    });

    render(<PolicyAnalysisWorkbench analysisId="syn-policylens-002" serviceMode="mock" />);

    expect(screen.getByTestId("policylens-document-preview")).toHaveTextContent(/Page 2/i);
    expect(screen.getByTestId("policy-insights-digest")).toHaveTextContent(/2 Clauses/i);

    // Navigate to Page 4 inside Document Preview and confirm active clause switches to Schedule A
    await user.click(screen.getByTestId("preview-page-btn-4"));
    expect(screen.getByTestId("policylens-document-preview")).toHaveTextContent(/Page 4/i);
    expect(screen.getByTestId("active-clause-detail")).toHaveTextContent(/Schedule A/i);

    // Ask PolicyLens AI about employer resignation -> returns Contradicted + clickable jump_to_clause back to Clause 4.3 (Page 2)
    await user.type(
      screen.getByTestId("policylens-ai-chat-input"),
      "Does my employer group cover stay valid if I leave my employer?",
    );
    await user.click(screen.getByTestId("policylens-ai-chat-submit"));

    const aiFeed = await screen.findByTestId("policylens-ai-messages-feed");
    expect(aiFeed).toHaveTextContent(/Clause 4\.3/i);
    expect(aiFeed).toHaveTextContent(/Contradicted/i);
    expect(aiFeed).not.toHaveTextContent("Catalog summary");

    await user.click(within(aiFeed).getByTestId("assistant-action-jump_to_clause"));
    expect(screen.getByTestId("policylens-document-preview")).toHaveTextContent(/Page 2/i);

    // Unmentioned question returns explicit Unknown / Requires Review
    await user.type(
      screen.getByTestId("policylens-ai-chat-input"),
      "Does this guarantee helicopter evacuation cover in Zurich?",
    );
    await user.click(screen.getByTestId("policylens-ai-chat-submit"));
    expect(screen.getByTestId("policylens-ai-messages-feed")).toHaveTextContent(
      /Unknown \/ Requires Review/i,
    );

    // Revoking policy_document_intelligence purges ONLY policylens_ai without erasing navisure_ai product thread
    act(() => {
      setConsentState("policy_document_intelligence", false);
    });
    expect(await screen.findByTestId("policylens-ai-consent-blocked")).toBeInTheDocument();
    expect(useAiAssistantStore.getState().policylens_ai.messages).toHaveLength(0);
    expect(useAiAssistantStore.getState().navisure_ai.messages).toHaveLength(2);
  }, 20000);

  it("mounts PolicyLens AI cleanly inside Policy Comparison workbench and validates pure engine helpers directly", () => {
    const doc2 = SYNTHETIC_POLICYLENS_ANALYSES[1]!;
    const doc3 = SYNTHETIC_POLICYLENS_ANALYSES[2]!;
    const docDiffReply = generatePolicyLensAiReply({
      question: "What are the differences?",
      inputMode: "text",
      activeDocument: doc2,
      secondaryDocument: doc3,
    });
    expect(docDiffReply.content).toMatch(/Comparing synthetic-employer-group-certificate/i);

    const jobLossReply = generateNaviSuReAiReply({
      question: "Does pure term pay if I lose my job?",
      inputMode: "text",
      context: {
        mode: "authenticated_customer",
        isAuthenticatedSession: true,
        suitabilityConsentGranted: true,
        aiAdvisoryConsentGranted: true,
        profileSource: "onboarding_and_f3",
        customerAge: 31,
        annualIncomeInr: 1_200_000,
        targetCoverGapInr: 15_000_000,
        needsApproachCoverInr: 18_000_000,
        hlvRecommendedCoverInr: 20_000_000,
        statedAnnualBudgetInr: 25_000,
        statedBudgetStatus: "known",
        preferredHorizonYears: 25,
        retirementAge: 60,
        dependentsCount: 2,
        hasExistingEmployerGroupCover: true,
        missingRequiredFields: [],
        notices: [],
      },
      evaluationRun: null,
      products: [],
      shortlistedIds: [],
    });
    expect(jobLossReply.content).toMatch(/NOT substitute.*involuntary job-loss/i);

    render(<PolicyComparisonExperience serviceMode="mock" />);
    expect(screen.getByTestId("policylens-compare-ai-desktop-panel")).toBeInTheDocument();
  });

  it("never displays mock badge or false paused notice in live mode when ai_advisory is granted, and sanitizes <add SA> placeholders", () => {
    const cleaned = sanitizeDiscoveryCopy(" Sum Assured on Death: <add SA> *");
    expect(cleaned).not.toContain("<add");
    expect(cleaned).not.toContain("");
    expect(cleaned).toMatch(/quotation/i);

    const sampleProduct = useInsuranceDiscoveryStore.getState().products[0]!;
    render(
      <RecommendationCandidateCard
        candidate={{
          product: { ...sampleProduct, isSyntheticFixture: false },
          rank: 1,
          compositeFitScore: 95,
          suitabilitySummary: "Passed deterministic rules.",
          whyRecommended: [" Sum Assured on Death: <add SA> *"],
          exclusionsToNote: ["Suicide exclusion applies in year 1."],
          uncertaintyNotices: [],
          tradeOffSummary: "Quote required at insurer checkout.",
          aiPlainLanguageNarrative: null,
          aiNarrativeOrigin: "live_verified_llm",
          underwritingNotice: "Subject to Insurer Medical & Financial Underwriting",
          factors: [],
        }}
        isPrimaryRecommendation
        aiAdvisoryGranted
        serviceMode="live"
        qaTurns={[]}
        isShortlisted={false}
        shortlistCount={0}
        onToggleShortlist={vi.fn()}
        onAskQuestion={vi.fn(async () => undefined)}
        onOpenChallenge={vi.fn()}
      />,
    );

    const aiBox = screen.getByTestId(`rec-ai-narrative-${sampleProduct.productId}`);
    expect(aiBox).toHaveTextContent(/Live AI Ready/i);
    expect(aiBox).not.toHaveTextContent(/Simulated AI Template/i);
    expect(aiBox).not.toHaveTextContent(/is turned off/i);
    const card = screen.getByTestId(`recommendation-card-${sampleProduct.productId}`);
    expect(card).not.toHaveTextContent("<add SA>");
    expect(card).not.toHaveTextContent("");
  });
});
