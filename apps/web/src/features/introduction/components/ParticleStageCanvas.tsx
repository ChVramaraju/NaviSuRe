"use client";

import { Canvas } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import type { IntroSceneId } from "../engine/introTimeline";
import { selectParticleBudget, type BakedParticleTargets } from "../engine/targetSampler";
import { ParticleSwarmMesh } from "./ParticleSwarmMesh";

const SCENE_LABELS: Record<IntroSceneId, string> = {
  1: "Emergence — Individual Horizons",
  2: "Connection — Family & Financial Responsibilities",
  3: "Protection & Guidance — Ascending Trajectory",
  4: "Convergence — Aligning Toward Assurance",
  5: "Assembly — Forming NaviSuRe",
  6: "NaviSuRe — Navigation + Assurance",
  7: "Entering NaviSuRe",
};

export interface ParticleStageCanvasProps {
  seekSeconds?: number | null;
  onComplete: () => void;
  onWebGLContextLost: () => void;
}

export default function ParticleStageCanvas({
  seekSeconds = null,
  onComplete,
  onWebGLContextLost,
}: ParticleStageCanvasProps) {
  const [bakedTargets, setBakedTargets] = useState<BakedParticleTargets | null>(null);
  const [scene, setScene] = useState<IntroSceneId>(1);
  const [particleBudget] = useState(() =>
    typeof window !== "undefined"
      ? selectParticleBudget(window.innerWidth, navigator.hardwareConcurrency || 4)
      : 15000,
  );

  const skipRequestedRef = useRef(false);
  const backdropRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/branding/logo-particle-targets.json", { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load particle targets: ${res.status}`);
        return res.json() as Promise<BakedParticleTargets>;
      })
      .then((json) => setBakedTargets(json))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        onWebGLContextLost();
      });

    return () => controller.abort();
  }, [onWebGLContextLost]);

  const handleSkip = () => {
    skipRequestedRef.current = true;
    onComplete();
  };

  return (
    <div
      ref={backdropRef}
      role="region"
      aria-label="NaviSuRe cinematic brand introduction"
      data-scene={scene}
      data-stage-mode="particle-only"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#171213] text-[#F7F1EB]"
    >
      {/* WebGL 3D Particle Stage — Particle-only composition across all scenes */}
      <div className="absolute inset-0">
        {bakedTargets ? (
          <Canvas
            frameloop={seekSeconds !== null ? "demand" : "always"}
            dpr={[1, 2]}
            camera={{ position: [0, 0, 4.4], fov: 42 }}
            gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
          >
            <ParticleSwarmMesh
              bakedTargets={bakedTargets}
              particleBudget={particleBudget}
              seekSeconds={seekSeconds}
              skipRequestedRef={skipRequestedRef}
              backdropRef={backdropRef}
              onSceneChange={setScene}
              onComplete={onComplete}
              onWebGLContextLost={onWebGLContextLost}
            />
          </Canvas>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-[#D3C3BE]">
            Initializing cinematic experience...
          </div>
        )}
      </div>

      {/* Accessible Top Controls & Storyboard Caption */}
      <div className="pointer-events-none relative z-10 flex h-full w-full max-w-7xl flex-col justify-between p-4 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <p
            aria-live="polite"
            data-testid="intro-scene-caption"
            className="rounded-full border border-[#866F74] bg-[#211A1C]/90 px-3 py-1 text-xs font-medium text-[#D8B991]"
          >
            {SCENE_LABELS[scene]}
          </p>
          <button
            type="button"
            onClick={handleSkip}
            className="pointer-events-auto rounded-lg border border-[#866F74] bg-[#211A1C] px-4 py-2 text-xs font-semibold text-[#F7F1EB] transition-colors hover:bg-[#33282B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C8A3]"
          >
            Skip Intro
          </button>
        </div>

        <p className="sr-only">
          NaviSuRe — A platform that guides people towards suitable life protection and more
          confident decisions.
        </p>
      </div>
    </div>
  );
}
