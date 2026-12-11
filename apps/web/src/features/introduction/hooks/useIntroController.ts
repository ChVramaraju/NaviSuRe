"use client";

import { useCallback, useEffect, useState } from "react";

export const INTRO_SESSION_STORAGE_KEY = "nsr_intro_seen_v1";

export type IntroMode = "checking" | "playing" | "reduced_motion" | "webgl_fallback" | "completed";

export function detectWebGLSupport(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl") || canvas.getContext("experimental-webgl")),
    );
  } catch {
    return false;
  }
}

export function resolveInitialIntroMode(options: {
  forceReplay: boolean;
  alreadySeen: boolean;
  prefersReducedMotion: boolean;
  hasWebGL: boolean;
}): IntroMode {
  if (!options.forceReplay && options.alreadySeen) {
    return "completed";
  }
  if (options.prefersReducedMotion) {
    return "reduced_motion";
  }
  if (!options.hasWebGL) {
    return "webgl_fallback";
  }
  return "playing";
}

export function useIntroController(forceReplayParam = false) {
  const [mode, setMode] = useState<IntroMode>("checking");

  useEffect(() => {
    const alreadySeen = (() => {
      try {
        return sessionStorage.getItem(INTRO_SESSION_STORAGE_KEY) === "true";
      } catch {
        return false;
      }
    })();

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hasWebGL = detectWebGLSupport();

    // eslint-disable-next-line react-hooks/set-state-in-effect -- Client capability resolution on mount (sessionStorage + WebGL + reduced-motion)
    setMode(
      resolveInitialIntroMode({
        forceReplay: forceReplayParam,
        alreadySeen,
        prefersReducedMotion,
        hasWebGL,
      }),
    );
  }, [forceReplayParam]);

  const markSeenAndComplete = useCallback(() => {
    try {
      sessionStorage.setItem(INTRO_SESSION_STORAGE_KEY, "true");
    } catch {
      // Ignore restricted storage contexts
    }
    setMode("completed");
  }, []);

  const replayIntro = useCallback(() => {
    try {
      sessionStorage.removeItem(INTRO_SESSION_STORAGE_KEY);
    } catch {
      // Ignore
    }
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) {
      setMode("reduced_motion");
      return;
    }
    setMode(detectWebGLSupport() ? "playing" : "webgl_fallback");
  }, []);

  return {
    mode,
    markSeenAndComplete,
    replayIntro,
  };
}
