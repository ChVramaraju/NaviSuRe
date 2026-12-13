"use client";

import { useEffect, useRef } from "react";
import { hexToRgba, resolveAmbientPalette } from "@/features/landing/engine/ambientField";

export type ExploreIllustrationKind =
  | "financial-health"
  | "find-insurance"
  | "futureshield"
  | "policylens";

interface LocalSpark {
  t: number;
  x: number;
  y: number;
  speed: number;
  offset: number;
  size: number;
  phase: number;
}

export interface ExploreIllustrationParticlesProps {
  kind: ExploreIllustrationKind;
  testId?: string;
}

/**
 * Samples the winding golden horizon road inside `explore-futureshield.jpg`.
 */
function sampleFutureShieldRoad(t: number): { x: number; y: number } {
  if (t < 0.55) {
    const u = t / 0.55;
    const inv = 1 - u;
    const p0 = { x: 0.49, y: 0.96 };
    const p1 = { x: 0.65, y: 0.72 };
    const p2 = { x: 0.45, y: 0.58 };
    return {
      x: inv * inv * p0.x + 2 * inv * u * p1.x + u * u * p2.x,
      y: inv * inv * p0.y + 2 * inv * u * p1.y + u * u * p2.y,
    };
  }
  const u = (t - 0.55) / 0.45;
  const inv = 1 - u;
  const p0 = { x: 0.45, y: 0.58 };
  const p1 = { x: 0.42, y: 0.49 };
  const p2 = { x: 0.55, y: 0.43 };
  return {
    x: inv * inv * p0.x + 2 * inv * u * p1.x + u * u * p2.x,
    y: inv * inv * p0.y + 2 * inv * u * p1.y + u * u * p2.y,
  };
}

/**
 * Context-aware ambient micro-particles confined strictly inside each Explore
 * NaviSuRe card's 16:9 illustration frame. Never covers card copy.
 */
export function ExploreIllustrationParticles({
  kind,
  testId,
}: ExploreIllustrationParticlesProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    const reducedMql = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = reducedMql.matches;
    let isInViewport = true;
    let palette = resolveAmbientPalette(document.documentElement);
    let rafId = 0;
    let disposed = false;

    const createCardHaloSprite = (hex: string): HTMLCanvasElement | null => {
      const sprite = document.createElement("canvas");
      sprite.width = 32;
      sprite.height = 32;
      const sctx = sprite.getContext("2d");
      if (!sctx) return null;
      const g = sctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, hexToRgba(hex, 0.8));
      g.addColorStop(0.5, hexToRgba(hex, 0.28));
      g.addColorStop(1, hexToRgba(hex, 0));
      sctx.fillStyle = g;
      sctx.fillRect(0, 0, 32, 32);
      return sprite;
    };
    let cardHaloSprite = createCardHaloSprite(palette.mode === "dark" ? "#D8B991" : "#B9833C");

    const sparks: LocalSpark[] = Array.from({ length: 14 }, (_, idx) => ({
      t: (idx / 14 + (idx % 3) * 0.04) % 1,
      x: 0.25 + ((idx * 19) % 52) / 100,
      y: 0.2 + ((idx * 23) % 62) / 100,
      speed: 0.055 + (idx % 4) * 0.015,
      offset: ((idx % 7) - 3) * 3.2,
      size: 0.9 + (idx % 3) * 0.42,
      phase: idx * 0.85,
    }));

    const sizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const visible = rect.width > 0 && rect.height > 0;
      const w = visible ? Math.round(rect.width) : 0;
      const h = visible ? Math.round(rect.height) : 0;
      if (visible) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      return { w, h, dpr, visible };
    };

    let dims = sizeCanvas();
    let last = performance.now();
    let elapsed = 0;

    const drawParticleDot = (
      cx: number,
      cy: number,
      r: number,
      alpha: number,
      _goldHex: string,
      coreHex: string,
    ) => {
      if (!ctx) return;
      if (cardHaloSprite) {
        const span = r * 3;
        ctx.save();
        ctx.globalAlpha = alpha * 0.65;
        ctx.drawImage(cardHaloSprite, cx - span, cy - span, span * 2, span * 2);
        ctx.restore();
      }

      ctx.fillStyle = hexToRgba(coreHex, alpha);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawFrame = (now: number) => {
      if (disposed || !ctx) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;

      if (!dims.visible || !isInViewport) {
        if (!reduced) rafId = window.requestAnimationFrame(drawFrame);
        return;
      }

      if (!reduced && !document.hidden) {
        elapsed += dt;
      }

      const { w, h, dpr } = dims;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const isDark = palette.mode === "dark";
      const goldHex = isDark ? "#D8B991" : "#B9833C";
      const coreHex = isDark ? "#FFFDFB" : "#C9964E";

      if (kind === "financial-health") {
        // Gentle upward champagne particles & occasional glints around ascending bars (x: 0.36..0.66)
        const chartPeaks = [
          { x: 0.47, y: 0.45 },
          { x: 0.56, y: 0.41 },
          { x: 0.63, y: 0.37 },
        ];
        for (let i = 0; i < chartPeaks.length; i++) {
          const pk = chartPeaks[i]!;
          const glint = Math.max(0, Math.sin(elapsed * 1.1 + i * 2.1));
          const rad = w * 0.085;
          const glow = ctx.createRadialGradient(pk.x * w, pk.y * h, 1, pk.x * w, pk.y * h, rad);
          glow.addColorStop(0, hexToRgba("#FFFDFB", 0.16 * glint));
          glow.addColorStop(0.5, hexToRgba(goldHex, 0.11 * glint));
          glow.addColorStop(1, hexToRgba(goldHex, 0));
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(pk.x * w, pk.y * h, rad, 0, Math.PI * 2);
          ctx.fill();
        }

        for (let idx = 0; idx < 12; idx++) {
          const sp = sparks[idx]!;
          if (!reduced && !document.hidden) {
            sp.y -= sp.speed * 0.85 * dt;
            if (sp.y < 0.16) sp.y = 0.72;
          }
          const px = (0.37 + ((idx * 17) % 30) / 100) * w + Math.sin(elapsed * 1.1 + sp.phase) * 3;
          const py = sp.y * h;
          const fade = Math.sin(((0.72 - sp.y) / 0.56) * Math.PI);
          const alpha = Math.max(0, fade) * (0.28 + 0.25 * Math.sin(elapsed * 1.8 + sp.phase));
          drawParticleDot(px, py, sp.size, alpha, goldHex, coreHex);
        }
      } else if (kind === "find-insurance") {
        // Protective shelter glow & slow curved umbrella halo particles
        const breath = 0.72 + Math.sin(elapsed * 1.05) * 0.24;
        const glow = ctx.createRadialGradient(w * 0.5, h * 0.44, 4, w * 0.5, h * 0.44, w * 0.24);
        glow.addColorStop(0, hexToRgba("#FFFDFB", (isDark ? 0.14 : 0.18) * breath));
        glow.addColorStop(0.55, hexToRgba(goldHex, 0.12 * breath));
        glow.addColorStop(1, hexToRgba(goldHex, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.44, w * 0.24, 0, Math.PI * 2);
        ctx.fill();

        for (let idx = 0; idx < 11; idx++) {
          const sp = sparks[idx]!;
          if (!reduced && !document.hidden) {
            sp.t = (sp.t + sp.speed * 0.42 * dt) % 1;
          }
          const arcAngle = Math.PI + (sp.t * 0.9 + 0.05) * Math.PI;
          const arcRx = w * 0.22 + (idx % 3) * 4;
          const arcRy = h * 0.24 + (idx % 2) * 5;
          const px = w * 0.5 + Math.cos(arcAngle) * arcRx;
          const py = h * 0.38 + Math.sin(arcAngle) * arcRy;
          const edgeFade = Math.sin(sp.t * Math.PI);
          const alpha = Math.max(0, edgeFade) * (0.26 + 0.26 * Math.sin(elapsed * 1.6 + sp.phase));
          drawParticleDot(px, py, sp.size * 0.95, alpha, goldHex, coreHex);
        }
      } else if (kind === "futureshield") {
        // Subtle sunrise horizon breath & luminous particles travelling along the winding road
        const sunPulse = 0.72 + Math.sin(elapsed * 1.15) * 0.24;
        const sunGlow = ctx.createRadialGradient(
          w * 0.51,
          h * 0.29,
          2,
          w * 0.51,
          h * 0.29,
          w * 0.19,
        );
        sunGlow.addColorStop(0, hexToRgba("#FFFDFB", 0.22 * sunPulse));
        sunGlow.addColorStop(0.5, hexToRgba(goldHex, 0.14 * sunPulse));
        sunGlow.addColorStop(1, hexToRgba(goldHex, 0));
        ctx.fillStyle = sunGlow;
        ctx.beginPath();
        ctx.arc(w * 0.51, h * 0.29, w * 0.19, 0, Math.PI * 2);
        ctx.fill();

        for (const sp of sparks) {
          if (!reduced && !document.hidden) {
            sp.t = (sp.t + sp.speed * dt) % 1;
          }
          const pt = sampleFutureShieldRoad(sp.t);
          const perspective = 1 - sp.t * 0.68;
          const px = pt.x * w + sp.offset * perspective;
          const py = pt.y * h;
          const alpha =
            Math.max(0, Math.sin(sp.t * Math.PI)) *
            (0.32 + 0.34 * Math.sin(elapsed * 2.0 + sp.phase));
          drawParticleDot(px, py, sp.size * (0.65 + perspective * 0.45), alpha, goldHex, "#FFFDFB");
        }
      } else if (kind === "policylens") {
        // Gentle optical inspection shimmer across the magnifying lens + warm edge specks
        const scanOffset = Math.sin(elapsed * 0.85) * (w * 0.028);
        const lensX = w * 0.56 + scanOffset;
        const lensY = h * 0.46 - scanOffset * 0.4;
        const lensGlow = ctx.createRadialGradient(lensX, lensY, 2, lensX, lensY, w * 0.14);
        lensGlow.addColorStop(0, hexToRgba("#FFFDFB", isDark ? 0.18 : 0.22));
        lensGlow.addColorStop(0.5, hexToRgba(goldHex, 0.14));
        lensGlow.addColorStop(1, hexToRgba(goldHex, 0));
        ctx.fillStyle = lensGlow;
        ctx.beginPath();
        ctx.arc(lensX, lensY, w * 0.14, 0, Math.PI * 2);
        ctx.fill();

        for (let idx = 0; idx < 10; idx++) {
          const sp = sparks[idx]!;
          if (!reduced && !document.hidden) {
            sp.t = (sp.t + sp.speed * 0.38 * dt) % 1;
          }
          const theta = sp.t * Math.PI * 2 + sp.phase;
          const radius = w * (0.09 + (idx % 3) * 0.045);
          const px = w * 0.52 + Math.cos(theta) * radius;
          const py = h * 0.48 + Math.sin(theta) * (h * 0.2 + (idx % 2) * 8);
          const alpha = 0.2 + 0.25 * Math.sin(elapsed * 1.4 + sp.phase);
          drawParticleDot(px, py, sp.size * 0.9, Math.max(0.05, alpha), goldHex, coreHex);
        }
      }

      if (!reduced) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const handleResize = () => {
      dims = sizeCanvas();
      if (reduced) drawFrame(performance.now());
    };

    const handleMotionChange = () => {
      reduced = reducedMql.matches;
      window.cancelAnimationFrame(rafId);
      drawFrame(performance.now());
    };

    const themeObserver = new MutationObserver(() => {
      palette = resolveAmbientPalette(document.documentElement);
      cardHaloSprite = createCardHaloSprite(palette.mode === "dark" ? "#D8B991" : "#B9833C");
      if (reduced) drawFrame(performance.now());
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });

    const intersectionObserver =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver((entries) => {
            isInViewport = entries[0]?.isIntersecting ?? true;
          })
        : null;
    intersectionObserver?.observe(canvas);

    window.addEventListener("resize", handleResize);
    reducedMql.addEventListener("change", handleMotionChange);
    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      reducedMql.removeEventListener("change", handleMotionChange);
      intersectionObserver?.disconnect();
      themeObserver.disconnect();
    };
  }, [kind]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid={testId ?? `explore-particles-${kind}`}
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
