"use client";

import { useEffect, useRef } from "react";
import { hexToRgba, resolveAmbientPalette } from "@/features/landing/engine/ambientField";

interface WorkspaceParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alphaBase: number;
  twinklePhase: number;
  twinkleSpeed: number;
  driftPhase: number;
  tier: "foreground" | "midground";
  tone: "gold" | "plum" | "cream";
  glint: boolean;
}

interface GoldenLightTrail {
  yRatio: number;
  amplitude: number;
  freq: number;
  phase: number;
  speed: number;
  width: number;
  alphaScale: number;
}

function seededUnit(index: number, salt: number): number {
  const n = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

function createHaloSprite(hex: string): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const sprite = document.createElement("canvas");
  sprite.width = 64;
  sprite.height = 64;
  const sctx = sprite.getContext("2d");
  if (!sctx) return null;
  const g = sctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, hexToRgba(hex, 0.85));
  g.addColorStop(0.42, hexToRgba(hex, 0.34));
  g.addColorStop(1, hexToRgba(hex, 0));
  sctx.fillStyle = g;
  sctx.fillRect(0, 0, 64, 64);
  return sprite;
}

/**
 * Coordinated multi-layer workspace ambient atmosphere shared across the entire
 * customer workspace canvas (header, hero surroundings, snapshot, Explore cards,
 * secondary strip, and footer) behind all interactive z-10 content.
 */
export function WorkspaceAmbientParticlesCanvas() {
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
    let palette = resolveAmbientPalette(document.documentElement);
    let rafId = 0;
    let disposed = false;

    let isDark = palette.mode === "dark";
    let goldHaloSprite = createHaloSprite(isDark ? "#D8B991" : "#D49B4B");
    let plumHaloSprite = createHaloSprite(isDark ? "#9E566A" : "#80617C");

    const createParticles = (widthPx: number): WorkspaceParticle[] => {
      const count = widthPx < 768 ? 36 : 64;
      return Array.from({ length: count }, (_, idx) => {
        const r1 = seededUnit(idx + 3, 1);
        const r2 = seededUnit(idx + 3, 2);
        const r3 = seededUnit(idx + 3, 3);
        const r4 = seededUnit(idx + 3, 4);
        const isForeground = idx % 5 === 0;
        const tone: WorkspaceParticle["tone"] =
          idx % 8 === 0 ? "plum" : idx % 3 === 0 ? "cream" : "gold";

        return {
          x: 0.02 + r1 * 0.96,
          y: 0.02 + r2 * 0.96,
          vx: (r3 - 0.5) * (isForeground ? 0.0042 : 0.0032),
          vy: (isForeground ? -0.0028 : -0.0018) - r4 * 0.0026,
          radius: isForeground ? 2.0 + (idx % 3) * 0.55 : 1.0 + (idx % 3) * 0.38,
          alphaBase: isForeground ? 0.44 + (idx % 3) * 0.1 : 0.24 + (idx % 4) * 0.06,
          twinklePhase: r1 * Math.PI * 2,
          twinkleSpeed: 0.55 + r2 * 0.75,
          driftPhase: r3 * Math.PI * 2,
          tier: isForeground ? "foreground" : "midground",
          tone,
          glint: idx % 5 === 0,
        };
      });
    };

    const trails: GoldenLightTrail[] = [
      { yRatio: 0.11, amplitude: 22, freq: 1.9, phase: 0.2, speed: 0.24, width: 1.4, alphaScale: 1.0 },
      { yRatio: 0.39, amplitude: 28, freq: 1.5, phase: 1.8, speed: 0.19, width: 1.6, alphaScale: 0.92 },
      { yRatio: 0.66, amplitude: 26, freq: 2.1, phase: 3.1, speed: 0.22, width: 1.5, alphaScale: 0.96 },
      { yRatio: 0.89, amplitude: 18, freq: 1.7, phase: 4.5, speed: 0.17, width: 1.25, alphaScale: 0.85 },
    ];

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
    let particles = createParticles(dims.w || 1280);
    let last = performance.now();
    let elapsed = 0;

    const drawFrame = (now: number) => {
      if (disposed || !ctx) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;

      if (!dims.visible) {
        if (!reduced) rafId = window.requestAnimationFrame(drawFrame);
        return;
      }

      if (!reduced && !document.hidden) {
        elapsed += dt;
      }

      const { w, h, dpr } = dims;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      isDark = palette.mode === "dark";
      const goldHaloHex = isDark ? "#D8B991" : "#D49B4B";
      const goldCoreHex = isDark ? "#FFF4DC" : "#A66D22";
      const dustGoldHex = isDark ? "#D8B991" : "#B67D33";
      const plumHex = isDark ? "#9E566A" : "#7B526E";

      // Layer 1: Gentle slow-drifting champagne ambient clouds via pre-baked sprite
      if (goldHaloSprite) {
        const pockets = [
          {
            cx: w * (0.28 + Math.sin(elapsed * 0.12) * 0.04),
            cy: h * (0.22 + Math.cos(elapsed * 0.1) * 0.03),
            r: Math.max(w, h) * 0.24,
            alpha: isDark ? 0.11 : 0.16,
          },
          {
            cx: w * (0.78 + Math.cos(elapsed * 0.11) * 0.03),
            cy: h * (0.58 + Math.sin(elapsed * 0.09) * 0.03),
            r: Math.max(w, h) * 0.26,
            alpha: isDark ? 0.11 : 0.14,
          },
          {
            cx: w * (0.44 + Math.sin(elapsed * 0.08 + 1.4) * 0.03),
            cy: h * (0.86 + Math.cos(elapsed * 0.07) * 0.02),
            r: Math.max(w, h) * 0.22,
            alpha: isDark ? 0.09 : 0.13,
          },
        ];

        for (const pocket of pockets) {
          ctx.save();
          ctx.globalAlpha = pocket.alpha;
          ctx.drawImage(
            goldHaloSprite,
            pocket.cx - pocket.r,
            pocket.cy - pocket.r,
            pocket.r * 2,
            pocket.r * 2,
          );
          ctx.restore();
        }
      }

      // Layer 2: Subtle undulating golden guidance light trails
      for (const trail of trails) {
        const startX = -w * 0.05;
        const endX = w * 1.05;
        const steps = 24;
        const grad = ctx.createLinearGradient(0, 0, w, 0);
        const peakAlpha = (isDark ? 0.14 : 0.13) * trail.alphaScale;
        grad.addColorStop(0, hexToRgba(dustGoldHex, 0));
        grad.addColorStop(0.24, hexToRgba(dustGoldHex, peakAlpha * 0.72));
        grad.addColorStop(0.56, hexToRgba(goldHaloHex, peakAlpha));
        grad.addColorStop(0.84, hexToRgba(dustGoldHex, peakAlpha * 0.58));
        grad.addColorStop(1, hexToRgba(dustGoldHex, 0));

        ctx.strokeStyle = grad;
        ctx.lineWidth = trail.width;
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const x = startX + (endX - startX) * u;
          const y =
            h * trail.yRatio +
            Math.sin(u * Math.PI * trail.freq + elapsed * trail.speed + trail.phase) *
              trail.amplitude +
            Math.cos(u * Math.PI * 0.9 - elapsed * trail.speed * 0.6) * (trail.amplitude * 0.35);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Layer 3: Layered organic champagne-gold particles + delicate sparkle glints
      for (const p of particles) {
        if (!reduced && !document.hidden) {
          p.x += (p.vx + Math.sin(elapsed * 0.38 + p.driftPhase) * 0.002) * dt;
          p.y += (p.vy + Math.cos(elapsed * 0.28 + p.driftPhase) * 0.0008) * dt;
          if (p.y < -0.02) p.y = 1.02;
          if (p.x < -0.02) p.x = 1.02;
          if (p.x > 1.02) p.x = -0.02;
        }

        const cx = p.x * w;
        const cy = p.y * h;
        const pulse = 0.62 + 0.38 * Math.sin(elapsed * p.twinkleSpeed + p.twinklePhase);
        const alpha = Math.min(isDark ? 0.85 : 0.74, p.alphaBase * pulse * (isDark ? 1.15 : 1.05));

        const haloSprite = p.tone === "plum" ? plumHaloSprite : goldHaloSprite;
        if (haloSprite) {
          const haloRadius = p.radius * (p.tier === "foreground" ? 4.4 : 3.1);
          ctx.save();
          ctx.globalAlpha = alpha * (p.tier === "foreground" ? 0.7 : 0.48);
          ctx.drawImage(
            haloSprite,
            cx - haloRadius,
            cy - haloRadius,
            haloRadius * 2,
            haloRadius * 2,
          );
          ctx.restore();
        }

        const coreHex =
          p.tone === "plum"
            ? plumHex
            : p.tier === "foreground"
              ? goldCoreHex
              : dustGoldHex;

        ctx.fillStyle = hexToRgba(coreHex, alpha);
        ctx.beginPath();
        ctx.arc(cx, cy, p.radius, 0, Math.PI * 2);
        ctx.fill();

        if (p.glint && pulse > 0.72) {
          const gAlpha = ((pulse - 0.72) / 0.28) * (isDark ? 0.62 : 0.56);
          const arm = p.radius * 3.1;
          ctx.strokeStyle = hexToRgba(isDark ? "#FFF8E8" : "#A66D22", gAlpha);
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(cx - arm, cy);
          ctx.lineTo(cx + arm, cy);
          ctx.moveTo(cx, cy - arm);
          ctx.lineTo(cx, cy + arm);
          ctx.stroke();
        }
      }

      if (!reduced) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const handleResize = () => {
      const prevW = dims.w;
      dims = sizeCanvas();
      if (Math.abs(dims.w - prevW) > 120) {
        particles = createParticles(dims.w || 1280);
      }
      if (reduced) drawFrame(performance.now());
    };

    const handleMotionChange = () => {
      reduced = reducedMql.matches;
      window.cancelAnimationFrame(rafId);
      drawFrame(performance.now());
    };

    const observer = new MutationObserver(() => {
      palette = resolveAmbientPalette(document.documentElement);
      const nextDark = palette.mode === "dark";
      goldHaloSprite = createHaloSprite(nextDark ? "#D8B991" : "#D49B4B");
      plumHaloSprite = createHaloSprite(nextDark ? "#9E566A" : "#80617C");
      if (reduced) drawFrame(performance.now());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });

    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(canvas);

    window.addEventListener("resize", handleResize);
    reducedMql.addEventListener("change", handleMotionChange);
    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      reducedMql.removeEventListener("change", handleMotionChange);
      resizeObserver?.disconnect();
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="workspace-ambient-particles-canvas"
      className="pointer-events-none absolute inset-0 z-0 h-full w-full"
    />
  );
}
