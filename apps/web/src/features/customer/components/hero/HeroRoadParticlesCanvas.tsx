"use client";

import { useEffect, useRef } from "react";
import { hexToRgba } from "@/features/landing/engine/ambientField";

interface RoadParticle {
  t: number;
  speed: number;
  spread: number;
  size: number;
  phase: number;
}

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

/**
 * Samples the winding golden road S-curve inside `hero-family-journey.jpg`
 * using normalized coordinates so golden light particles follow the actual path
 * toward the sunrise horizon.
 */
function sampleHeroRoadPoint(t: number): { x: number; y: number } {
  // Normalized two-segment spline matching hero-family-journey.jpg
  if (t < 0.52) {
    const u = t / 0.52;
    const inv = 1 - u;
    const p0 = { x: 0.79, y: 0.99 };
    const p1 = { x: 0.93, y: 0.80 };
    const p2 = { x: 0.67, y: 0.69 };
    return {
      x: inv * inv * p0.x + 2 * inv * u * p1.x + u * u * p2.x,
      y: inv * inv * p0.y + 2 * inv * u * p1.y + u * u * p2.y,
    };
  }
  const u = (t - 0.52) / 0.48;
  const inv = 1 - u;
  const p0 = { x: 0.67, y: 0.69 };
  const p1 = { x: 0.64, y: 0.61 };
  const p2 = { x: 0.72, y: 0.56 };
  return {
    x: inv * inv * p0.x + 2 * inv * u * p1.x + u * u * p2.x,
    y: inv * inv * p0.y + 2 * inv * u * p1.y + u * u * p2.y,
  };
}

export interface HeroRoadParticlesCanvasProps {
  pointerX?: number;
  pointerY?: number;
  testId?: string;
}

export function HeroRoadParticlesCanvas({
  pointerX = 0,
  pointerY = 0,
  testId = "hero-road-particles-canvas",
}: HeroRoadParticlesCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: pointerX, y: pointerY });

  useEffect(() => {
    pointerRef.current = { x: pointerX, y: pointerY };
  }, [pointerX, pointerY]);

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
    const coarseMql = window.matchMedia("(pointer: coarse)");
    let reduced = reducedMql.matches;
    let coarse = coarseMql.matches;
    let rafId = 0;
    let disposed = false;

    const roadParticles: RoadParticle[] = Array.from({ length: 34 }, (_, idx) => ({
      t: (idx / 34 + (idx % 4) * 0.025) % 1,
      speed: 0.055 + (idx % 5) * 0.011,
      spread: ((idx % 9) - 4) * 6.5,
      size: 1.3 + (idx % 3) * 0.6,
      phase: idx * 0.63,
    }));

    const motes: AmbientMote[] = Array.from({ length: 16 }, (_, idx) => ({
      x: 0.44 + ((idx * 37) % 52) / 100,
      y: 0.14 + ((idx * 29) % 72) / 100,
      vx: ((idx % 3) - 1) * 0.004,
      vy: -0.006 - (idx % 3) * 0.002,
      size: 1.0 + (idx % 2) * 0.55,
      phase: idx * 1.1,
    }));

    const sizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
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
    const smoothParallax = { x: 0, y: 0 };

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
        const targetPx = coarse ? 0 : pointerRef.current.x * 5;
        const targetPy = coarse ? 0 : pointerRef.current.y * 3.5;
        smoothParallax.x += (targetPx - smoothParallax.x) * 0.08;
        smoothParallax.y += (targetPy - smoothParallax.y) * 0.08;
      }

      const { w, h, dpr } = dims;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // 1. Subtle Protection Shield Illumination & Sunrise Horizon Breath
      const shieldX = w * 0.72 + smoothParallax.x * 0.6;
      const shieldY = h * 0.28 + smoothParallax.y * 0.6;
      const shieldPulse = 0.78 + Math.sin(elapsed * 1.15) * 0.22;

      const shieldGlow = ctx.createRadialGradient(
        shieldX,
        shieldY,
        4,
        shieldX,
        shieldY,
        w * 0.16,
      );
      shieldGlow.addColorStop(0, hexToRgba("#FFFDFB", 0.30 * shieldPulse));
      shieldGlow.addColorStop(0.42, hexToRgba("#D8B991", 0.20 * shieldPulse));
      shieldGlow.addColorStop(1, hexToRgba("#D8B991", 0));
      ctx.fillStyle = shieldGlow;
      ctx.beginPath();
      ctx.arc(shieldX, shieldY, w * 0.16, 0, Math.PI * 2);
      ctx.fill();

      // 2. Luminous Flowing Wave Along Winding Golden Road
      const pulseT = (elapsed * 0.22) % 1;
      const pulsePt = sampleHeroRoadPoint(pulseT);
      const waveGlow = ctx.createRadialGradient(
        pulsePt.x * w,
        pulsePt.y * h,
        2,
        pulsePt.x * w,
        pulsePt.y * h,
        42,
      );
      waveGlow.addColorStop(0, hexToRgba("#FFFDFB", 0.28));
      waveGlow.addColorStop(0.55, hexToRgba("#D8B991", 0.16));
      waveGlow.addColorStop(1, hexToRgba("#D8B991", 0));
      ctx.fillStyle = waveGlow;
      ctx.beginPath();
      ctx.arc(pulsePt.x * w, pulsePt.y * h, 42, 0, Math.PI * 2);
      ctx.fill();

      // 3. Road Particles Travelling Smoothly Toward Sunrise Horizon
      for (const p of roadParticles) {
        if (!reduced && !document.hidden) {
          p.t = (p.t + p.speed * dt) % 1;
        }
        const pt = sampleHeroRoadPoint(p.t);
        const perspective = 1 - p.t * 0.72;
        const px = pt.x * w + p.spread * perspective + smoothParallax.x * perspective * 0.5;
        const py = pt.y * h + smoothParallax.y * perspective * 0.3;
        const fade = Math.sin(p.t * Math.PI);
        const twinkle = 0.55 + 0.45 * Math.sin(elapsed * 2.4 + p.phase);
        const alpha = Math.max(0, fade * twinkle);
        const radius = p.size * (0.55 + perspective * 0.75);

        ctx.fillStyle = hexToRgba("#FFFDFB", alpha * 0.88);
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = hexToRgba("#D8B991", alpha * 0.44);
        ctx.beginPath();
        ctx.arc(px, py, radius * 2.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Slow Ambient Dust Motes Floating in Warm Horizon Atmosphere
      for (const m of motes) {
        if (!reduced && !document.hidden) {
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          if (m.y < 0.08) m.y = 0.86;
          if (m.x < 0.42 || m.x > 0.96) m.vx = -m.vx;
        }
        const mx = m.x * w + smoothParallax.x * 0.4;
        const my = m.y * h + smoothParallax.y * 0.4;
        const alpha = 0.25 + 0.35 * Math.sin(elapsed * 1.4 + m.phase);
        ctx.fillStyle = hexToRgba("#D8B991", Math.max(0.08, alpha));
        ctx.beginPath();
        ctx.arc(mx, my, m.size, 0, Math.PI * 2);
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

    window.addEventListener("resize", onResize);
    reducedMql.addEventListener("change", onMotion);
    coarseMql.addEventListener("change", () => {
      coarse = coarseMql.matches;
    });

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      reducedMql.removeEventListener("change", onMotion);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid={testId}
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
