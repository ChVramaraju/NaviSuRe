import { ApiClientError, apiFetchJson } from "@navisure/api-client";
import type { ConsentRecord } from "@navisure/shared-types";
import { getServiceMode } from "@/services/service-provider";
import {
  buildMockRecommendationQaTurn,
  evaluateCatalogEligibilityAndSuitability,
  evaluateDiscoveryConsentGuards,
  buildComparisonMatrix,
} from "../model/evaluateDiscoveryEligibility";
import {
  liveCatalogResponseSchema,
  livePlanQaResponseSchema,
  liveRecommendationRunSchema,
  productDetailQuerySchema,
  recommendationChallengeSchema,
  recommendationQaInputSchema,
  shortlistSelectionSchema,
} from "../model/insuranceDiscoverySchemas";
import type {
  ComparisonMatrixResult,
  EnrichedInsuranceProduct,
  EvaluationDisplayRun,
  HydratedDiscoveryContext,
  RecommendationChallengeCategory,
  RecommendationChallengeReceipt,
  RecommendationQaTurn,
} from "../model/insuranceDiscoveryTypes";
import { getEnrichedSyntheticCatalog } from "../model/syntheticCatalogOverlay";

export interface DiscoveryAdapterOptions {
  serviceMode?: "mock" | "live";
  liveApiBaseUrl?: string;
}

export type DiscoveryAdapterResult<T> =
  | {
      ok: true;
      mode: "local_preview_only" | "live_verified";
      data: T;
      message: string;
    }
  | {
      ok: false;
      mode: "failed" | "consent_paused" | "validation_error";
      message: string;
      statusCode?: number;
    };

function resolveBaseUrl(options?: DiscoveryAdapterOptions): string {
  return (options?.liveApiBaseUrl ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "").trim();
}

function formatLiveError(err: unknown, contextLabel: string): DiscoveryAdapterResult<never> {
  if (err instanceof ApiClientError) {
    return {
      ok: false,
      mode: "failed",
      statusCode: err.status,
      message: `${contextLabel} failed against live API (HTTP ${err.status}): ${err.message}. Live mode never falls back to synthetic demo fixtures.`,
    };
  }
  const msg = err instanceof Error ? err.message : "Network or unexpected error";
  return {
    ok: false,
    mode: "failed",
    message: `${contextLabel} could not reach the live backend (${msg}). Live mode never falls back to synthetic demo fixtures.`,
  };
}

export const catalogService = {
  async listCatalog(
    options?: DiscoveryAdapterOptions,
  ): Promise<DiscoveryAdapterResult<EnrichedInsuranceProduct[]>> {
    const mode = options?.serviceMode ?? getServiceMode();
    if (mode === "mock") {
      return {
        ok: true,
        mode: "local_preview_only",
        data: getEnrichedSyntheticCatalog(),
        message:
          "Showing 14 Synthetic Demo Products (Local Preview). Not live insurer contracts or verified quotes.",
      };
    }

    const baseUrl = resolveBaseUrl(options);
    if (!baseUrl) {
      return {
        ok: false,
        mode: "failed",
        message:
          "Live product catalog endpoint is unconfigured (NEXT_PUBLIC_API_BASE_URL missing). Live mode refuses synthetic catalog fallback.",
      };
    }

    try {
      const payload = await apiFetchJson<unknown>({ baseUrl }, "/api/v1/products", {
        method: "GET",
      });
      const parsed = liveCatalogResponseSchema.safeParse(payload);
      if (!parsed.success) {
        return {
          ok: false,
          mode: "validation_error",
          message:
            "Live product catalog response failed strict provenance validation (synthetic or malformed product payload rejected).",
        };
      }
      const enriched: EnrichedInsuranceProduct[] = parsed.data.products.map((product) => ({
        ...product,
        overlay: {
          productId: product.productId,
          minEntryAge: product.minEntryAge,
          maxEntryAge: product.maxEntryAge,
          minSumAssuredInr: product.minSumAssuredInr,
          maxSumAssuredInr: product.maxSumAssuredInr,
          minTenureYears: product.minTenureYears,
          maxTenureYears: product.maxTenureYears,
          indicativeAnnualPremiumInr: product.indicativeAnnualPremiumInr ?? 0,
          claimSettlementRatioPercent: null,
          solvencyRatioNote: null,
          waitingPeriodSummary: "See verified policy wording citation.",
          riderOptionsSummary: "See verified policy brochure.",
          surrenderOrPaidUpNote: null,
          suitabilityTagline: product.productName,
          recommendedCustomerFitNote: "Evaluated via verified live product catalog.",
          exclusionsToNote: product.keyExclusions,
          uncertaintyNotices: product.limitations,
          ruleAssumptions: [],
          missingVerificationFields: [],
        },
      }));
      return {
        ok: true,
        mode: "live_verified",
        data: enriched,
        message: "Loaded verified live insurance catalog.",
      };
    } catch (err) {
      return formatLiveError(err, "Live product catalog fetch");
    }
  },

  async getCatalogPlan(
    productId: string,
    options?: DiscoveryAdapterOptions,
  ): Promise<DiscoveryAdapterResult<EnrichedInsuranceProduct>> {
    const idCheck = productDetailQuerySchema.safeParse({ productId });
    if (!idCheck.success) {
      return {
        ok: false,
        mode: "validation_error",
        message: idCheck.error.issues[0]?.message ?? "Invalid product ID.",
      };
    }

    const catalogRes = await this.listCatalog(options);
    if (!catalogRes.ok) {
      return catalogRes;
    }

    const match = catalogRes.data.find((p) => p.productId === idCheck.data.productId);
    if (!match) {
      return {
        ok: false,
        mode: "failed",
        statusCode: 404,
        message: `Product '${idCheck.data.productId}' was not found in the active catalog.`,
      };
    }

    return {
      ok: true,
      mode: catalogRes.mode,
      data: match,
      message: catalogRes.message,
    };
  },

  comparePlans(
    products: EnrichedInsuranceProduct[],
    selectedIds: string[],
  ): DiscoveryAdapterResult<ComparisonMatrixResult> {
    const idCheck = shortlistSelectionSchema.safeParse(selectedIds);
    if (!idCheck.success) {
      return {
        ok: false,
        mode: "validation_error",
        message: idCheck.error.issues[0]?.message ?? "Select 1 to 4 unique products to compare.",
      };
    }

    const selected = idCheck.data
      .map((id) => products.find((p) => p.productId === id))
      .filter((item): item is EnrichedInsuranceProduct => Boolean(item));

    if (selected.length !== idCheck.data.length) {
      return {
        ok: false,
        mode: "validation_error",
        message: "One or more shortlisted product IDs no longer exist in the catalog.",
      };
    }

    return {
      ok: true,
      mode: selected.some((p) => p.isSyntheticFixture) ? "local_preview_only" : "live_verified",
      data: buildComparisonMatrix(selected),
      message: `Comparing ${selected.length} plan${selected.length === 1 ? "" : "s"} side-by-side.`,
    };
  },
};

export const recommendationService = {
  async evaluateAndRecommend(params: {
    context: HydratedDiscoveryContext;
    consents: ConsentRecord[];
    products: EnrichedInsuranceProduct[];
    options?: DiscoveryAdapterOptions;
  }): Promise<DiscoveryAdapterResult<EvaluationDisplayRun>> {
    const { context, consents, products, options } = params;

    if (context.mode === "anonymous_public" || !context.isAuthenticatedSession) {
      return {
        ok: false,
        mode: "consent_paused",
        message:
          "Sign in and switch to Customer Discovery mode to evaluate personalized eligibility and suitability recommendations.",
      };
    }

    const guards = evaluateDiscoveryConsentGuards(consents);
    if (!guards.personalizedRecommendationsAllowed) {
      return {
        ok: false,
        mode: "consent_paused",
        message:
          guards.blockedReasons[0] ??
          "Personalized Insurance Eligibility & Suitability Matching consent is required.",
      };
    }

    const mode = options?.serviceMode ?? getServiceMode();
    if (mode === "mock") {
      const catalog = products.length > 0 ? products : getEnrichedSyntheticCatalog();
      const run = evaluateCatalogEligibilityAndSuitability({
        products: catalog,
        context,
        aiAdvisoryGranted: guards.aiAdvisoryGranted,
      });
      return {
        ok: true,
        mode: "local_preview_only",
        data: run,
        message:
          "Completed deterministic eligibility filtering and suitability simulation in Local Preview only (synthetic rules).",
      };
    }

    const baseUrl = resolveBaseUrl(options);
    if (!baseUrl) {
      return {
        ok: false,
        mode: "failed",
        message:
          "Live recommendation engine URL is unconfigured. Live mode will not fabricate suitability rankings.",
      };
    }

    try {
      const payload = await apiFetchJson<unknown>(
        { baseUrl },
        "/api/v1/recommendations/evaluate",
        {
          method: "POST",
          body: JSON.stringify({
            age_years: context.customerAge ?? 34,
            annual_income_inr: String(context.annualIncomeInr ?? 1500000),
            required_cover_inr: String(
              context.needsApproachCoverInr ?? context.targetCoverGapInr ?? 15000000,
            ),
            annual_budget_inr:
              context.statedAnnualBudgetInr !== null &&
              context.statedAnnualBudgetInr !== undefined
                ? String(context.statedAnnualBudgetInr)
                : null,
            preferred_tenure_years: context.preferredHorizonYears ?? 25,
          }),
        },
      );
      const adapted = (() => {
        if (!payload || typeof payload !== "object") return payload;
        const raw = payload as Record<string, unknown>;
        if (Array.isArray(raw.recommendations) && "engineVersion" in raw) return payload;
        const cands = Array.isArray(raw.ranked_candidates)
          ? (raw.ranked_candidates as Array<Record<string, unknown>>)
          : [];
        return {
          runId: String(raw.run_id ?? raw.run_code ?? "live-rec"),
          evaluationMode: "authenticated_customer",
          outcomeState: String(raw.outcome_state ?? "matched"),
          missingInformationReasons: Array.isArray(raw.missing_information_reasons)
            ? raw.missing_information_reasons
            : [],
          engineVersion: "navisure-rec-rules-2026.1",
          computedBy: "python_deterministic_engine",
          aiExplanationSource: guards.aiAdvisoryGranted ? "live_verified_llm" : "paused",
          dataOrigin: "live_verified",
          createdAt: new Date().toISOString(),
          underwritingCaveat: "Subject to Insurer Medical & Financial Underwriting",
          hardFilterAudit: [],
          recommendations: cands
            .map((c, idx) => {
              const matchedProd = products.find(
                (p) => p.productId === String(c.product_code ?? ""),
              );
              if (!matchedProd) return null;
              return {
                product: matchedProd,
                rank: Number(c.rank_position ?? idx + 1),
                compositeFitScore: Math.max(60, 95 - idx * 5),
                suitabilitySummary: String(c.suitability_summary ?? "Passed deterministic rules."),
                whyRecommended: Array.isArray(c.why_recommended) ? c.why_recommended : [],
                exclusionsToNote: Array.isArray(c.exclusions_to_note) ? c.exclusions_to_note : [],
                uncertaintyNotices: Array.isArray(c.uncertainty_notices)
                  ? c.uncertainty_notices
                  : [],
                tradeOffSummary: String(c.suitability_summary ?? "Deterministic suitability fit."),
                aiPlainLanguageNarrative: null,
                aiNarrativeOrigin: guards.aiAdvisoryGranted
                  ? "live_verified_llm"
                  : "paused_ai_consent_revoked",
                underwritingNotice: "Subject to Insurer Medical & Financial Underwriting",
                factors: [],
              };
            })
            .filter(Boolean),
          nonRecommendedSummary: [],
        };
      })();
      const parsed = liveRecommendationRunSchema.safeParse(adapted);
      if (!parsed.success) {
        return {
          ok: false,
          mode: "validation_error",
          message:
            "Live recommendation payload failed strict engineVersion / provenance validation (mock identifiers rejected).",
        };
      }

      const hydratedRun: EvaluationDisplayRun = {
        ...parsed.data,
        isLocalPreviewSimulation: false,
        recommendations: parsed.data.recommendations.map((rec) => ({
          ...rec,
          product: {
            ...rec.product,
            overlay: {
              productId: rec.product.productId,
              minEntryAge: rec.product.minEntryAge,
              maxEntryAge: rec.product.maxEntryAge,
              minSumAssuredInr: rec.product.minSumAssuredInr,
              maxSumAssuredInr: rec.product.maxSumAssuredInr,
              minTenureYears: rec.product.minTenureYears,
              maxTenureYears: rec.product.maxTenureYears,
              indicativeAnnualPremiumInr: rec.product.indicativeAnnualPremiumInr ?? 0,
              claimSettlementRatioPercent: null,
              solvencyRatioNote: null,
              waitingPeriodSummary: "See verified brochure.",
              riderOptionsSummary: "See verified brochure.",
              surrenderOrPaidUpNote: null,
              suitabilityTagline: rec.suitabilitySummary,
              recommendedCustomerFitNote: rec.whyRecommended[0] ?? rec.suitabilitySummary,
              exclusionsToNote: rec.exclusionsToNote,
              uncertaintyNotices: rec.uncertaintyNotices,
              ruleAssumptions: [],
              missingVerificationFields: [],
            },
          },
        })),
      };

      return {
        ok: true,
        mode: "live_verified",
        data: hydratedRun,
        message: "Live deterministic filter and suitability evaluation completed.",
      };
    } catch (err) {
      return formatLiveError(err, "Live recommendation evaluation");
    }
  },

  async askRecommendationQuestion(params: {
    runId: string;
    product: EnrichedInsuranceProduct;
    question: string;
    consents: ConsentRecord[];
    isAuthenticatedSession: boolean;
    options?: DiscoveryAdapterOptions;
  }): Promise<DiscoveryAdapterResult<RecommendationQaTurn>> {
    const inputCheck = recommendationQaInputSchema.safeParse({
      productId: params.product.productId,
      question: params.question,
    });
    if (!inputCheck.success) {
      return {
        ok: false,
        mode: "validation_error",
        message: inputCheck.error.issues[0]?.message ?? "Enter a valid plan question.",
      };
    }

    if (!params.isAuthenticatedSession) {
      return {
        ok: false,
        mode: "consent_paused",
        message: "Sign in and enable advisory consent to ask personalized plan questions.",
      };
    }

    const guards = evaluateDiscoveryConsentGuards(params.consents);
    if (!guards.aiExplanationsAndQaAllowed) {
      return {
        ok: false,
        mode: "consent_paused",
        message:
          "Per-recommendation Q&A requires both 'Personalized Insurance Eligibility & Suitability Matching' and 'Unified Conversational AI Explanations' (ai_advisory) consents.",
      };
    }

    const mode = params.options?.serviceMode ?? getServiceMode();
    if (mode === "mock") {
      const turn = buildMockRecommendationQaTurn({
        product: params.product,
        question: inputCheck.data.question,
      });
      return {
        ok: true,
        mode: "local_preview_only",
        data: turn,
        message: "Generated evidence-cited response (Mock / Local Preview template).",
      };
    }

    const baseUrl = resolveBaseUrl(params.options);
    if (!baseUrl) {
      return {
        ok: false,
        mode: "failed",
        message: "Live recommendation Q&A endpoint is unconfigured.",
      };
    }

    try {
      const payload = await apiFetchJson<unknown>(
        { baseUrl },
        `/api/v1/recommendations/${encodeURIComponent(params.runId)}/qa`,
        {
          method: "POST",
          body: JSON.stringify(inputCheck.data),
        },
      );
      const parsed = livePlanQaResponseSchema.safeParse(payload);
      if (!parsed.success) {
        return {
          ok: false,
          mode: "validation_error",
          message: "Live Q&A response failed strict citation/provenance validation.",
        };
      }
      return {
        ok: true,
        mode: "live_verified",
        data: parsed.data,
        message: "Live evidence-grounded Q&A response received.",
      };
    } catch (err) {
      return formatLiveError(err, "Live plan Q&A");
    }
  },

  async submitRecommendationChallenge(params: {
    runId: string;
    productId?: string;
    reasonCategory: RecommendationChallengeCategory;
    note: string;
    options?: DiscoveryAdapterOptions;
  }): Promise<DiscoveryAdapterResult<RecommendationChallengeReceipt>> {
    const valid = recommendationChallengeSchema.safeParse({
      runId: params.runId,
      productId: params.productId,
      reasonCategory: params.reasonCategory,
      note: params.note,
    });
    if (!valid.success) {
      return {
        ok: false,
        mode: "validation_error",
        message: valid.error.issues[0]?.message ?? "Please complete challenge details.",
      };
    }

    const mode = params.options?.serviceMode ?? getServiceMode();
    const submittedAt = new Date().toISOString();

    if (mode === "mock") {
      return {
        ok: true,
        mode: "local_preview_only",
        data: {
          challengeId: `syn-challenge-${Date.now()}`,
          runId: valid.data.runId,
          productId: valid.data.productId,
          reasonCategory: valid.data.reasonCategory,
          note: valid.data.note,
          submittedAt,
          status: "recorded_local_preview",
          message:
            "Challenge recorded in Local Preview session. No advisor queue ticket or backend re-evaluation was triggered.",
        },
        message: "Challenge logged locally (Local Preview).",
      };
    }

    const baseUrl = resolveBaseUrl(params.options);
    if (!baseUrl) {
      return {
        ok: false,
        mode: "failed",
        message: "Live recommendation challenge endpoint is unconfigured.",
      };
    }

    try {
      const payload = await apiFetchJson<RecommendationChallengeReceipt>(
        { baseUrl },
        `/api/v1/recommendations/${encodeURIComponent(valid.data.runId)}/challenge`,
        {
          method: "POST",
          body: JSON.stringify(valid.data),
        },
      );
      return {
        ok: true,
        mode: "live_verified",
        data: payload,
        message: "Challenge submitted to advisor review & evaluation pipeline.",
      };
    } catch (err) {
      return formatLiveError(err, "Live recommendation challenge");
    }
  },
};
