"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { IntroAnimationState, IntroSceneId } from "../engine/introTimeline";

export interface RevealRect {
  leftPx: number;
  topPx: number;
  widthPx: number;
  heightPx: number;
  artworkWidthPx: number;
  artworkHeightPx: number;
  targetScale: number;
  targetOffsetX: number;
  targetOffsetY: number;
}

export function computeRevealRect(
  viewportWidth: number,
  viewportHeight: number,
  contentHalfW: number,
  contentHalfH: number,
): RevealRect {
  const safeW = Math.max(320, viewportWidth || 1440);
  const safeH = Math.max(320, viewportHeight || 900);
  const safeHalfW = Math.max(0.25, contentHalfW || 1.039);
  const safeHalfH = Math.max(0.25, contentHalfH || 0.853);

  // Tight borderless aspect ratio matching baked NSR + NaviSuRe + Tagline bounds (no white card frame)
  const lockupAspect = safeHalfW / safeHalfH;
  const maxW = safeW < 768 ? safeW * 0.90 : Math.min(safeW * 0.86, 880);
  const maxH = safeH * 0.80;

  let heightPx = maxH;
  let widthPx = heightPx * lockupAspect;
  if (widthPx > maxW) {
    widthPx = maxW;
    heightPx = widthPx / lockupAspect;
  }

  // Match ParticleSwarmMesh camera (z = 4.4, fov = 42deg) projection scale 1:1 with borderless lockup
  const worldVisibleH = 2 * 4.4 * Math.tan((42 * Math.PI) / 360);
  const pxPerWorld = safeH / worldVisibleH;
  const targetScale = Math.min(
    heightPx / pxPerWorld / (safeHalfH * 2),
    widthPx / pxPerWorld / (safeHalfW * 2),
  );

  return {
    leftPx: (safeW - widthPx) / 2,
    topPx: (safeH - heightPx) / 2,
    widthPx,
    heightPx,
    artworkWidthPx: widthPx,
    artworkHeightPx: heightPx,
    targetScale,
    targetOffsetX: 0,
    targetOffsetY: 0,
  };
}

export interface BrandRevealOverlayProps {
  stateRef: RefObject<IntroAnimationState>;
  activeScene: IntroSceneId;
  seekSeconds: number | null;
  contentHalfW: number;
  contentHalfH: number;
}

export function BrandRevealOverlay({
  stateRef,
  activeScene,
  seekSeconds,
  contentHalfW,
  contentHalfH,
}: BrandRevealOverlayProps) {
  const [rect, setRect] = useState<RevealRect>(() =>
    computeRevealRect(1440, 900, contentHalfW, contentHalfH),
  );
  const sweepRef = useRef<HTMLDivElement | null>(null);
  const plaqueRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const syncRect = () => {
      setRect(computeRevealRect(window.innerWidth, window.innerHeight, contentHalfW, contentHalfH));
    };
    syncRect();
    window.addEventListener("resize", syncRect, { passive: true });
    return () => window.removeEventListener("resize", syncRect);
  }, [contentHalfW, contentHalfH]);

  useEffect(() => {
    const applyState = () => {
      const s = stateRef.current;
      if (sweepRef.current) {
        const sweepOpacity = s.revealSweep * (1 - Math.min(1, s.revealOpacity * 1.15)) * (1 - s.scatter);
        const scaleX = 0.08 + 0.92 * s.revealSweep;
        sweepRef.current.style.opacity = String(Math.max(0, sweepOpacity));
        sweepRef.current.style.transform = `scaleX(${scaleX.toFixed(4)})`;
      }
      if (plaqueRef.current) {
        const op = Math.max(0, Math.min(1, s.revealOpacity)) * (1 - Math.min(1, s.scatter));
        const sc = 0.992 + 0.008 * s.revealOpacity + 0.04 * s.scatter;
        plaqueRef.current.style.opacity = String(op);
        plaqueRef.current.style.transform = `scale(${sc.toFixed(4)})`;
      }
    };

    applyState();
    if (typeof seekSeconds === "number" && Number.isFinite(seekSeconds)) {
      const id1 = window.setTimeout(applyState, 60);
      const id2 = window.setTimeout(applyState, 250);
      const id3 = window.setTimeout(applyState, 600);
      return () => {
        window.clearTimeout(id1);
        window.clearTimeout(id2);
        window.clearTimeout(id3);
      };
    }

    let rafId = 0;
    const tick = () => {
      applyState();
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [stateRef, activeScene, seekSeconds, rect]);

  const emblemImgHeightPx = rect.heightPx * 0.69;
  const wordmarkWidthPx = rect.widthPx * 0.94;
  const taglineFontPx = Math.max(10.5, Math.min(22, Math.round(rect.widthPx * 0.0255)));

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[5] select-none overflow-hidden"
    >
      {/* Champagne Gold directional illumination sweep during particle-to-brand conversion */}
      <div
        ref={sweepRef}
        style={{
          position: "fixed",
          left: `${rect.leftPx + rect.widthPx * 0.04}px`,
          top: `${rect.topPx + rect.heightPx * 0.72}px`,
          width: `${rect.widthPx * 0.92}px`,
          height: "2px",
          opacity: 0,
          transform: "scaleX(0.08)",
          background:
            "linear-gradient(90deg, transparent 0%, rgba(216, 185, 145, 0.92) 30%, rgba(247, 241, 235, 0.98) 50%, rgba(216, 185, 145, 0.92) 70%, transparent 100%)",
          boxShadow: "0 0 18px rgba(216, 185, 145, 0.65)",
        }}
      />

      {/* Borderless Transparent Official NaviSuRe Logo, Wordmark & Tagline (zero card box, zero white background) */}
      <div
        ref={plaqueRef}
        data-testid="brand-reveal-overlay"
        style={{
          position: "fixed",
          left: `${rect.leftPx}px`,
          top: `${rect.topPx}px`,
          width: `${rect.widthPx}px`,
          height: `${rect.heightPx}px`,
          opacity: 0,
          transform: "scale(0.992)",
          transformOrigin: "center center",
        }}
        className="flex flex-col items-center justify-center bg-transparent"
      >
        {/* Subtle cardless radial atmospheric glow lifting emblem & typography off #171213 stage */}
        <div
          className="pointer-events-none absolute -inset-x-10 -inset-y-6 rounded-full blur-3xl"
          style={{
            background:
              "radial-gradient(ellipse at center, rgba(216, 185, 145, 0.14) 0%, rgba(128, 97, 124, 0.10) 42%, transparent 72%)",
          }}
        />

        {/* 1. Theme-Harmonized Transparent Official NSR Shield Emblem for Dark Cosmic Stage */}
        {/* eslint-disable-next-line @next/next/no-img-element -- Theme-matched transparent RGBA emblem aligned directly over particle stage */}
        <img
          src="/branding/nsr-emblem-intro.png"
          data-testid="brand-reveal-emblem"
          alt=""
          width={1536}
          height={1024}
          decoding="async"
          style={{
            height: `${emblemImgHeightPx}px`,
            width: "auto",
            marginTop: `${-rect.heightPx * 0.04}px`,
            filter:
              "drop-shadow(0 0 26px rgba(216, 185, 145, 0.24)) drop-shadow(0 12px 32px rgba(158, 86, 106, 0.26))",
          }}
          className="relative max-w-none object-contain"
        />

        {/* 2. Theme-Harmonized Borderless NaviSuRe Wordmark + Paper Plane Dot */}
        {/* eslint-disable-next-line @next/next/no-img-element -- Clean RGBA wordmark harmonized to Burgundy/Plum/Champagne-Gold palette */}
        <img
          src="/branding/navisure-wordmark-dark.png"
          data-testid="brand-reveal-image"
          alt="NaviSuRe — A platform that guides people towards suitable life protection and more confident decisions."
          width={1051}
          height={194}
          decoding="async"
          style={{
            width: `${wordmarkWidthPx}px`,
            height: "auto",
            marginTop: `${rect.heightPx * 0.008}px`,
            filter:
              "drop-shadow(0 0 22px rgba(216, 185, 145, 0.24)) drop-shadow(0 6px 18px rgba(113, 59, 74, 0.30))",
          }}
          className="relative object-contain"
        />

        {/* 3. Flanking Champagne Gold Rules + Crisp Warm Ivory Tagline */}
        <div
          style={{
            width: `${rect.widthPx * 0.96}px`,
            marginTop: `${rect.heightPx * 0.022}px`,
          }}
          className="relative flex items-center justify-center gap-2.5 sm:gap-4"
        >
          <span
            aria-hidden="true"
            className="h-[1.5px] flex-1 max-w-[84px]"
            style={{
              background: "linear-gradient(90deg, transparent 0%, #D8B991 100%)",
            }}
          />
          <p
            style={{ fontSize: `${taglineFontPx}px`, lineHeight: 1.3 }}
            className="text-center font-medium tracking-[0.01em] text-[#F7F1EB]"
          >
            A platform that guides people towards suitable
            <br />
            life protection and more confident decisions.
          </p>
          <span
            aria-hidden="true"
            className="h-[1.5px] flex-1 max-w-[84px]"
            style={{
              background: "linear-gradient(90deg, #D8B991 0%, transparent 100%)",
            }}
          />
        </div>
      </div>
    </div>
  );
}
