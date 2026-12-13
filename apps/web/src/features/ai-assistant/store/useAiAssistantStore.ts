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
  pendingNavisurePrompt: string | null;

  setPanelOpen: (persona: AssistantPersonaId, open: boolean) => void;
  setMobileSheetOpen: (persona: AssistantPersonaId, open: boolean) => void;
  setPendingNavisurePrompt: (prompt: string | null) => void;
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

  appendUserAndAssistantMessages: (persona, userMessage, assistantMessage) =>
    set((state) => ({
      [persona]: {
        ...state[persona],
        lastError: null,
        messages: [...state[persona].messages, userMessage, assistantMessage],
      },
    })),

  setThreadError: (persona, error) =>
    set((state) => ({
      [persona]: { ...state[persona], lastError: error },
    })),

  clearConversation: (persona) =>
    set((state) => ({
      [persona]: { ...state[persona], messages: [], lastError: null },
    })),

  purgePersonaHistory: (persona) =>
    set((state) => ({
      [persona]: { ...state[persona], messages: [], lastError: null },
    })),

  resetAllAssistants: () =>
    set({
      navisure_ai: createEmptyThread(true),
      policylens_ai: createEmptyThread(true),
      pendingNavisurePrompt: null,
    }),
}));
