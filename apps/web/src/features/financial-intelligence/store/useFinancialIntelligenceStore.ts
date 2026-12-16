"use client";

import { create } from "zustand";
import type {
  ConsentRecord,
  FutureShieldScenarioInput,
} from "@navisure/shared-types";
import { MOCK_CONSENTS } from "@/services/mock-data";
import { createInitialSupplementalEngineInputs } from "../model/financialIntelligenceSchemas";
import { evaluateFinancialAnalysisConsent } from "../model/hydrateCustomerEngineDraft";
import type {
  CalculationAssumptionsInput,
  FinancialAdapterCallOptions,
  FinancialCalculationDisplayRun,
  FutureShieldSensitivityRun,
  HydratedCustomerEngineDraft,
  SavedScenarioComparison,
  SavedSensitivityRun,
  ScenarioComparisonRequest,
  ScenarioComparisonResult,
  SupplementalEngineInputs,
} from "../model/financialIntelligenceTypes";
import {
  financialEngineService,
  futureShieldService,
} from "../services/financialIntelligenceAdapter";

export type FinancialRequestStatus =
  | "idle"
  | "loading"
  | "success"
  | "error"
  | "consent_paused";

export type FinancialCapabilityScope =
  | "needsAnalysis"
  | "history"
  | "scenarios"
  | "futureShield";

export interface CapabilityFeedbackState {
  status: FinancialRequestStatus;
  message: string | null;
  recoveryRoute:
    | "/settings/privacy"
    | "/onboarding/consent"
    | "/onboarding"
    | "/needs-analysis"
    | null;
}

function createEmptyCapabilityFeedback(): Record<
  FinancialCapabilityScope,
  CapabilityFeedbackState
> {
  return {
    needsAnalysis: { status: "idle", message: null, recoveryRoute: null },
    history: { status: "idle", message: null, recoveryRoute: null },
    scenarios: { status: "idle", message: null, recoveryRoute: null },
    futureShield: { status: "idle", message: null, recoveryRoute: null },
  };
}

let monotonicSavedCounter = 0;
function nextSavedItemId(prefix: "saved-cmp" | "saved-fs"): string {
  monotonicSavedCounter += 1;
  return `${prefix}-${Date.now()}-${monotonicSavedCounter}`;
}

interface FinancialIntelligenceState {
  supplementalInputs: SupplementalEngineInputs;
  assumptions: CalculationAssumptionsInput;
  activeRun: FinancialCalculationDisplayRun | null;
  runHistory: FinancialCalculationDisplayRun[];
  selectedHistoryRunId: string | null;

  latestComparison: ScenarioComparisonResult | null;
  savedComparisons: SavedScenarioComparison[];

  latestSensitivityRun: FutureShieldSensitivityRun | null;
  savedSensitivityRuns: SavedSensitivityRun[];

  staleRunReason: string | null;
  capabilityFeedback: Record<FinancialCapabilityScope, CapabilityFeedbackState>;
  requestStatus: FinancialRequestStatus;
  statusMessage: string | null;
  recoveryRoute:
    | "/settings/privacy"
    | "/onboarding/consent"
    | "/onboarding"
    | "/needs-analysis"
    | null;

  updateSupplementalInputs: (
    patch: Partial<SupplementalEngineInputs>,
  ) => void;
  updateAssumptions: (
    patch: Partial<CalculationAssumptionsInput>,
  ) => void;
  markRunsStale: (reason: string) => void;
  selectHistoryRun: (runId: string) => void;
  clearFeedback: (scope?: FinancialCapabilityScope) => void;

  runNeedsAnalysis: (
    draft: HydratedCustomerEngineDraft,
    consents?: ConsentRecord[],
    options?: FinancialAdapterCallOptions,
  ) => Promise<boolean>;
  loadCalculationHistory: (
    consents?: ConsentRecord[],
    options?: FinancialAdapterCallOptions,
  ) => Promise<boolean>;
  loadScenarioHistory: (
    consents?: ConsentRecord[],
    options?: FinancialAdapterCallOptions,
  ) => Promise<boolean>;
  loadFutureShieldHistory: (
    consents?: ConsentRecord[],
    options?: FinancialAdapterCallOptions,
  ) => Promise<boolean>;
  runScenarioComparison: (
    request: ScenarioComparisonRequest,
    consents?: ConsentRecord[],
    options?: FinancialAdapterCallOptions,
  ) => Promise<boolean>;
  saveCurrentComparison: (label: string) => void;
  removeSavedComparison: (savedId: string) => void;
  runFutureShieldSimulation: (
    input: FutureShieldScenarioInput & { presetId?: string; presetLabel?: string },
    consents?: ConsentRecord[],
    options?: FinancialAdapterCallOptions,
  ) => Promise<boolean>;
  saveCurrentSensitivityRun: (label: string) => void;
  removeSavedSensitivityRun: (savedId: string) => void;
  purgeUnconsentedCachedResults: () => void;
  resetFinancialIntelligence: () => void;
}

const DEFAULT_ASSUMPTIONS: CalculationAssumptionsInput = {
  assumptionProfile: "baseline",
  includeEmployerGroupCover: true,
  acknowledgesNonHealthJobLossBoundary: true,
};

/**
 * Pure read-selector enforcing consent checks before exposing cached F3 calculation outputs.
 * Prevents cached runs from leaking back into UI after a user revokes consent in `/settings/privacy`.
 */
export function selectConsentGatedFinancialResults(
  state: Pick<
    FinancialIntelligenceState,
    | "activeRun"
    | "runHistory"
    | "latestComparison"
    | "savedComparisons"
    | "latestSensitivityRun"
    | "savedSensitivityRuns"
  >,
  consents: ConsentRecord[],
) {
  const guard = evaluateFinancialAnalysisConsent(consents);
  if (!guard.allowed) {
    return {
      allowed: false as const,
      guard,
      activeRun: null,
      runHistory: [] as FinancialCalculationDisplayRun[],
      latestComparison: null,
      savedComparisons: [] as SavedScenarioComparison[],
      latestSensitivityRun: null,
      savedSensitivityRuns: [] as SavedSensitivityRun[],
    };
  }
  return {
    allowed: true as const,
    guard,
    activeRun: state.activeRun,
    runHistory: state.runHistory,
    latestComparison: state.latestComparison,
    savedComparisons: state.savedComparisons,
    latestSensitivityRun: state.latestSensitivityRun,
    savedSensitivityRuns: state.savedSensitivityRuns,
  };
}

/**
 * Isolated F3 Zustand store coordinating Needs Analysis (`FIN-001`),
 * Scenario Comparison (`FIN-002`), and FutureShield (`FIN-003`) UI state.
 * Performs ZERO authoritative financial arithmetic — all results originate from adapters.
 */
export const useFinancialIntelligenceStore = create<FinancialIntelligenceState>((set, get) => ({
  supplementalInputs: createInitialSupplementalEngineInputs(),
  assumptions: { ...DEFAULT_ASSUMPTIONS },
  activeRun: null,
  runHistory: [],
  selectedHistoryRunId: null,

  latestComparison: null,
  savedComparisons: [],

  latestSensitivityRun: null,
  savedSensitivityRuns: [],

  staleRunReason: null,
  capabilityFeedback: createEmptyCapabilityFeedback(),
  requestStatus: "idle",
  statusMessage: null,
  recoveryRoute: null,

  updateSupplementalInputs: (patch) =>
    set((state) => ({
      supplementalInputs: { ...state.supplementalInputs, ...patch },
      staleRunReason:
        state.activeRun !== null
          ? "Supplemental assets, goals, or budget changed — re-run Needs Analysis to update fixture snapshot."
          : state.staleRunReason,
    })),

  updateAssumptions: (patch) =>
    set((state) => ({
      assumptions: { ...state.assumptions, ...patch },
      staleRunReason:
        state.activeRun !== null
          ? "Assumption profile changed — re-run Needs Analysis to refresh results."
          : state.staleRunReason,
    })),

  markRunsStale: (reason) =>
    set({
      staleRunReason: reason,
    }),

  selectHistoryRun: (runId) =>
    set((state) => {
      const found = state.runHistory.find((entry) => entry.runId === runId);
      if (!found) return state;
      return {
        selectedHistoryRunId: runId,
        activeRun: found,
        staleRunReason: null,
      };
    }),

  clearFeedback: (scope) =>
    set((state) => {
      if (!scope) {
        return {
          capabilityFeedback: createEmptyCapabilityFeedback(),
          requestStatus: "idle",
          statusMessage: null,
          recoveryRoute: null,
        };
      }
      return {
        capabilityFeedback: {
          ...state.capabilityFeedback,
          [scope]: { status: "idle", message: null, recoveryRoute: null },
        },
        requestStatus: "idle",
        statusMessage: null,
        recoveryRoute: null,
      };
    }),

  runNeedsAnalysis: async (draft, consents = MOCK_CONSENTS, options) => {
    const loadingState: CapabilityFeedbackState = {
      status: "loading",
      message: "Requesting financial calculation run...",
      recoveryRoute: null,
    };
    set((state) => ({
      capabilityFeedback: { ...state.capabilityFeedback, needsAnalysis: loadingState },
      requestStatus: "loading",
      statusMessage: loadingState.message,
      recoveryRoute: null,
    }));

    const result = await financialEngineService.calculate(
      draft,
      get().assumptions,
      consents,
      options,
    );

    if (!result.ok) {
      const nextStatus: FinancialRequestStatus =
        result.mode === "consent_paused" ? "consent_paused" : "error";
      const nextFeedback: CapabilityFeedbackState = {
        status: nextStatus,
        message: result.message,
        recoveryRoute: result.recoveryRoute ?? null,
      };
      set((state) => ({
        capabilityFeedback: { ...state.capabilityFeedback, needsAnalysis: nextFeedback },
        requestStatus: nextStatus,
        statusMessage: result.message,
        recoveryRoute: result.recoveryRoute ?? null,
        ...(result.mode === "consent_paused"
          ? {
              activeRun: null,
              runHistory: [],
              selectedHistoryRunId: null,
            }
          : {}),
      }));
      return false;
    }

    set((state) => {
      const deduplicatedHistory = [
        result.data,
        ...state.runHistory.filter((item) => item.runId !== result.data.runId),
      ];
      return {
        activeRun: result.data,
        runHistory: deduplicatedHistory,
        selectedHistoryRunId: result.data.runId,
        staleRunReason: null,
        capabilityFeedback: {
          ...state.capabilityFeedback,
          needsAnalysis: { status: "success", message: result.message, recoveryRoute: null },
        },
        requestStatus: "success",
        statusMessage: result.message,
        recoveryRoute: null,
      };
    });
    return true;
  },

  loadCalculationHistory: async (consents = MOCK_CONSENTS, options) => {
    const loadingState: CapabilityFeedbackState = {
      status: "loading",
      message: "Loading calculation history...",
      recoveryRoute: null,
    };
    set((state) => ({
      capabilityFeedback: { ...state.capabilityFeedback, history: loadingState },
      requestStatus: "loading",
      statusMessage: loadingState.message,
      recoveryRoute: null,
    }));

    const result = await financialEngineService.listRuns(consents, options);
    if (!result.ok) {
      const nextStatus: FinancialRequestStatus =
        result.mode === "consent_paused" ? "consent_paused" : "error";
      const nextFeedback: CapabilityFeedbackState = {
        status: nextStatus,
        message: result.message,
        recoveryRoute: result.recoveryRoute ?? null,
      };
      set((state) => ({
        capabilityFeedback: { ...state.capabilityFeedback, history: nextFeedback },
        requestStatus: nextStatus,
        statusMessage: result.message,
        recoveryRoute: result.recoveryRoute ?? null,
        ...(result.mode === "consent_paused"
          ? {
              activeRun: null,
              runHistory: [],
              selectedHistoryRunId: null,
            }
          : {}),
      }));
      return false;
    }

    set((state) => ({
      runHistory: result.data,
      activeRun: state.activeRun ?? result.data[0] ?? null,
      selectedHistoryRunId:
        state.selectedHistoryRunId ?? result.data[0]?.runId ?? null,
      capabilityFeedback: {
        ...state.capabilityFeedback,
        history: { status: "success", message: result.message, recoveryRoute: null },
      },
      requestStatus: "success",
      statusMessage: result.message,
      recoveryRoute: null,
    }));
    return true;
  },

  loadScenarioHistory: async (consents = MOCK_CONSENTS, options) => {
    const result = await financialEngineService.listScenarioRuns(consents, options);
    if (!result.ok || result.data.length === 0) return false;
    set((state) => ({
      latestComparison: state.latestComparison ?? result.data[0] ?? null,
      savedComparisons:
        state.savedComparisons.length > 0
          ? state.savedComparisons
          : result.data.map((cmp, idx) => ({
              savedId: cmp.comparisonId || `live-cmp-${idx}`,
              label: `${cmp.coverageFocus.replace(/_/g, " ")} (${cmp.options.length} tenures)`,
              savedAt: cmp.computedAt,
              dataOrigin: cmp.dataOrigin,
              persistenceMode: "saved_live" as const,
              comparison: cmp,
            })),
    }));
    return true;
  },

  loadFutureShieldHistory: async (consents = MOCK_CONSENTS, options) => {
    const result = await futureShieldService.listRuns(consents, options);
    if (!result.ok || result.data.length === 0) return false;
    set((state) => ({
      latestSensitivityRun: state.latestSensitivityRun ?? result.data[0] ?? null,
      savedSensitivityRuns:
        state.savedSensitivityRuns.length > 0
          ? state.savedSensitivityRuns
          : result.data.map((run, idx) => ({
              savedId: run.scenarioId || `live-fs-${idx}`,
              label: `Income -${run.input.incomeShockPercent}% / Exp +${run.input.expenseIncreasePercent}%`,
              savedAt: run.computedAt,
              persistenceMode: "saved_live" as const,
              result: run,
            })),
    }));
    return true;
  },

  runScenarioComparison: async (request, consents = MOCK_CONSENTS, options) => {
    const loadingState: CapabilityFeedbackState = {
      status: "loading",
      message: "Evaluating coverage & affordability scenarios...",
      recoveryRoute: null,
    };
    set((state) => ({
      capabilityFeedback: { ...state.capabilityFeedback, scenarios: loadingState },
      requestStatus: "loading",
      statusMessage: loadingState.message,
      recoveryRoute: null,
    }));

    const result = await financialEngineService.compareScenarios(request, consents, options);
    if (!result.ok) {
      const nextStatus: FinancialRequestStatus =
        result.mode === "consent_paused" ? "consent_paused" : "error";
      const nextFeedback: CapabilityFeedbackState = {
        status: nextStatus,
        message: result.message,
        recoveryRoute: result.recoveryRoute ?? null,
      };
      set((state) => ({
        capabilityFeedback: { ...state.capabilityFeedback, scenarios: nextFeedback },
        requestStatus: nextStatus,
        statusMessage: result.message,
        recoveryRoute: result.recoveryRoute ?? null,
        ...(result.mode === "consent_paused" ? { latestComparison: null } : {}),
      }));
      return false;
    }

    set((state) => ({
      latestComparison: result.data,
      capabilityFeedback: {
        ...state.capabilityFeedback,
        scenarios: { status: "success", message: result.message, recoveryRoute: null },
      },
      requestStatus: "success",
      statusMessage: result.message,
      recoveryRoute: null,
    }));
    return true;
  },

  saveCurrentComparison: (label) =>
    set((state) => {
      if (!state.latestComparison) return state;
      const saved: SavedScenarioComparison = {
        savedId: nextSavedItemId("saved-cmp"),
        label: label.trim() || state.latestComparison.comparisonId,
        savedAt: new Date().toISOString(),
        dataOrigin: state.latestComparison.dataOrigin,
        persistenceMode: state.latestComparison.isAuthoritativeLiveResult
          ? "saved_live"
          : "local_preview_only",
        comparison: state.latestComparison,
      };
      return {
        savedComparisons: [saved, ...state.savedComparisons],
      };
    }),

  removeSavedComparison: (savedId) =>
    set((state) => ({
      savedComparisons: state.savedComparisons.filter((item) => item.savedId !== savedId),
    })),

  runFutureShieldSimulation: async (input, consents = MOCK_CONSENTS, options) => {
    const loadingState: CapabilityFeedbackState = {
      status: "loading",
      message: "Running FutureShield hypothetical sensitivity scenario...",
      recoveryRoute: null,
    };
    set((state) => ({
      capabilityFeedback: { ...state.capabilityFeedback, futureShield: loadingState },
      requestStatus: "loading",
      statusMessage: loadingState.message,
      recoveryRoute: null,
    }));

    const result = await futureShieldService.simulate(input, consents, options);
    if (!result.ok) {
      const nextStatus: FinancialRequestStatus =
        result.mode === "consent_paused" ? "consent_paused" : "error";
      const nextFeedback: CapabilityFeedbackState = {
        status: nextStatus,
        message: result.message,
        recoveryRoute: result.recoveryRoute ?? null,
      };
      set((state) => ({
        capabilityFeedback: { ...state.capabilityFeedback, futureShield: nextFeedback },
        requestStatus: nextStatus,
        statusMessage: result.message,
        recoveryRoute: result.recoveryRoute ?? null,
        ...(result.mode === "consent_paused" ? { latestSensitivityRun: null } : {}),
      }));
      return false;
    }

    set((state) => ({
      latestSensitivityRun: result.data,
      capabilityFeedback: {
        ...state.capabilityFeedback,
        futureShield: { status: "success", message: result.message, recoveryRoute: null },
      },
      requestStatus: "success",
      statusMessage: result.message,
      recoveryRoute: null,
    }));
    return true;
  },

  saveCurrentSensitivityRun: (label) =>
    set((state) => {
      if (!state.latestSensitivityRun) return state;
      const saved: SavedSensitivityRun = {
        savedId: nextSavedItemId("saved-fs"),
        label:
          label.trim() ||
          state.latestSensitivityRun.presetLabel ||
          `Sensitivity Run #${state.savedSensitivityRuns.length + 1}`,
        savedAt: new Date().toISOString(),
        persistenceMode: state.latestSensitivityRun.isAuthoritativeLiveResult
          ? "saved_live"
          : "local_preview_only",
        result: state.latestSensitivityRun,
      };
      return {
        savedSensitivityRuns: [saved, ...state.savedSensitivityRuns],
      };
    }),

  removeSavedSensitivityRun: (savedId) =>
    set((state) => ({
      savedSensitivityRuns: state.savedSensitivityRuns.filter((item) => item.savedId !== savedId),
    })),

  purgeUnconsentedCachedResults: () =>
    set({
      activeRun: null,
      runHistory: [],
      selectedHistoryRunId: null,
      latestComparison: null,
      savedComparisons: [],
      latestSensitivityRun: null,
      savedSensitivityRuns: [],
      staleRunReason: null,
    }),

  resetFinancialIntelligence: () =>
    set({
      supplementalInputs: createInitialSupplementalEngineInputs(),
      assumptions: { ...DEFAULT_ASSUMPTIONS },
      activeRun: null,
      runHistory: [],
      selectedHistoryRunId: null,
      latestComparison: null,
      savedComparisons: [],
      latestSensitivityRun: null,
      savedSensitivityRuns: [],
      staleRunReason: null,
      capabilityFeedback: createEmptyCapabilityFeedback(),
      requestStatus: "idle",
      statusMessage: null,
      recoveryRoute: null,
    }),
}));
