"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useState, type ReactNode } from "react";
import { useIntroController } from "../hooks/useIntroController";
import { IntroReducedMotion } from "./IntroReducedMotion";

const LazyParticleStageCanvas = dynamic(() => import("./ParticleStageCanvas"), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#171213] text-xs text-[#D3C3BE]">
      Loading NaviSuRe experience...
    </div>
  ),
});

function IntroGateInner({ children }: { children: ReactNode }) {
  const searchParams = useSearchParams();
  const forceReplay = searchParams.get("intro") === "replay";
  const seekParam = searchParams.get("introSeek");
  const parsedSeek =
    seekParam !== null && seekParam !== "" && Number.isFinite(Number(seekParam))
      ? Number(seekParam)
      : null;

  const { mode, markSeenAndComplete, replayIntro } = useIntroController(
    forceReplay || parsedSeek !== null,
  );
  const [webglLost, setWebglLost] = useState(false);

  const handleWebGLFallback = useCallback(() => {
    setWebglLost(true);
  }, []);

  const showPlaying = mode === "playing" && !webglLost;
  const showFallback =
    mode === "reduced_motion" || mode === "webgl_fallback" || (mode === "playing" && webglLost);

  return (
    <>
      {showPlaying ? (
        <LazyParticleStageCanvas
          seekSeconds={parsedSeek}
          onComplete={markSeenAndComplete}
          onWebGLContextLost={handleWebGLFallback}
        />
      ) : null}

      {showFallback ? (
        <IntroReducedMotion
          reason={mode === "reduced_motion" ? "reduced_motion" : "webgl_fallback"}
          onContinue={markSeenAndComplete}
        />
      ) : null}

      <div aria-hidden={showPlaying || showFallback ? true : undefined}>
        <div className="mx-auto mb-4 flex max-w-3xl justify-end">
          <button
            type="button"
            onClick={() => {
              setWebglLost(false);
              replayIntro();
            }}
            className="rounded-lg border border-border-interactive bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:bg-elevated"
          >
            Replay Intro
          </button>
        </div>
        {children}
      </div>
    </>
  );
}

export function IntroGate({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<>{children}</>}>
      <IntroGateInner>{children}</IntroGateInner>
    </Suspense>
  );
}
