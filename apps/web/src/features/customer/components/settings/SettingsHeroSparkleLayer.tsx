"use client";

import { useEffect, useRef } from "react";
import { hexToRgba, resolveAmbientPalette } from "@/features/landing/engine/ambientField";

export type SettingsHeroSparkleKind = "consent" | "privacy" | "account";

interface HeroSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
}

/**
 * Subtle contextual champagne-gold ambient shimmer over F2-C hero illustrations
 * (reusing ambientField utilities, pointer-events-none, reduced-motion safe).
 */
export function SettingsHeroSparkleLayer({ kind }: { kind: SettingsHeroSparkleKind }) {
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

    const sparks: HeroSpark[] = Array.from({ length: 18 }, (_, idx) => ({
      x: 0.56 + ((idx * 17) % 38) / 100,
      y: 0.14 + ((idx * 23) % 72) / 100,
      vx: ((idx % 3) - 1) * 0.0035,
      vy: -0.0045 - (idx % 3) * 0.0018,
      radius: 1.0 + (idx % 3) * 0.45,
      phase: idx * 0.72,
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

    const renderFrame = (now: number) => {
      if (disposed || !ctx) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;

      if (!dims.visible) {
        if (!reduced) rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      if (!reduced && !document.hidden) {
        elapsed += dt;
      }

      const { w, h, dpr } = dims;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const isDark = palette.mode === "dark";
      const goldHex = isDark ? "#D8B991" : "#B57B32";
      const focalX = w * (kind === "privacy" ? 0.78 : kind === "account" ? 0.8 : 0.76);
      const focalY = h * 0.48;
      const pulse = 0.74 + 0.24 * Math.sin(elapsed * 1.1);

      const aura = ctx.createRadialGradient(focalX, focalY, 4, focalX, focalY, w * 0.16);
      aura.addColorStop(0, hexToRgba("#FFFDFB", (isDark ? 0.18 : 0.24) * pulse));
      aura.addColorStop(0.5, hexToRgba(goldHex, 0.12 * pulse));
      aura.addColorStop(1, hexToRgba(goldHex, 0));
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(focalX, focalY, w * 0.16, 0, Math.PI * 2);
      ctx.fill();

      for (const s of sparks) {
        if (!reduced && !document.hidden) {
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          if (s.y < 0.08) s.y = 0.88;
          if (s.x < 0.54 || s.x > 0.96) s.vx = -s.vx;
        }
        const cx = s.x * w;
        const cy = s.y * h;
        const alpha = 0.28 + 0.34 * Math.sin(elapsed * 1.6 + s.phase);
        ctx.fillStyle = hexToRgba(isDark ? "#FFF4DC" : goldHex, Math.max(0.08, alpha));
        ctx.beginPath();
        ctx.arc(cx, cy, s.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduced) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const onResize = () => {
      dims = sizeCanvas();
      if (reduced) renderFrame(performance.now());
    };
    const onMotion = () => {
      reduced = reducedMql.matches;
      window.cancelAnimationFrame(rafId);
      renderFrame(performance.now());
    };
    const observer = new MutationObserver(() => {
      palette = resolveAmbientPalette(document.documentElement);
      if (reduced) renderFrame(performance.now());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });

    window.addEventListener("resize", onResize);
    reducedMql.addEventListener("change", onMotion);
    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      reducedMql.removeEventListener("change", onMotion);
      observer.disconnect();
    };
  }, [kind]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid={`settings-hero-sparkles-${kind}`}
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
