"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { SupportedLocale } from "@navisure/shared-config";
import type { ThemePreference } from "@navisure/shared-types";

interface UiState {
  theme: ThemePreference;
  locale: SupportedLocale;
  mobileNavOpen: boolean;
  voiceAutoSpeak: boolean;
  voiceHandsFree: boolean;
  setTheme: (theme: ThemePreference) => void;
  setLocale: (locale: SupportedLocale) => void;
  setMobileNavOpen: (open: boolean) => void;
  setVoiceAutoSpeak: (enabled: boolean) => void;
  setVoiceHandsFree: (enabled: boolean) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      theme: "system",
      locale: "en",
      mobileNavOpen: false,
      voiceAutoSpeak: true,
      voiceHandsFree: false,
      setTheme: (theme) => set({ theme }),
      setLocale: (locale) => set({ locale }),
      setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
      setVoiceAutoSpeak: (voiceAutoSpeak) => set({ voiceAutoSpeak }),
      setVoiceHandsFree: (voiceHandsFree) => set({ voiceHandsFree }),
    }),
    {
      name: "nsr-ui-preferences",
      partialize: (state) => ({ theme: state.theme, locale: state.locale }),
    },
  ),
);
