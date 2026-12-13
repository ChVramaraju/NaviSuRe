"use client";

import { create } from "zustand";
import type { MicrophonePermissionState, VoiceOrbState } from "@/features/ai-assistant/model/aiAssistantTypes";

export interface VoiceSessionLogItem {
  sessionId: string;
  startedAt: string;
  mode: "browser_web_speech_preview";
  transcript: string;
  assistantReply: string;
  status: "completed_preview" | "interrupted" | "permission_denied";
}

interface VoiceSessionsState {
  orbState: VoiceOrbState;
  micPermission: MicrophonePermissionState;
  handsFree: boolean;
  muted: boolean;
  sessionHistory: VoiceSessionLogItem[];
  lastStatusNote: string | null;

  setOrbState: (state: VoiceOrbState) => void;
  setMicPermission: (perm: MicrophonePermissionState) => void;
  setHandsFree: (handsFree: boolean) => void;
  setMuted: (muted: boolean) => void;
  setLastStatusNote: (note: string | null) => void;
  appendSessionLog: (entry: VoiceSessionLogItem) => void;
  purgeVoiceHistory: () => void;
  resetVoiceSessions: () => void;
}

export const useVoiceSessionsStore = create<VoiceSessionsState>((set) => ({
  orbState: "idle",
  micPermission: "prompt",
  handsFree: false,
  muted: false,
  sessionHistory: [],
  lastStatusNote: null,

  setOrbState: (orbState) => set({ orbState }),
  setMicPermission: (micPermission) => set({ micPermission }),
  setHandsFree: (handsFree) => set({ handsFree }),
  setMuted: (muted) => set({ muted }),
  setLastStatusNote: (lastStatusNote) => set({ lastStatusNote }),
  appendSessionLog: (entry) =>
    set((state) => ({ sessionHistory: [entry, ...state.sessionHistory] })),
  purgeVoiceHistory: () => set({ sessionHistory: [], lastStatusNote: null, orbState: "idle" }),
  resetVoiceSessions: () =>
    set({
      orbState: "idle",
      micPermission: "prompt",
      handsFree: false,
      muted: false,
      sessionHistory: [],
      lastStatusNote: null,
    }),
}));
