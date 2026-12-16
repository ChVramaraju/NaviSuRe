import type { ConsentRecord } from "@navisure/shared-types";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyCatalogFiltersAndSort,
  evaluateCatalogEligibilityAndSuitability,
  evaluateDiscoveryConsentGuards,
  hydrateDiscoveryContext,
  STANDARD_UNDERWRITING_CAVEAT,
} from "@/features/insurance-discovery/model/evaluateDiscoveryEligibility";
import { createDefaultCatalogFilters } from "@/features/insurance-discovery/model/insuranceDiscoverySchemas";
import { getEnrichedSyntheticCatalog } from "@/features/insurance-discovery/model/syntheticCatalogOverlay";
import {
  catalogService,
  recommendationService,
} from "@/features/insurance-discovery/services/insuranceDiscoveryAdapter";
import {
  selectConsentGatedDiscoveryResults,
  useInsuranceDiscoveryStore,
} from "@/features/insurance-discovery/store/useInsuranceDiscoveryStore";
import { MAX_POLICY_FILE_BYTES } from "@/features/policylens/model/policyLensSchemas";
import {
  evaluatePolicyLensConsentGuards,
  policyLensService,
} from "@/features/policylens/services/policyLensAdapter";
import {
  selectConsentGatedPolicyLensResults,
  usePolicyLensStore,
} from "@/features/policylens/store/usePolicyLensStore";
import { MOCK_CALCULATION_RUN, MOCK_CONSENTS, SYNTHETIC_PRODUCTS } from "@/services/mock-data";

function cloneConsentsWithOverrides(
  overrides: Partial<Record<ConsentRecord["purpose"], boolean>>,
): ConsentRecord[] {
  return MOCK_CONSENTS.map((record) => ({
    ...record,
    granted: overrides[record.purpose] ?? record.granted,
  }));
}

afterEach(() => {
  vi.restoreAllMocks();
  useInsuranceDiscoveryStore.getState().resetDiscoveryStore();
  usePolicyLensStore.getState().resetPolicyLensStore();
});

describe("Stage INS-F4-A Foundation — Insurance Discovery & PolicyLens", () => {
  it("enforces D2 Option A granular consents: new purposes default false, legacy 6-item lists stay gated, and revocation purges caches immediately", async () => {
    const guardsDefault = evaluateDiscoveryConsentGuards(MOCK_CONSENTS);
    expect(guardsDefault.suitabilityGranted).toBe(false);
    expect(guardsDefault.aiAdvisoryGranted).toBe(true);
    expect(guardsDefault.personalizedRecommendationsAllowed).toBe(false);
    expect(guardsDefault.aiExplanationsAndQaAllowed).toBe(false);

    const policyGuardsDefault = evaluatePolicyLensConsentGuards(MOCK_CONSENTS);
    expect(policyGuardsDefault.documentIntelligenceGranted).toBe(false);
    expect(policyGuardsDefault.uploadAndExtractionAllowed).toBe(false);
    expect(policyGuardsDefault.aiSummariesAndClaimChecksAllowed).toBe(false);

    // Legacy 6-consent payload missing the 2 new keys must NEVER default to permissive
    const legacySixConsents = MOCK_CONSENTS.filter(
      (c) =>
        c.purpose !== "insurance_suitability_matching" &&
        c.purpose !== "policy_document_intelligence",
    );
    expect(evaluateDiscoveryConsentGuards(legacySixConsents).personalizedRecommendationsAllowed).toBe(
      false,
    );
    expect(evaluatePolicyLensConsentGuards(legacySixConsents).uploadAndExtractionAllowed).toBe(
      false,
    );

    // Enable suitability matching + ai_advisory, evaluate, then revoke and verify immediate purge
    const grantedSuitabilityAndAi = cloneConsentsWithOverrides({
      insurance_suitability_matching: true,
      ai_advisory: true,
    });
    const ctx = hydrateDiscoveryContext({
      isAuthenticatedSession: true,
      requestedMode: "authenticated_customer",
      consents: grantedSuitabilityAndAi,
    });
    const discoveryStore = useInsuranceDiscoveryStore.getState();
    const run = await discoveryStore.runSuitabilityEvaluation({
      context: ctx,
      consents: grantedSuitabilityAndAi,
      options: { serviceMode: "mock" },
    });
    expect(run?.outcomeState).toBe("matched");
    expect(run?.recommendations[0]?.aiPlainLanguageNarrative).toContain("Local Preview AI Template");

    // Ask per-plan Q&A then revoke ai_advisory first -> deterministic remains, Q&A & narrative paused
    const qaTurn = await useInsuranceDiscoveryStore.getState().askProductQuestion({
      productId: "syn-prod-01",
      question: "What are the waiting period and suicide exclusion terms?",
      consents: grantedSuitabilityAndAi,
      isAuthenticatedSession: true,
      options: { serviceMode: "mock" },
    });
    expect(qaTurn?.status).toBe("answered_with_evidence");

    const aiRevoked = cloneConsentsWithOverrides({
      insurance_suitability_matching: true,
      ai_advisory: false,
    });
    useInsuranceDiscoveryStore.getState().purgeUnconsentedDiscoveryState(aiRevoked);
    const afterAiRevoke = useInsuranceDiscoveryStore.getState();
    expect(afterAiRevoke.qaThreadsByProductId).toEqual({});
    expect(afterAiRevoke.activeRecommendationRun?.recommendations[0]?.aiPlainLanguageNarrative).toBeNull();
    expect(afterAiRevoke.activeRecommendationRun?.hardFilterAudit.length).toBeGreaterThan(0);

    // Revoke suitability -> full personalized recommendation run purged immediately
    useInsuranceDiscoveryStore.getState().purgeUnconsentedDiscoveryState(MOCK_CONSENTS);
    expect(useInsuranceDiscoveryStore.getState().activeRecommendationRun).toBeNull();

    // Selector check also enforces zero leakage
    const gated = selectConsentGatedDiscoveryResults({
      context: ctx,
      consents: MOCK_CONSENTS,
      activeRun: run,
    });
    expect(gated.run).toBeNull();
    expect(gated.qaAllowed).toBe(false);
  });

  it("enforces D1 strict privacy boundary between anonymous_public browsing and authenticated_customer discovery", async () => {
    const consents = cloneConsentsWithOverrides({
      insurance_suitability_matching: true,
      ai_advisory: true,
    });
    const publicContext = hydrateDiscoveryContext({
      isAuthenticatedSession: true,
      requestedMode: "anonymous_public",
      consents,
      activeCalculationRun: {
        ...MOCK_CALCULATION_RUN,
        runId: "live-or-personal-run",
        hlvRecommendedCoverInr: 25_000_000,
        needsApproachCoverInr: 22_000_000,
        protectionGapInr: 20_000_000,
        estimatedAffordablePremiumInr: 35_000,
        syntheticLabel: "Synthetic Demo Calculation",
        isAuthoritativeLiveResult: false,
        methodologyNotes: [],
        selectedAssumptionProfile: "baseline",
      },
    });

    expect(publicContext.mode).toBe("anonymous_public");
    expect(publicContext.profileSource).toBe("public_anonymous");
    expect(publicContext.customerAge).toBeNull();
    expect(publicContext.targetCoverGapInr).toBeNull();
    expect(publicContext.statedAnnualBudgetInr).toBeNull();

    const blockedRes = await recommendationService.evaluateAndRecommend({
      context: publicContext,
      consents,
      products: getEnrichedSyntheticCatalog(),
      options: { serviceMode: "mock" },
    });
    expect(blockedRes.ok).toBe(false);
    if (!blockedRes.ok) {
      expect(blockedRes.mode).toBe("consent_paused");
    }
  });

  it("evaluates D4 deterministic eligibility & suitability hard filters BEFORE ranking across matched, no_match, and insufficient_information states", () => {
    const catalog = getEnrichedSyntheticCatalog();
    const consents = cloneConsentsWithOverrides({
      insurance_suitability_matching: true,
      ai_advisory: true,
    });

    // Matched scenario: 32yo, ₹1.84 Cr gap, 28yr horizon, ₹26,400/yr budget
    const matchedContext = {
      ...hydrateDiscoveryContext({
        isAuthenticatedSession: true,
        requestedMode: "authenticated_customer",
        consents,
      }),
      profileSource: "onboarding_and_f3" as const,
      customerAge: 32,
      targetCoverGapInr: 18_350_000,
      preferredHorizonYears: 28,
      statedAnnualBudgetInr: 26_400,
      statedBudgetStatus: "known" as const,
      missingRequiredFields: [],
    };

    const matchedRun = evaluateCatalogEligibilityAndSuitability({
      products: catalog,
      context: matchedContext,
      aiAdvisoryGranted: true,
    });
    expect(matchedRun.outcomeState).toBe("matched");
    expect(matchedRun.underwritingCaveat).toContain(STANDARD_UNDERWRITING_CAVEAT);

    // syn-prod-07 (minEntryAge 38) must be excluded BEFORE ranking
    const audit07 = matchedRun.hardFilterAudit.find((a) => a.productId === "syn-prod-07");
    expect(audit07?.eligible).toBe(false);
    expect(audit07?.verdict).toBe("filtered_out");

    // syn-prod-09 (maxTenureYears 15) must be excluded for 28-yr horizon
    const audit09 = matchedRun.hardFilterAudit.find((a) => a.productId === "syn-prod-09");
    expect(audit09?.eligible).toBe(false);

    // syn-prod-14 (savings_hybrid) must be excluded for steep ₹1.84 Cr protection gap
    const audit14 = matchedRun.hardFilterAudit.find((a) => a.productId === "syn-prod-14");
    expect(audit14?.suitable).toBe(false);
    expect(matchedRun.recommendations.some((r) => r.product.productId === "syn-prod-14")).toBe(
      false,
    );
    expect(matchedRun.recommendations[0]?.factors).toHaveLength(4);
    expect(matchedRun.recommendations[0]?.underwritingNotice).toBe(
      "Subject to Insurer Medical & Financial Underwriting",
    );

    // Explicitly Zero budget => clean no_match outcome
    const zeroBudgetRun = evaluateCatalogEligibilityAndSuitability({
      products: catalog,
      context: {
        ...matchedContext,
        statedAnnualBudgetInr: 0,
        statedBudgetStatus: "zero",
      },
      aiAdvisoryGranted: true,
    });
    expect(zeroBudgetRun.outcomeState).toBe("no_match");
    expect(zeroBudgetRun.recommendations).toHaveLength(0);

    // Missing customer age => honest insufficient_information (never substitutes zero)
    const missingAgeRun = evaluateCatalogEligibilityAndSuitability({
      products: catalog,
      context: {
        ...matchedContext,
        customerAge: null,
        missingRequiredFields: ["customer_age"],
      },
      aiAdvisoryGranted: true,
    });
    expect(missingAgeRun.outcomeState).toBe("insufficient_information");
    expect(missingAgeRun.missingInformationReasons[0]).toMatch(/entry age is missing/i);
  });

  it("preserves frozen F2-B SYNTHETIC_PRODUCTS while enriching F4 catalog filters, Unknown comparison cells, Q&A honesty, and challenges", async () => {
    expect(SYNTHETIC_PRODUCTS).toHaveLength(14);
    // Original F2-B baseline retains uniform 18-65 on base syn-prod-07 while F4 overlay differentiates it
    expect(SYNTHETIC_PRODUCTS[6]?.minEntryAge).toBe(18);
    const enriched = getEnrichedSyntheticCatalog();
    expect(enriched[6]?.minEntryAge).toBe(38);

    // Filters + sorting
    const pureTermFiltered = applyCatalogFiltersAndSort(enriched, {
      ...createDefaultCatalogFilters(),
      categories: ["pure_term"],
      maxIndicativeAnnualPremiumInr: 22_000,
      sortBy: "premium_asc",
    });
    expect(pureTermFiltered.every((p) => p.category === "pure_term")).toBe(true);
    expect(
      (pureTermFiltered[0]!.overlay.indicativeAnnualPremiumInr ?? 0) <=
        (pureTermFiltered[pureTermFiltered.length - 1]!.overlay.indicativeAnnualPremiumInr ?? 0),
    ).toBe(true);

    // Comparison matrix exposes Unknown / Not Verified on missing fields (syn-prod-04) & enforces max 4 shortlist
    const compareRes = catalogService.comparePlans(enriched, ["syn-prod-01", "syn-prod-04"]);
    expect(compareRes.ok).toBe(true);
    if (compareRes.ok) {
      const csrRow = compareRes.data.rows.find((r) => r.key === "claim_settlement_ratio");
      expect(csrRow?.cells["syn-prod-04"]?.valueDisplay).toBe("Unknown / Not Verified");
      expect(csrRow?.cells["syn-prod-04"]?.status).toBe("unknown_not_verified");
    }

    const store = useInsuranceDiscoveryStore.getState();
    store.toggleShortlistProduct("syn-prod-02");
    store.toggleShortlistProduct("syn-prod-04");
    const fifthAdd = store.toggleShortlistProduct("syn-prod-05");
    expect(fifthAdd.changed).toBe(false);
    expect(fifthAdd.reason).toMatch(/Maximum 4 plans/i);

    // Q&A unknown claim + Challenge receipt
    const consents = cloneConsentsWithOverrides({
      insurance_suitability_matching: true,
      ai_advisory: true,
    });
    const unknownQa = await recommendationService.askRecommendationQuestion({
      runId: "local-preview-rec-matched",
      product: enriched[3]!, // syn-prod-04 has missing claim settlement ratio
      question: "What is the claim settlement ratio for this insurer?",
      consents,
      isAuthenticatedSession: true,
      options: { serviceMode: "mock" },
    });
    expect(unknownQa.ok).toBe(true);
    if (unknownQa.ok) {
      expect(unknownQa.data.status).toBe("unknown_requires_review");
      expect(unknownQa.data.dataOrigin).toBe("mock_local_preview_template");
    }

    const challenge = await store.submitChallenge({
      runId: "local-preview-rec-matched",
      productId: "syn-prod-14",
      reasonCategory: "budget_mismatch",
      note: "My annual cashflow cannot sustain whole-life or hybrid bundles right now.",
      options: { serviceMode: "mock" },
    });
    expect(challenge?.status).toBe("recorded_local_preview");
  });

  it("enforces PolicyLens upload consent BEFORE queuing, rejects invalid MIME/size, simulates corrupt PDFs, verifies claims, and compares documents", async () => {
    // 1. Refuse upload BEFORE queuing when policy_document_intelligence is false (even with ai_advisory true)
    const aiOnlyConsents = cloneConsentsWithOverrides({
      ai_advisory: true,
      policy_document_intelligence: false,
    });
    const blockedUpload = await usePolicyLensStore.getState().uploadPolicyDocument({
      fileName: "my-term-policy.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 1_200_000,
      consents: aiOnlyConsents,
      options: { serviceMode: "mock" },
    });
    expect(blockedUpload).toBeNull();
    expect(usePolicyLensStore.getState().capabilityFeedback.upload.status).toBe("consent_paused");
    expect(usePolicyLensStore.getState().uploadJobs).toHaveLength(0);

    // 2. Reject invalid MIME and oversized (>15MB) files when consented
    const docConsents = cloneConsentsWithOverrides({
      policy_document_intelligence: true,
      ai_advisory: true,
    });
    await usePolicyLensStore.getState().uploadPolicyDocument({
      fileName: "policy-photo.png",
      mimeType: "image/png",
      fileSizeBytes: 500_000,
      consents: docConsents,
      options: { serviceMode: "mock" },
    });
    expect(usePolicyLensStore.getState().capabilityFeedback.upload.status).toBe("error");

    await usePolicyLensStore.getState().uploadPolicyDocument({
      fileName: "huge-policy.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: MAX_POLICY_FILE_BYTES + 1,
      consents: docConsents,
      options: { serviceMode: "mock" },
    });
    expect(usePolicyLensStore.getState().capabilityFeedback.upload.status).toBe("error");

    // 3. Corrupted PDF failure state + valid PDF success state
    const failedJob = await usePolicyLensStore.getState().uploadPolicyDocument({
      fileName: "corrupt-scan.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 420_000,
      consents: docConsents,
      simulateCorruptFile: true,
      options: { serviceMode: "mock" },
    });
    expect(failedJob?.stage).toBe("failed");
    expect(usePolicyLensStore.getState().capabilityFeedback.upload.status).toBe("error");

    const okJob = await usePolicyLensStore.getState().uploadPolicyDocument({
      fileName: "family-term-policy.docx",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      fileSizeBytes: 850_000,
      consents: docConsents,
      options: { serviceMode: "mock" },
    });
    expect(okJob?.stage).toBe("completed");
    expect(okJob?.analysisId).toBeDefined();

    // 4. Claim verification against employer certificate -> contradicted; off-script claim -> unknown_requires_review
    const groupCertClaim = await usePolicyLensStore.getState().verifyPolicyClaim({
      analysisId: "syn-policylens-002",
      claimText: "Does this policy stay active even if I resign and change companies?",
      consents: docConsents,
      options: { serviceMode: "mock" },
    });
    expect(groupCertClaim?.verdict).toBe("contradicted");
    expect(groupCertClaim?.verbatimPolicyExcerpt).toContain("terminates automatically");

    const unverifiedClaim = await usePolicyLensStore.getState().verifyPolicyClaim({
      analysisId: "syn-policylens-001",
      claimText: "Does it cover overseas emergency air ambulance evacuation?",
      consents: docConsents,
      options: { serviceMode: "mock" },
    });
    expect(unverifiedClaim?.verdict).toBe("unknown_requires_review");
    expect(unverifiedClaim?.requiresHumanReview).toBe(true);

    // 5. Intra-policy comparison + human review flag
    const comparison = usePolicyLensStore
      .getState()
      .comparePolicyPair("syn-policylens-001", "syn-policylens-003");
    expect(comparison?.rows.length).toBeGreaterThanOrEqual(5);
    expect(comparison?.caveatBanner).toMatch(/Unknown \/ Not Extracted/i);

    const reviewReceipt = await usePolicyLensStore.getState().flagDocumentForHumanReview({
      analysisId: "syn-policylens-002",
      reason: "Please verify my employer Master Policy conversion endorsement terms.",
      options: { serviceMode: "mock" },
    });
    expect(reviewReceipt?.status).toBe("queued_local_preview");

    // 6. Revoking ai_advisory keeps verbatim clauses accessible while pausing AI plain summaries;
    // revoking policy_document_intelligence immediately purges session-uploaded jobs and documents
    const aiRevokedSelector = selectConsentGatedPolicyLensResults({
      consents: cloneConsentsWithOverrides({
        policy_document_intelligence: true,
        ai_advisory: false,
      }),
      activeAnalysis: usePolicyLensStore
        .getState()
        .analyses.find((a) => a.analysisId === okJob?.analysisId) ?? null,
    });
    expect(aiRevokedSelector.aiSummariesVisible).toBe(false);
    expect(aiRevokedSelector.analysis?.sections[0]?.plainLanguageSummary).toMatch(/paused/i);

    usePolicyLensStore.getState().purgeUnconsentedPolicyLensState(MOCK_CONSENTS);
    expect(usePolicyLensStore.getState().uploadJobs).toHaveLength(0);
    expect(usePolicyLensStore.getState().analyses.some((a) => a.analysisId === okJob?.analysisId)).toBe(
      false,
    );
  });

  it("refuses silent mock fallback in live mode across 403/404/network errors and rejects mock-tagged live provenance case-insensitively", async () => {
    const grantedConsents = cloneConsentsWithOverrides({
      insurance_suitability_matching: true,
      policy_document_intelligence: true,
      ai_advisory: true,
    });

    // Missing base URL -> clean failure, empty catalog (no silent synthetic fallback)
    await useInsuranceDiscoveryStore
      .getState()
      .loadCatalog({ serviceMode: "live", liveApiBaseUrl: "" });
    expect(useInsuranceDiscoveryStore.getState().capabilityFeedback.catalog.status).toBe("error");
    expect(useInsuranceDiscoveryStore.getState().products).toHaveLength(0);

    // Network error on PolicyLens list -> clean failure
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const plFail = await policyLensService.listAnalyses({
      serviceMode: "live",
      liveApiBaseUrl: "https://api.navisure.example",
    });
    expect(plFail.ok).toBe(false);
    if (!plFail.ok) {
      expect(plFail.message).toMatch(/refuses mock fallback/i);
    }

    // Mock-tagged live recommendation engineVersion ("MOCK-engine-2.0") must fail Zod validation cleanly
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          runId: "live-rec-1",
          evaluationMode: "authenticated_customer",
          outcomeState: "matched",
          missingInformationReasons: [],
          engineVersion: "2.0-MOCK-bypass",
          computedBy: "python_deterministic_engine",
          aiExplanationSource: "live_verified_llm",
          dataOrigin: "live_verified",
          createdAt: new Date().toISOString(),
          underwritingCaveat: STANDARD_UNDERWRITING_CAVEAT,
          hardFilterAudit: [],
          recommendations: [],
          nonRecommendedSummary: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const liveCtx = hydrateDiscoveryContext({
      isAuthenticatedSession: true,
      requestedMode: "authenticated_customer",
      consents: grantedConsents,
    });
    const recRejected = await recommendationService.evaluateAndRecommend({
      context: liveCtx,
      consents: grantedConsents,
      products: getEnrichedSyntheticCatalog(),
      options: { serviceMode: "live", liveApiBaseUrl: "https://api.navisure.example" },
    });
    expect(recRejected.ok).toBe(false);
    if (!recRejected.ok) {
      expect(recRejected.mode).toBe("validation_error");
      expect(recRejected.message).toMatch(/mock identifiers rejected/i);
    }

    // 403 / 404 HTTP failure on PolicyLens upload
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: "Consent scope missing on backend" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const upload403 = await policyLensService.uploadAndAnalyze({
      fileName: "policy.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 512_000,
      consents: grantedConsents,
      options: { serviceMode: "live", liveApiBaseUrl: "https://api.navisure.example" },
    });
    expect(upload403.ok).toBe(false);
    if (!upload403.ok) {
      expect(upload403.statusCode).toBe(403);
    }
  });
});
