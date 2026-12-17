"use client";

import { Canvas } from "@react-three/fiber";
import { useReducedMotion } from "motion/react";
import { useEffect, useState, type RefObject } from "react";
import {
  detectWebGLCapability,
  getLoginParticleBudget,
} from "../engine/loginParticleField";
import { LoginParticleMesh } from "./LoginParticleMesh";

export interface LoginParticleOverlayProps {
  pointerRef: RefObject<{ x: number; y: number }>;
}

const STATIC_GLOW_NODES = [
  { left: "30%", top: "37%", delay: "0s" },
  { left: "26%", top: "60%", delay: "0.7s" },
  { left: "50%", top: "39%", delay: "1.2s" },
  { left: "70%", top: "31%", delay: "1.7s" },
  { left: "75%", top: "55%", delay: "2.2s" },
  { left: "60%", top: "52%", delay: "0.4s" },
] as const;

export function LoginParticleOverlay({ pointerRef }: LoginParticleOverlayProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [webglLost, setWebglLost] = useState(false);
  const [webglReady] = useState(() => detectWebGLCapability().supported);
  const [pageVisible, setPageVisible] = useState(() =>
    typeof document === "undefined" ? true : !document.hidden,
  );
  const [particleBudget, setParticleBudget] = useState(() =>
    getLoginParticleBudget(typeof window === "undefined" ? 1280 : window.innerWidth),
  );

  useEffect(() => {
    const handleVisibility = () => setPageVisible(!document.hidden);
    const handleResize = () => setParticleBudget(getLoginParticleBudget(window.innerWidth));
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  if (prefersReducedMotion) {
    return (
      <div
        aria-hidden="true"
        data-testid="login-particle-overlay"
        data-login-particle-mode="reduced"
        className="pointer-events-none absolute inset-0"
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_60%_52%,rgba(216,185,145,0.16),transparent_42%),radial-gradient(circle_at_50%_40%,rgba(247,241,235,0.08),transparent_56%)]" />
      </div>
    );
  }

  if (!webglReady || webglLost) {
    return (
      <div
        aria-hidden="true"
        data-testid="login-particle-overlay"
        data-login-particle-mode="fallback"
        className="pointer-events-none absolute inset-0"
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_60%_52%,rgba(216,185,145,0.18),transparent_44%)]" />
        {STATIC_GLOW_NODES.map((node) => (
          <span
            key={`${node.left}-${node.top}`}
            style={{ left: node.left, top: node.top }}
            className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F6DFBC]/65 shadow-[0_0_12px_rgba(216,185,145,0.65)]"
          />
        ))}
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      data-testid="login-particle-overlay"
      data-login-particle-mode="webgl"
      className="pointer-events-none absolute inset-0"
    >
      <Canvas
        orthographic
        dpr={[1, 2]}
        frameloop={pageVisible ? "always" : "never"}
        camera={{ left: 0, right: 1, top: 1, bottom: 0, near: -2, far: 4, position: [0, 0, 2] }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        className="h-full w-full"
      >
        <LoginParticleMesh
          particleBudget={particleBudget}
          pointerRef={pointerRef}
          onWebGLContextLost={() => setWebglLost(true)}
        />
      </Canvas>
    </div>
  );
}
