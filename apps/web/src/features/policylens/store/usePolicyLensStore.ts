"use client";

import { create } from "zustand";
import type {
  ConsentRecord,
  PolicyClaimVerification,
  PolicyLensDocumentAnalysis,
} from "@navisure/shared-types";
import { getServiceMode } from "@/services/service-provider";
import type {
  PolicyComparisonMatrix,
  PolicyHumanReviewReceipt,
  PolicyLensCapabilityFeedback,
  PolicyLensCapabilityKey,
  PolicyUploadJob,
} from "../model/policyLensTypes";
import { SYNTHETIC_POLICYLENS_ANALYSES } from "../model/syntheticPolicyFixtures";
import {
  evaluatePolicyLensConsentGuards,
  policyLensService,
  type PolicyLensAdapterOptions,
} from "../services/policyLensAdapter";

const IDLE_FEEDBACK: PolicyLensCapabilityFeedback = {
  status: "idle",
  mode: "idle",
  message: null,
};

function createInitialFeedbackMap(): Record<PolicyLensCapabilityKey, PolicyLensCapabilityFeedback> {
  return {
    catalog: { ...IDLE_FEEDBACK },
    upload: { ...IDLE_FEEDBACK },
    analysis: { ...IDLE_FEEDBACK },
    claimVerify: { ...IDLE_FEEDBACK },
    compare: { ...IDLE_FEEDBACK },
    humanReview: { ...IDLE_FEEDBACK },
  };
}

const SYNTHETIC_BASELINE_IDS = new Set(SYNTHETIC_POLICYLENS_ANALYSES.map((a) => a.analysisId));

function getInitialPolicyLensAnalyses(): PolicyLensDocumentAnalysis[] {
  return getServiceMode() === "live"
    ? []
    : SYNTHETIC_POLICYLENS_ANALYSES.map((item) => ({ ...item }));
}

function getInitialActiveAnalysisId(): string | null {
  return getServiceMode() === "live"
    ? null
    : (SYNTHETIC_POLICYLENS_ANALYSES[0]?.analysisId ?? null);
}

function getInitialComparisonPair(): [string, string] | null {
  return getServiceMode() === "live"
    ? null
    : ["syn-policylens-001", "syn-policylens-003"];
}

interface PolicyLensState {
  analyses: PolicyLensDocumentAnalysis[];
  activeAnalysisId: string | null;
  uploadJobs: PolicyUploadJob[];
  comparisonPairIds: [string, string] | null;
  comparisonMatrix: PolicyComparisonMatrix | null;
  humanReviewReceipts: PolicyHumanReviewReceipt[];
  capabilityFeedback: Record<PolicyLensCapabilityKey, PolicyLensCapabilityFeedback>;

  setActiveAnalysisId: (analysisId: string | null) => void;
  loadAnalyses: (options?: PolicyLensAdapterOptions) => Promise<void>;
  uploadPolicyDocument: (params: {
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    file?: File;
    consents: ConsentRecord[];
    simulateCorruptFile?: boolean;
    options?: PolicyLensAdapterOptions;
  }) => Promise<PolicyUploadJob | null>;
  verifyPolicyClaim: (params: {
    analysisId: string;
    claimText: string;
    consents: ConsentRecord[];
    options?: PolicyLensAdapterOptions;
  }) => Promise<PolicyClaimVerification | null>;
  comparePolicyPair: (leftAnalysisId: string, rightAnalysisId: string) => PolicyComparisonMatrix | null;
  flagDocumentForHumanReview: (params: {
    analysisId: string;
    reason: string;
    options?: PolicyLensAdapterOptions;
  }) => Promise<PolicyHumanReviewReceipt | null>;

  /**
   * D2 Option A immediate consent-revocation purge:
   * - If `policy_document_intelligence` is revoked, immediately purges uploaded document jobs,
   *   session-uploaded analyses, comparison matrices, and cached interactive claim verifications.
   * - If only `ai_advisory` is revoked, retains uploaded/extracted verbatim documents while clearing
   *   AI-derived claim checks and comparison AI summaries until consent is re-enabled.
   */
  purgeUnconsentedPolicyLensState: (consents: ConsentRecord[]) => void;
  resetPolicyLensStore: () => void;
}

export const usePolicyLensStore = create<PolicyLensState>((set, get) => ({
  analyses: getInitialPolicyLensAnalyses(),
  activeAnalysisId: getInitialActiveAnalysisId(),
  uploadJobs: [],
  comparisonPairIds: getInitialComparisonPair(),
  comparisonMatrix: null,
  humanReviewReceipts: [],
  capabilityFeedback: createInitialFeedbackMap(),

  setActiveAnalysisId: (activeAnalysisId) => set({ activeAnalysisId }),

  loadAnalyses: async (options) => {
    set((state) => ({
      capabilityFeedback: {
        ...state.capabilityFeedback,
        catalog: { status: "loading", mode: "idle", message: null },
      },
    }));

    const res = await policyLensService.listAnalyses(options);
    if (res.ok) {
      set((state) => ({
        analyses: res.data,
        activeAnalysisId: res.data[0]?.analysisId ?? null,
        capabilityFeedback: {
          ...state.capabilityFeedback,
          catalog: { status: "success", mode: res.mode, message: res.message },
        },
      }));
      return;
    }

    set((state) => ({
      analyses: options?.serviceMode === "live" ? [] : state.analyses,
      capabilityFeedback: {
        ...state.capabilityFeedback,
        catalog: { status: "error", mode: "failed", message: res.message },
      },
    }));
  },

  uploadPolicyDocument: async (params) => {
    set((state) => ({
      capabilityFeedback: {
        ...state.capabilityFeedback,
        upload: { status: "loading", mode: "idle", message: null },
      },
    }));

    const res = await policyLensService.uploadAndAnalyze(params);
    if (res.ok) {
      const { job, analysis } = res.data;
      set((state) => ({
        uploadJobs: [job, ...state.uploadJobs],
        analyses: analysis ? [analysis, ...state.analyses] : state.analyses,
        activeAnalysisId: analysis?.analysisId ?? job.analysisId ?? state.activeAnalysisId,
        capabilityFeedback: {
          ...state.capabilityFeedback,
          upload: { status: "success", mode: res.mode, message: res.message },
        },
      }));
      return job;
    }

    set((state) => ({
      uploadJobs: res.failedJob ? [res.failedJob, ...state.uploadJobs] : state.uploadJobs,
      capabilityFeedback: {
        ...state.capabilityFeedback,
        upload: {
          status: res.mode === "consent_paused" ? "consent_paused" : "error",
          mode: res.mode === "consent_paused" ? "consent_paused" : "failed",
          message: res.message,
        },
      },
    }));
    return res.failedJob ?? null;
  },

  verifyPolicyClaim: async ({ analysisId, claimText, consents, options }) => {
    const analysis = get().analyses.find((a) => a.analysisId === analysisId);
    if (!analysis) {
      set((state) => ({
        capabilityFeedback: {
          ...state.capabilityFeedback,
          claimVerify: {
            status: "error",
            mode: "failed",
            message: `Analysis '${analysisId}' not found.`,
          },
        },
      }));
      return null;
    }

    const res = await policyLensService.verifyClaim({
      analysis,
      claimText,
      consents,
      options,
    });

    if (res.ok) {
      set((state) => ({
        analyses: state.analyses.map((doc) =>
          doc.analysisId === analysisId ? { ...doc, claims: [res.data, ...doc.claims] } : doc,
        ),
        capabilityFeedback: {
          ...state.capabilityFeedback,
          claimVerify: { status: "success", mode: res.mode, message: res.message },
        },
      }));
      return res.data;
    }

    set((state) => ({
      capabilityFeedback: {
        ...state.capabilityFeedback,
        claimVerify: {
          status: res.mode === "consent_paused" ? "consent_paused" : "error",
          mode: res.mode === "consent_paused" ? "consent_paused" : "failed",
          message: res.message,
        },
      },
    }));
    return null;
  },

  comparePolicyPair: (leftAnalysisId, rightAnalysisId) => {
    const res = policyLensService.compareAnalyses(get().analyses, [
      leftAnalysisId,
      rightAnalysisId,
    ]);
    if (res.ok) {
      set((state) => ({
        comparisonPairIds: [leftAnalysisId, rightAnalysisId],
        comparisonMatrix: res.data,
        capabilityFeedback: {
          ...state.capabilityFeedback,
          compare: { status: "success", mode: res.mode, message: res.message },
        },
      }));
      return res.data;
    }

    set((state) => ({
      comparisonMatrix: null,
      capabilityFeedback: {
        ...state.capabilityFeedback,
        compare: { status: "error", mode: "failed", message: res.message },
      },
    }));
    return null;
  },

  flagDocumentForHumanReview: async ({ analysisId, reason, options }) => {
    const res = await policyLensService.flagForHumanReview({ analysisId, reason, options });
    if (res.ok) {
      set((state) => ({
        humanReviewReceipts: [res.data, ...state.humanReviewReceipts],
        capabilityFeedback: {
          ...state.capabilityFeedback,
          humanReview: { status: "success", mode: res.mode, message: res.message },
        },
      }));
      return res.data;
    }

    set((state) => ({
      capabilityFeedback: {
        ...state.capabilityFeedback,
        humanReview: { status: "error", mode: "failed", message: res.message },
      },
    }));
    return null;
  },

  purgeUnconsentedPolicyLensState: (consents) => {
    const guards = evaluatePolicyLensConsentGuards(consents);

    if (!guards.uploadAndExtractionAllowed) {
      const resetFixtures = getInitialPolicyLensAnalyses();
      set((state) => ({
        uploadJobs: [],
        analyses: resetFixtures,
        activeAnalysisId: resetFixtures[0]?.analysisId ?? null,
        comparisonMatrix: null,
        capabilityFeedback: {
          ...state.capabilityFeedback,
          upload: {
            status: "consent_paused",
            mode: "consent_paused",
            message:
              "Uploaded documents and queued extraction caches purged because policy_document_intelligence consent is not granted.",
          },
          claimVerify: {
            status: "consent_paused",
            mode: "consent_paused",
            message: "Policy claim checks paused until policy_document_intelligence is enabled.",
          },
        },
      }));
      return;
    }

    if (!guards.aiSummariesAndClaimChecksAllowed) {
      set((state) => ({
        analyses: state.analyses.map((doc) => ({
          ...doc,
          claims: SYNTHETIC_BASELINE_IDS.has(doc.analysisId) ? doc.claims : [],
        })),
        capabilityFeedback: {
          ...state.capabilityFeedback,
          claimVerify: {
            status: "consent_paused",
            mode: "consent_paused",
            message:
              "Interactive AI claim verification and summaries paused because ai_advisory consent was revoked; uploaded verbatim clauses remain readable.",
          },
        },
      }));
    }
  },

  resetPolicyLensStore: () =>
    set({
      analyses: getInitialPolicyLensAnalyses(),
      activeAnalysisId: getInitialActiveAnalysisId(),
      uploadJobs: [],
      comparisonPairIds: getInitialComparisonPair(),
      comparisonMatrix: null,
      humanReviewReceipts: [],
      capabilityFeedback: createInitialFeedbackMap(),
    }),
}));

/**
 * Pure selector helper enforcing D2 consent gating on PolicyLens outputs.
 */
export function selectConsentGatedPolicyLensResults(params: {
  consents: ConsentRecord[];
  activeAnalysis: PolicyLensDocumentAnalysis | null;
}) {
  const guards = evaluatePolicyLensConsentGuards(params.consents);

  if (!params.activeAnalysis) {
    return {
      analysis: null,
      aiSummariesVisible: guards.aiSummariesAndClaimChecksAllowed,
      uploadAllowed: guards.uploadAndExtractionAllowed,
      consentGuards: guards,
    };
  }

  const isUploadedDoc = !SYNTHETIC_BASELINE_IDS.has(params.activeAnalysis.analysisId);
  if (isUploadedDoc && !guards.uploadAndExtractionAllowed) {
    return {
      analysis: null,
      aiSummariesVisible: false,
      uploadAllowed: false,
      consentGuards: guards,
    };
  }

  return {
    analysis: guards.aiSummariesAndClaimChecksAllowed
      ? params.activeAnalysis
      : {
          ...params.activeAnalysis,
          sections: params.activeAnalysis.sections.map((section) => ({
            ...section,
            plainLanguageSummary:
              "AI plain-language explanation paused until Unified Conversational AI Explanations (ai_advisory) consent is enabled. Verbatim clause wording remains visible.",
          })),
        },
    aiSummariesVisible: guards.aiSummariesAndClaimChecksAllowed,
    uploadAllowed: guards.uploadAndExtractionAllowed,
    consentGuards: guards,
  };
}
