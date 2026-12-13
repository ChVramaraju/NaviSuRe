"use client";

import { create } from "zustand";
import type { AssistantConversationMessage } from "@/features/ai-assistant/model/aiAssistantTypes";

export interface UnifiedConversationThread {
  threadId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: AssistantConversationMessage[];
}

export interface AdvisorHandoffBrief {
  summaryText: string;
  includeFinancialSnapshot: boolean;
  includeShortlist: boolean;
  createdAt: string;
}

interface UnifiedAdvisorState {
  threads: UnifiedConversationThread[];
  activeThreadId: string;
  isStreaming: boolean;
  lastError: string | null;
  handoffBrief: AdvisorHandoffBrief | null;

  createThread: (initialTitle?: string) => string;
  selectThread: (threadId: string) => void;
  deleteThread: (threadId: string) => void;
  appendTurn: (
    threadId: string,
    userMessage: AssistantConversationMessage,
    assistantMessage: AssistantConversationMessage,
    suggestedTitle?: string,
  ) => void;
  setStreaming: (streaming: boolean) => void;
  setError: (error: string | null) => void;
  clearActiveThread: () => void;
  setHandoffBrief: (brief: AdvisorHandoffBrief | null) => void;
  purgeOnConsentRevocation: () => void;
  resetUnifiedAdvisor: () => void;
}

function makeInitialThread(index = 1): UnifiedConversationThread {
  const now = new Date().toISOString();
  return {
    threadId: `ua-thread-${Date.now()}-${index}`,
    title: `Advisory Session #${index}`,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

const INITIAL_THREAD: UnifiedConversationThread = {
  threadId: "ua-thread-initial-1",
  title: "Advisory Session #1",
  createdAt: "2026-12-13T09:00:00+05:30",
  updatedAt: "2026-12-13T09:00:00+05:30",
  messages: [],
};

export const useUnifiedAdvisorStore = create<UnifiedAdvisorState>((set, get) => ({
  threads: [INITIAL_THREAD],
  activeThreadId: INITIAL_THREAD.threadId,
  isStreaming: false,
  lastError: null,
  handoffBrief: null,

  createThread: (initialTitle) => {
    const nextNum = get().threads.length + 1;
    const thread = makeInitialThread(nextNum);
    if (initialTitle) thread.title = initialTitle;
    set((state) => ({
      threads: [thread, ...state.threads],
      activeThreadId: thread.threadId,
      lastError: null,
    }));
    return thread.threadId;
  },

  selectThread: (threadId) => set({ activeThreadId: threadId, lastError: null }),

  deleteThread: (threadId) =>
    set((state) => {
      const remaining = state.threads.filter((t) => t.threadId !== threadId);
      if (remaining.length === 0) {
        const fresh = makeInitialThread(1);
        return { threads: [fresh], activeThreadId: fresh.threadId };
      }
      const nextActive =
        state.activeThreadId === threadId ? remaining[0]!.threadId : state.activeThreadId;
      return { threads: remaining, activeThreadId: nextActive };
    }),

  appendTurn: (threadId, userMessage, assistantMessage, suggestedTitle) =>
    set((state) => ({
      threads: state.threads.map((t) => {
        if (t.threadId !== threadId) return t;
        const shouldRetitle = t.messages.length === 0 && Boolean(suggestedTitle);
        return {
          ...t,
          title: shouldRetitle && suggestedTitle ? suggestedTitle : t.title,
          updatedAt: assistantMessage.createdAt,
          messages: [...t.messages, userMessage, assistantMessage],
        };
      }),
      lastError: null,
    })),

  setStreaming: (isStreaming) => set({ isStreaming }),
  setError: (lastError) => set({ lastError }),

  clearActiveThread: () =>
    set((state) => ({
      threads: state.threads.map((t) =>
        t.threadId === state.activeThreadId
          ? { ...t, messages: [], updatedAt: new Date().toISOString() }
          : t,
      ),
      lastError: null,
    })),

  setHandoffBrief: (handoffBrief) => set({ handoffBrief }),

  purgeOnConsentRevocation: () =>
    set(() => {
      const fresh = makeInitialThread(1);
      return {
        threads: [fresh],
        activeThreadId: fresh.threadId,
        isStreaming: false,
        lastError: null,
        handoffBrief: null,
      };
    }),

  resetUnifiedAdvisor: () =>
    set(() => {
      const fresh = makeInitialThread(1);
      return {
        threads: [fresh],
        activeThreadId: fresh.threadId,
        isStreaming: false,
        lastError: null,
        handoffBrief: null,
      };
    }),
}));
