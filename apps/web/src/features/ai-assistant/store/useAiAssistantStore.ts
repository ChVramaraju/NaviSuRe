"use client";

import { create } from "zustand";
import type {
  AssistantConversationMessage,
  AssistantPersonaId,
} from "../model/aiAssistantTypes";

interface PersonaThreadState {
  messages: AssistantConversationMessage[];
  panelOpen: boolean;
  mobileSheetOpen: boolean;
  lastError: string | null;
}

interface AiAssistantState {
  navisure_ai: PersonaThreadState;
  policylens_ai: PersonaThreadState;
  activePolicyLensDocId: string | null;
  policylensThreadsByDocId: Record<string, AssistantConversationMessage[]>;
  pendingNavisurePrompt: string | null;

  setPanelOpen: (persona: AssistantPersonaId, open: boolean) => void;
  setMobileSheetOpen: (persona: AssistantPersonaId, open: boolean) => void;
  setPendingNavisurePrompt: (prompt: string | null) => void;
  setActivePolicyLensDocId: (docId: string | null) => void;
  appendUserAndAssistantMessages: (
    persona: AssistantPersonaId,
    userMessage: AssistantConversationMessage,
    assistantMessage: AssistantConversationMessage,
  ) => void;
  setThreadError: (persona: AssistantPersonaId, error: string | null) => void;
  clearConversation: (persona: AssistantPersonaId) => void;
  purgePersonaHistory: (persona: AssistantPersonaId) => void;
  resetAllAssistants: () => void;
}

function createEmptyThread(defaultPanelOpen: boolean): PersonaThreadState {
  return {
    messages: [],
    panelOpen: defaultPanelOpen,
    mobileSheetOpen: false,
    lastError: null,
  };
}

export const useAiAssistantStore = create<AiAssistantState>((set) => ({
  navisure_ai: createEmptyThread(true),
  policylens_ai: createEmptyThread(true),
  activePolicyLensDocId: null,
  policylensThreadsByDocId: {},
  pendingNavisurePrompt: null,

  setPanelOpen: (persona, open) =>
    set((state) => ({
      [persona]: { ...state[persona], panelOpen: open },
    })),

  setMobileSheetOpen: (persona, open) =>
    set((state) => ({
      [persona]: { ...state[persona], mobileSheetOpen: open },
    })),

  setPendingNavisurePrompt: (pendingNavisurePrompt) =>
    set({ pendingNavisurePrompt }),

  setActivePolicyLensDocId: (docId) =>
    set((state) => {
      if (state.activePolicyLensDocId === docId) {
        return state;
      }
      const nextMessages = docId ? (state.policylensThreadsByDocId[docId] ?? []) : [];
      return {
        activePolicyLensDocId: docId,
        policylens_ai: {
          ...state.policylens_ai,
          messages: nextMessages,
          lastError: null,
        },
      };
    }),

  appendUserAndAssistantMessages: (persona, userMessage, assistantMessage) =>
    set((state) => {
      const nextMessages = [...state[persona].messages, userMessage, assistantMessage];
      if (persona === "policylens_ai" && state.activePolicyLensDocId) {
        return {
          [persona]: {
            ...state[persona],
            lastError: null,
            messages: nextMessages,
          },
          policylensThreadsByDocId: {
            ...state.policylensThreadsByDocId,
            [state.activePolicyLensDocId]: nextMessages,
          },
        };
      }
      return {
        [persona]: {
          ...state[persona],
          lastError: null,
          messages: nextMessages,
        },
      };
    }),

  setThreadError: (persona, error) =>
    set((state) => ({
      [persona]: { ...state[persona], lastError: error },
    })),

  clearConversation: (persona) =>
    set((state) => {
      if (persona === "policylens_ai" && state.activePolicyLensDocId) {
        const nextMap = { ...state.policylensThreadsByDocId };
        delete nextMap[state.activePolicyLensDocId];
        return {
          [persona]: { ...state[persona], messages: [], lastError: null },
          policylensThreadsByDocId: nextMap,
        };
      }
      return {
        [persona]: { ...state[persona], messages: [], lastError: null },
      };
    }),

  purgePersonaHistory: (persona) =>
    set((state) => {
      if (persona === "policylens_ai") {
        return {
          [persona]: { ...state[persona], messages: [], lastError: null },
          policylensThreadsByDocId: {},
        };
      }
      return {
        [persona]: { ...state[persona], messages: [], lastError: null },
      };
    }),

  resetAllAssistants: () =>
    set({
      navisure_ai: createEmptyThread(true),
      policylens_ai: createEmptyThread(true),
      activePolicyLensDocId: null,
      policylensThreadsByDocId: {},
      pendingNavisurePrompt: null,
    }),
}));
