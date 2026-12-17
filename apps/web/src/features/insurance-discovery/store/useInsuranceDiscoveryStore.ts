"use client";

import { create } from "zustand";
import type { ConsentRecord } from "@navisure/shared-types";
import { getServiceMode } from "@/services/service-provider";
import { evaluateDiscoveryConsentGuards } from "../model/evaluateDiscoveryEligibility";
import { createDefaultCatalogFilters } from "../model/insuranceDiscoverySchemas";
import type {
  CapabilityFeedbackState,
  CatalogFilterState,
  DiscoveryAccessMode,
  DiscoveryCapabilityKey,
  EnrichedInsuranceProduct,
  EvaluationDisplayRun,
  HydratedDiscoveryContext,
  RecommendationChallengeCategory,
  RecommendationChallengeReceipt,
  RecommendationQaTurn,
} from "../model/insuranceDiscoveryTypes";
import { getEnrichedSyntheticCatalog } from "../model/syntheticCatalogOverlay";
import {
  catalogService,
  recommendationService,
  type DiscoveryAdapterOptions,
  type LiveInsurerDirectoryItem,
} from "../services/insuranceDiscoveryAdapter";

const IDLE_FEEDBACK: CapabilityFeedbackState = {
  status: "idle",
  mode: "idle",
  message: null,
};

function createInitialFeedbackMap(): Record<DiscoveryCapabilityKey, CapabilityFeedbackState> {
  return {
    catalog: { ...IDLE_FEEDBACK },
    comparison: { ...IDLE_FEEDBACK },
    recommendations: { ...IDLE_FEEDBACK },
    qa: { ...IDLE_FEEDBACK },
    challenge: { ...IDLE_FEEDBACK },
  };
}

interface InsuranceDiscoveryState {
  requestedMode: DiscoveryAccessMode;
  products: EnrichedInsuranceProduct[];
  insurers: LiveInsurerDirectoryItem[];
  filters: CatalogFilterState;
  shortlistedProductIds: string[];
  selectedProductId: string | null;
  activeRecommendationRun: EvaluationDisplayRun | null;
  qaThreadsByProductId: Record<string, RecommendationQaTurn[]>;
  challengeReceipts: RecommendationChallengeReceipt[];
  capabilityFeedback: Record<DiscoveryCapabilityKey, CapabilityFeedbackState>;

  setRequestedMode: (mode: DiscoveryAccessMode) => void;
  setFilters: (patch: Partial<CatalogFilterState>) => void;
  resetFilters: () => void;
  setSelectedProductId: (productId: string | null) => void;
  toggleShortlistProduct: (productId: string) => { changed: boolean; reason?: string };
  clearShortlist: () => void;

  loadCatalog: (options?: DiscoveryAdapterOptions) => Promise<void>;
  runSuitabilityEvaluation: (params: {
    context: HydratedDiscoveryContext;
    consents: ConsentRecord[];
    options?: DiscoveryAdapterOptions;
  }) => Promise<EvaluationDisplayRun | null>;
  askProductQuestion: (params: {
    productId: string;
    question: string;
    consents: ConsentRecord[];
    isAuthenticatedSession: boolean;
    options?: DiscoveryAdapterOptions;
  }) => Promise<RecommendationQaTurn | null>;
  submitChallenge: (params: {
    runId: string;
    productId?: string;
    reasonCategory: RecommendationChallengeCategory;
    note: string;
    options?: DiscoveryAdapterOptions;
  }) => Promise<RecommendationChallengeReceipt | null>;

  /**
   * D2 Option A immediate consent-revocation purge:
   * Immediately purges personalized recommendation runs, fit scores, Q&A threads, and challenge caches
   * when suitability matching is revoked, or clears AI Q&A / narratives when ai_advisory is revoked.
   */
  purgeUnconsentedDiscoveryState: (consents: ConsentRecord[]) => void;
  resetDiscoveryStore: () => void;
}

export const useInsuranceDiscoveryStore = create<InsuranceDiscoveryState>((set, get) => ({
  requestedMode: "anonymous_public",
  products: getServiceMode() === "live" ? [] : getEnrichedSyntheticCatalog(),
  insurers: [],
  filters: createDefaultCatalogFilters(),
  shortlistedProductIds: getServiceMode() === "live" ? [] : ["syn-prod-01", "syn-prod-03"],
  selectedProductId: null,
  activeRecommendationRun: null,
  qaThreadsByProductId: {},
  challengeReceipts: [],
  capabilityFeedback: createInitialFeedbackMap(),

  setRequestedMode: (requestedMode) => {
    set((state) => ({
      requestedMode,
      activeRecommendationRun:
        requestedMode === "anonymous_public" ? null : state.activeRecommendationRun,
      qaThreadsByProductId:
        requestedMode === "anonymous_public" ? {} : state.qaThreadsByProductId,
    }));
  },

  setFilters: (patch) =>
    set((state) => ({
      filters: { ...state.filters, ...patch },
    })),

  resetFilters: () => set({ filters: createDefaultCatalogFilters() }),

  setSelectedProductId: (selectedProductId) => set({ selectedProductId }),

  toggleShortlistProduct: (productId) => {
    const current = get().shortlistedProductIds;
    if (current.includes(productId)) {
      set({
        shortlistedProductIds: current.filter((id) => id !== productId),
        capabilityFeedback: {
          ...get().capabilityFeedback,
          comparison: { ...IDLE_FEEDBACK },
        },
      });
      return { changed: true };
    }
    if (current.length >= 4) {
      const msg = "Maximum 4 plans can be compared side-by-side. Remove one to add another.";
      set({
        capabilityFeedback: {
          ...get().capabilityFeedback,
          comparison: { status: "error", mode: "failed", message: msg },
        },
      });
      return { changed: false, reason: msg };
    }
    set({
      shortlistedProductIds: [...current, productId],
      capabilityFeedback: {
        ...get().capabilityFeedback,
        comparison: { status: "success", mode: "local_preview_only", message: null },
      },
    });
    return { changed: true };
  },

  clearShortlist: () => set({ shortlistedProductIds: [] }),

  loadCatalog: async (options) => {
    set((state) => ({
      capabilityFeedback: {
        ...state.capabilityFeedback,
        catalog: { status: "loading", mode: "idle", message: null },
      },
    }));

    const [res, insRes] = await Promise.all([
      catalogService.listCatalog(options),
      catalogService.listInsurers(options),
    ]);
    if (res.ok) {
      const validIds = new Set(res.data.map((p) => p.productId));
      set((state) => ({
        products: res.data,
        insurers: insRes.ok ? insRes.data : state.insurers,
        shortlistedProductIds:
          options?.serviceMode === "live"
            ? state.shortlistedProductIds.filter((id) => validIds.has(id))
            : state.shortlistedProductIds,
        capabilityFeedback: {
          ...state.capabilityFeedback,
          catalog: { status: "success", mode: res.mode, message: res.message },
        },
      }));
      return;
    }

    set((state) => ({
      products: options?.serviceMode === "live" ? [] : state.products,
      insurers: insRes.ok ? insRes.data : state.insurers,
      shortlistedProductIds: options?.serviceMode === "live" ? [] : state.shortlistedProductIds,
      capabilityFeedback: {
        ...state.capabilityFeedback,
        catalog: { status: "error", mode: "failed", message: res.message },
      },
    }));
  },

  runSuitabilityEvaluation: async ({ context, consents, options }) => {
    set((state) => ({
      capabilityFeedback: {
        ...state.capabilityFeedback,
        recommendations: { status: "loading", mode: "idle", message: null },
      },
    }));

    const res = await recommendationService.evaluateAndRecommend({
      context,
      consents,
      products: get().products,
      options,
    });

    if (res.ok) {
      set((state) => ({
        activeRecommendationRun: res.data,
        capabilityFeedback: {
          ...state.capabilityFeedback,
          recommendations: { status: "success", mode: res.mode, message: res.message },
        },
      }));
      return res.data;
    }

    set((state) => ({
      activeRecommendationRun: res.mode === "consent_paused" ? null : state.activeRecommendationRun,
      capabilityFeedback: {
        ...state.capabilityFeedback,
        recommendations: {
          status: res.mode === "consent_paused" ? "consent_paused" : "error",
          mode: res.mode === "consent_paused" ? "consent_paused" : "failed",
          message: res.message,
        },
      },
    }));
    return null;
  },

  askProductQuestion: async ({ productId, question, consents, isAuthenticatedSession, options }) => {
    const product = get().products.find((p) => p.productId === productId);
    if (!product) {
      set((state) => ({
        capabilityFeedback: {
          ...state.capabilityFeedback,
          qa: {
            status: "error",
            mode: "failed",
            message: `Product '${productId}' is not available in the loaded catalog.`,
          },
        },
      }));
      return null;
    }

    const activeRunId = get().activeRecommendationRun?.runId ?? "local-preview-qa";
    const res = await recommendationService.askRecommendationQuestion({
      runId: activeRunId,
      product,
      question,
      consents,
      isAuthenticatedSession,
      options,
    });

    if (res.ok) {
      set((state) => {
        const prev = state.qaThreadsByProductId[productId] ?? [];
        return {
          qaThreadsByProductId: {
            ...state.qaThreadsByProductId,
            [productId]: [...prev, res.data],
          },
          capabilityFeedback: {
            ...state.capabilityFeedback,
            qa: { status: "success", mode: res.mode, message: res.message },
          },
        };
      });
      return res.data;
    }

    set((state) => ({
      capabilityFeedback: {
        ...state.capabilityFeedback,
        qa: {
          status: res.mode === "consent_paused" ? "consent_paused" : "error",
          mode: res.mode === "consent_paused" ? "consent_paused" : "failed",
          message: res.message,
        },
      },
    }));
    return null;
  },

  submitChallenge: async (params) => {
    const res = await recommendationService.submitRecommendationChallenge(params);
    if (res.ok) {
      set((state) => ({
        challengeReceipts: [res.data, ...state.challengeReceipts],
        capabilityFeedback: {
          ...state.capabilityFeedback,
          challenge: { status: "success", mode: res.mode, message: res.message },
        },
      }));
      return res.data;
    }

    set((state) => ({
      capabilityFeedback: {
        ...state.capabilityFeedback,
        challenge: { status: "error", mode: "failed", message: res.message },
      },
    }));
    return null;
  },

  purgeUnconsentedDiscoveryState: (consents) => {
    const guards = evaluateDiscoveryConsentGuards(consents);

    if (!guards.personalizedRecommendationsAllowed) {
      set((state) => ({
        activeRecommendationRun: null,
        qaThreadsByProductId: {},
        capabilityFeedback: {
          ...state.capabilityFeedback,
          recommendations: {
            status: "consent_paused",
            mode: "consent_paused",
            message:
              "Personalized recommendations and cached fit outputs cleared because suitability consent is not granted.",
          },
          qa: {
            status: "consent_paused",
            mode: "consent_paused",
            message: "AI recommendation Q&A paused.",
          },
        },
      }));
      return;
    }

    if (!guards.aiExplanationsAndQaAllowed) {
      set((state) => ({
        qaThreadsByProductId: {},
        activeRecommendationRun: state.activeRecommendationRun
          ? {
              ...state.activeRecommendationRun,
              aiExplanationSource: "paused",
              recommendations: state.activeRecommendationRun.recommendations.map((rec) => ({
                ...rec,
                aiPlainLanguageNarrative: null,
                aiNarrativeOrigin: "paused_ai_consent_revoked",
              })),
            }
          : null,
        capabilityFeedback: {
          ...state.capabilityFeedback,
          qa: {
            status: "consent_paused",
            mode: "consent_paused",
            message:
              "AI explanations and per-recommendation Q&A purged because ai_advisory consent was revoked; deterministic hard filters remain visible.",
          },
        },
      }));
    }
  },

  resetDiscoveryStore: () =>
    set({
      requestedMode: "anonymous_public",
      products: getServiceMode() === "live" ? [] : getEnrichedSyntheticCatalog(),
      filters: createDefaultCatalogFilters(),
      shortlistedProductIds:
        getServiceMode() === "live" ? [] : ["syn-prod-01", "syn-prod-03"],
      selectedProductId: null,
      activeRecommendationRun: null,
      qaThreadsByProductId: {},
      challengeReceipts: [],
      capabilityFeedback: createInitialFeedbackMap(),
    }),
}));

/**
 * Pure selector helper enforcing D1 + D2 gating over recommendation display outputs.
 */
export function selectConsentGatedDiscoveryResults(params: {
  context: HydratedDiscoveryContext;
  consents: ConsentRecord[];
  activeRun: EvaluationDisplayRun | null;
}) {
  const guards = evaluateDiscoveryConsentGuards(params.consents);

  if (params.context.mode === "anonymous_public" || !guards.personalizedRecommendationsAllowed) {
    return {
      run: null,
      aiNarrativesVisible: false,
      qaAllowed: false,
      consentGuards: guards,
    };
  }

  if (!params.activeRun) {
    return {
      run: null,
      aiNarrativesVisible: guards.aiExplanationsAndQaAllowed,
      qaAllowed: guards.aiExplanationsAndQaAllowed,
      consentGuards: guards,
    };
  }

  return {
    run: guards.aiAdvisoryGranted
      ? params.activeRun
      : {
          ...params.activeRun,
          aiExplanationSource: "paused" as const,
          recommendations: params.activeRun.recommendations.map((rec) => ({
            ...rec,
            aiPlainLanguageNarrative: null,
            aiNarrativeOrigin: "paused_ai_consent_revoked" as const,
          })),
        },
    aiNarrativesVisible: guards.aiAdvisoryGranted,
    qaAllowed: guards.aiExplanationsAndQaAllowed,
    consentGuards: guards,
  };
}
