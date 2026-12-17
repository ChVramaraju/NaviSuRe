"use client";

import { create } from "zustand";
import {
  countSharedFieldPopulation,
  createInitialOnboardingRecord,
  type ConversationMessage,
  type ExtractionProvenanceRecord,
  type OnboardingCategoryKey,
  type OnboardingEntryMode,
  type OnboardingField,
  type OnboardingFieldStatus,
  type SharedOnboardingRecord,
} from "../model/onboardingState";
import type { PendingExtractionCandidate } from "../ai/mockExtractionAdapter";
import { evaluateOnboardingSubmissionReadiness } from "../model/onboardingF4DSchemas";
import {
  submitConfirmedOnboarding,
  type OnboardingPersistenceOptions,
} from "../services/onboardingPersistenceAdapter";

export type OnboardingSubmissionState = "idle" | "submitting" | "succeeded" | "error";

export type OnboardingSectionMap = Pick<
  SharedOnboardingRecord,
  "personal" | "family" | "responsibilities" | "protection"
>;

interface OnboardingStoreState {
  activeView: OnboardingEntryMode;
  activeCategory: OnboardingCategoryKey;
  lastCollectionMode: "manual" | "conversational" | null;
  record: SharedOnboardingRecord;
  transcript: ConversationMessage[];
  extractions: ExtractionProvenanceRecord[];
  pendingExtractions: PendingExtractionCandidate[];
  submissionState: OnboardingSubmissionState;
  submissionMessage: string | null;
  submissionReferenceId: string | null;
  selectOnboardingMode: (mode: "manual" | "conversational") => void;
  setActiveView: (view: OnboardingEntryMode) => void;
  setActiveCategory: (category: OnboardingCategoryKey) => void;
  appendConversationTurn: (
    speaker: ConversationMessage["speaker"],
    text: string,
    options?: {
      inputChannel?: "text" | "voice";
      targetCategory?: OnboardingCategoryKey;
    },
  ) => void;
  updateManualField: <
    C extends keyof OnboardingSectionMap,
    K extends keyof OnboardingSectionMap[C],
  >(
    category: C,
    fieldKey: K,
    value: OnboardingSectionMap[C][K] extends OnboardingField<infer T> ? T | null : never,
    status: OnboardingFieldStatus,
  ) => void;
  applyAiExtraction: <
    C extends keyof OnboardingSectionMap,
    K extends keyof OnboardingSectionMap[C],
  >(params: {
    category: C;
    fieldKey: K;
    value: OnboardingSectionMap[C][K] extends OnboardingField<infer T> ? T | null : never;
    status: OnboardingFieldStatus;
    sourceUtterance: string;
    extractedDisplay: string;
    confidence: "high" | "medium" | "needs_clarification";
  }) => { applied: boolean; reason?: "manual_authoritative" };
  updateSectionFields: <C extends keyof OnboardingSectionMap>(
    category: C,
    updates: Partial<{
      [K in keyof OnboardingSectionMap[C]]: {
        value: OnboardingSectionMap[C][K] extends OnboardingField<infer T> ? T | null : never;
        status: OnboardingFieldStatus;
      };
    }>,
  ) => void;
  queuePendingExtractions: (candidates: PendingExtractionCandidate[]) => void;
  confirmPendingExtraction: (candidateId: string, allowReplaceManual?: boolean) => void;
  dismissPendingExtraction: (candidateId: string) => void;
  confirmAndSubmitOnboarding: (options?: OnboardingPersistenceOptions) => Promise<void>;
  resetSubmissionFeedback: () => void;
  hydrateFromDatabaseRecord: (snapshot: unknown) => void;
  resetOnboardingSession: () => void;
}

const INITIAL_ASSISTANT_MESSAGE: ConversationMessage = {
  id: "msg-welcome-assistant",
  speaker: "assistant",
  text: "Welcome to NaviSuRe. Whenever you are ready, you can speak or type in your own words. We will walk gently through your personal background, family responsibilities, financial commitments, and existing cover — one question at a time.",
  targetCategory: "personal",
  createdAt: "initial",
};

function makeTimestamp(): string {
  return new Date().toISOString();
}

export const useOnboardingStore = create<OnboardingStoreState>((set, get) => ({
  activeView: "welcome",
  activeCategory: "personal",
  lastCollectionMode: null,
  record: createInitialOnboardingRecord(),
  transcript: [INITIAL_ASSISTANT_MESSAGE],
  extractions: [],
  pendingExtractions: [],
  submissionState: "idle",
  submissionMessage: null,
  submissionReferenceId: null,

  selectOnboardingMode: (mode) =>
    set({
      activeView: mode,
      lastCollectionMode: mode,
    }),

  setActiveView: (view) =>
    set((state) => ({
      activeView: view,
      lastCollectionMode:
        view === "manual" || view === "conversational" ? view : state.lastCollectionMode,
    })),

  setActiveCategory: (category) => set({ activeCategory: category }),

  appendConversationTurn: (speaker, text, options) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    const msg: ConversationMessage = {
      id: `turn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      speaker,
      inputChannel: options?.inputChannel,
      text: trimmed,
      targetCategory: options?.targetCategory ?? get().activeCategory,
      createdAt: makeTimestamp(),
    };

    set((state) => ({
      transcript: [...state.transcript, msg],
    }));
  },

  updateManualField: (category, fieldKey, value, status) => {
    const now = makeTimestamp();
    set((state) => {
      const section = state.record[category];
      const nextField: OnboardingField<unknown> = {
        value: status === "known" ? value : status === "zero" ? (0 as unknown) : null,
        status,
        source: "manual",
        validationStatus: status === "awaiting_clarification" ? "needs_review" : "valid",
        manuallyConfirmed: true,
        updatedAt: now,
      };
      return {
        record: {
          ...state.record,
          [category]: {
            ...section,
            [fieldKey]: nextField,
          },
          confirmation: {
            customerConfirmed: false,
            confirmedAt: null,
            persistenceStatus: "not_saved",
          },
        },
        submissionState: "idle",
        submissionMessage: null,
        submissionReferenceId: null,
      };
    });
  },

  applyAiExtraction: ({
    category,
    fieldKey,
    value,
    status,
    sourceUtterance,
    extractedDisplay,
    confidence,
  }) => {
    const existingSection = get().record[category];
    const existingField = existingSection[fieldKey] as OnboardingField<unknown>;

    // Section 5 invariant: Never silently overwrite confirmed manual answers.
    if (existingField.manuallyConfirmed) {
      return { applied: false, reason: "manual_authoritative" };
    }

    const now = makeTimestamp();
    const validationStatus =
      confidence === "needs_clarification" || status === "awaiting_clarification"
        ? "needs_review"
        : "valid";

    const provenanceEntry: ExtractionProvenanceRecord = {
      id: `ext-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category,
      fieldPath: `${String(category)}.${String(fieldKey)}`,
      extractedValueDisplay: extractedDisplay,
      status,
      sourceResponse: sourceUtterance,
      confidence,
      validationStatus,
      confirmationStatus: "awaiting_customer",
      createdAt: now,
    };

    set((state) => ({
      record: {
        ...state.record,
        [category]: {
          ...state.record[category],
          [fieldKey]: {
            value: status === "known" ? value : status === "zero" ? 0 : null,
            status,
            source: "ai_extracted",
            sourceUtterance,
            confidence,
            validationStatus,
            manuallyConfirmed: false,
            updatedAt: now,
          },
        },
      },
      extractions: [...state.extractions, provenanceEntry],
    }));

    return { applied: true };
  },

  updateSectionFields: (category, updates) => {
    const now = makeTimestamp();
    set((state) => {
      const nextSection: Record<string, OnboardingField<unknown>> = {
        ...(state.record[category] as unknown as Record<string, OnboardingField<unknown>>),
      };
      for (const [key, rawItem] of Object.entries(updates)) {
        const item = rawItem as
          | { value: unknown; status: OnboardingFieldStatus }
          | undefined;
        if (!item) continue;
        nextSection[key] = {
          value:
            item.status === "known"
              ? item.value
              : item.status === "zero"
                ? 0
                : null,
          status: item.status,
          source: "manual",
          validationStatus: item.status === "awaiting_clarification" ? "needs_review" : "valid",
          manuallyConfirmed: item.status !== "not_provided",
          updatedAt: now,
        };
      }
      return {
        record: {
          ...state.record,
          [category]: nextSection,
          confirmation: {
            customerConfirmed: false,
            confirmedAt: null,
            persistenceStatus: "not_saved",
          },
        },
        submissionState: "idle",
        submissionMessage: null,
        submissionReferenceId: null,
      };
    });
  },

  queuePendingExtractions: (candidates) => {
    if (candidates.length === 0) return;
    set((state) => {
      const merged = [...state.pendingExtractions];
      for (const nextItem of candidates) {
        const idx = merged.findIndex(
          (c) => c.category === nextItem.category && c.fieldKey === nextItem.fieldKey,
        );
        if (idx >= 0) {
          merged[idx] = nextItem;
        } else {
          merged.push(nextItem);
        }
      }
      return { pendingExtractions: merged };
    });
  },

  confirmPendingExtraction: (candidateId, allowReplaceManual = false) => {
    const candidate = get().pendingExtractions.find((c) => c.id === candidateId);
    if (!candidate) return;

    const existingSection = get().record[candidate.category] as unknown as Record<
      string,
      OnboardingField<unknown>
    >;
    const existingField = existingSection[candidate.fieldKey];

    // Manual corrections stay authoritative unless customer explicitly allows replacement.
    if (existingField?.manuallyConfirmed && !allowReplaceManual) {
      return;
    }

    const now = makeTimestamp();
    const provenanceEntry: ExtractionProvenanceRecord = {
      id: `ext-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: candidate.category,
      fieldPath: `${candidate.category}.${candidate.fieldKey}`,
      extractedValueDisplay: candidate.extractedDisplay,
      status: candidate.status,
      sourceResponse: candidate.sourceUtterance,
      confidence: candidate.confidence,
      validationStatus: candidate.status === "awaiting_clarification" ? "needs_review" : "valid",
      confirmationStatus: "confirmed",
      createdAt: now,
    };

    set((state) => ({
      record: {
        ...state.record,
        [candidate.category]: {
          ...state.record[candidate.category],
          [candidate.fieldKey]: {
            value:
              candidate.status === "known"
                ? candidate.value
                : candidate.status === "zero"
                  ? 0
                  : null,
            status: candidate.status,
            source: "ai_extracted",
            sourceUtterance: candidate.sourceUtterance,
            confidence: candidate.confidence,
            validationStatus: "valid",
            manuallyConfirmed: true,
            updatedAt: now,
          },
        },
        confirmation: {
          customerConfirmed: false,
          confirmedAt: null,
          persistenceStatus: "not_saved",
        },
      },
      extractions: [...state.extractions, provenanceEntry],
      pendingExtractions: state.pendingExtractions.filter((c) => c.id !== candidateId),
      submissionState: "idle",
      submissionMessage: null,
      submissionReferenceId: null,
    }));
  },

  dismissPendingExtraction: (candidateId) =>
    set((state) => ({
      pendingExtractions: state.pendingExtractions.filter((c) => c.id !== candidateId),
    })),

  confirmAndSubmitOnboarding: async (options) => {
    const current = get();
    if (current.submissionState === "submitting") return;

    const readiness = evaluateOnboardingSubmissionReadiness(
      current.record,
      current.pendingExtractions,
    );
    if (!readiness.canConfirm) {
      set({
        submissionState: "error",
        submissionMessage:
          readiness.blockingReasons[0] ??
          "Please resolve pending items before confirming your profile.",
      });
      return;
    }

    const confirmedAt = makeTimestamp();
    set({
      submissionState: "submitting",
      submissionMessage: null,
      submissionReferenceId: null,
    });

    const result = await submitConfirmedOnboarding(
      {
        record: current.record,
        extractions: current.extractions,
        confirmedAt,
      },
      options,
    );

    if (result.ok) {
      set((state) => ({
        record: {
          ...state.record,
          confirmation: {
            customerConfirmed: true,
            confirmedAt: result.confirmedAt,
            persistenceStatus: result.persistenceStatus,
          },
        },
        submissionState: "succeeded",
        submissionMessage: result.message,
        submissionReferenceId: result.referenceId,
      }));
      return;
    }

    set((state) => ({
      record: {
        ...state.record,
        confirmation: {
          customerConfirmed: false,
          confirmedAt: null,
          persistenceStatus: "failed",
        },
      },
      submissionState: "error",
      submissionMessage: result.message,
      submissionReferenceId: null,
    }));
  },

  resetSubmissionFeedback: () =>
    set({
      submissionState: "idle",
      submissionMessage: null,
      submissionReferenceId: null,
    }),

  hydrateFromDatabaseRecord: (snapshot) =>
    set((state) => {
      if (!snapshot || typeof snapshot !== "object") return state;
      const incoming = snapshot as Partial<SharedOnboardingRecord>;
      if (
        !incoming.personal ||
        !incoming.family ||
        !incoming.responsibilities ||
        !incoming.protection
      ) {
        return state;
      }
      // Preserve unsaved in-progress local edits in the current browser session
      const currentCount = countSharedFieldPopulation(state.record).addressedCount;
      if (currentCount > 0 && !state.record.confirmation.customerConfirmed) {
        return state;
      }
      return {
        record: {
          personal: { ...state.record.personal, ...incoming.personal },
          family: { ...state.record.family, ...incoming.family },
          responsibilities: { ...state.record.responsibilities, ...incoming.responsibilities },
          protection: { ...state.record.protection, ...incoming.protection },
          confirmation: incoming.confirmation
            ? {
                customerConfirmed: Boolean(incoming.confirmation.customerConfirmed),
                confirmedAt: incoming.confirmation.confirmedAt ?? null,
                persistenceStatus: "saved_live",
              }
            : {
                customerConfirmed: true,
                confirmedAt: new Date().toISOString(),
                persistenceStatus: "saved_live",
              },
        },
        submissionState: "succeeded",
        submissionMessage: "Restored your saved customer onboarding profile.",
      };
    }),

  resetOnboardingSession: () =>
    set({
      activeView: "welcome",
      activeCategory: "personal",
      lastCollectionMode: null,
      record: createInitialOnboardingRecord(),
      transcript: [INITIAL_ASSISTANT_MESSAGE],
      extractions: [],
      pendingExtractions: [],
      submissionState: "idle",
      submissionMessage: null,
      submissionReferenceId: null,
    }),
}));
