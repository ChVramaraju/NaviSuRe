"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { hexToRgba } from "@/features/landing/engine/ambientField";

interface RoadSpark {
  t: number;
  speed: number;
  offset: number;
  radius: number;
  phase: number;
}

function sampleLighthouseRoad(t: number): { x: number; y: number } {
  // Normalized trace matching sidebar-lighthouse.jpg curving golden trail -> lighthouse hill
  const p0 = { x: 0.24, y: 0.97 };
  const p1 = { x: 0.78, y: 0.84 };
  const p2 = { x: 0.36, y: 0.67 };
  const p3 = { x: 0.38, y: 0.56 };

  const u = 1 - t;
  const x =
    u * u * u * p0.x +
    3 * u * u * t * p1.x +
    3 * u * t * t * p2.x +
    t * t * t * p3.x;
  const y =
    u * u * u * p0.y +
    3 * u * u * t * p1.y +
    3 * u * t * t * p2.y +
    t * t * t * p3.y;
  return { x, y };
}

export function SidebarLighthouseVisual() {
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
    let rafId = 0;
    let disposed = false;

    const sparks: RoadSpark[] = Array.from({ length: 24 }, (_, idx) => ({
      t: (idx / 24 + (idx % 3) * 0.04) % 1,
      speed: 0.065 + (idx % 5) * 0.012,
      offset: ((idx % 7) - 3) * 4.2,
      radius: 1.1 + (idx % 3) * 0.55,
      phase: idx * 0.7,
    }));

    const sizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(160, Math.round(rect.width || 240));
      const h = Math.max(160, Math.round(rect.height || 260));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      return { w, h, dpr };
    };

    let dims = sizeCanvas();
    let last = performance.now();
    let elapsed = 0;

    const drawFrame = (now: number) => {
      if (disposed || !ctx) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      if (!reduced && !document.hidden) {
        elapsed += dt;
      }

      const { w, h, dpr } = dims;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Subtle lighthouse beacon radial pulse at lantern position (~32% x, ~39% y)
      const lx = w * 0.32;
      const ly = h * 0.39;
      const pulse = 0.72 + Math.sin(elapsed * 1.45) * 0.24;
      const halo = ctx.createRadialGradient(lx, ly, 2, lx, ly, w * 0.34);
      halo.addColorStop(0, hexToRgba("#FFFDFB", 0.36 * pulse));
      halo.addColorStop(0.35, hexToRgba("#D8B991", 0.22 * pulse));
      halo.addColorStop(1, hexToRgba("#D8B991", 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(lx, ly, w * 0.34, 0, Math.PI * 2);
      ctx.fill();

      // Golden sparkles travelling smoothly up the curving sidebar road
      for (const spark of sparks) {
        if (!reduced && !document.hidden) {
          spark.t = (spark.t + spark.speed * dt) % 1;
        }
        const pt = sampleLighthouseRoad(spark.t);
        const spread = spark.offset * (1 - spark.t * 0.75);
        const px = pt.x * w + spread;
        const py = pt.y * h;
        const alpha =
          Math.sin(spark.t * Math.PI) *
          (0.42 + 0.42 * Math.sin(elapsed * 2.1 + spark.phase));
        const r = spark.radius * (1.25 - spark.t * 0.45);

        ctx.fillStyle = hexToRgba("#FFFDFB", Math.max(0, alpha * 0.85));
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = hexToRgba("#D8B991", Math.max(0, alpha * 0.45));
        ctx.beginPath();
        ctx.arc(px, py, r * 2.2, 0, Math.PI * 2);
        ctx.fill();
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

    window.addEventListener("resize", handleResize);
    reducedMql.addEventListener("change", handleMotionChange);
    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      reducedMql.removeEventListener("change", handleMotionChange);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      data-testid="sidebar-lighthouse-visual"
      className="relative mt-auto h-44 w-full shrink-0 overflow-hidden select-none lg:[mask-image:linear-gradient(90deg,black_0%,black_74%,transparent_100%)]"
    >
      <Image
        src="/branding/dashboard/sidebar-lighthouse.jpg"
        alt=""
        fill
        sizes="260px"
        className="object-cover object-bottom opacity-95"
      />
      {/* Seamless top-edge melt into unified shell gradient */}
      <div
        className="pointer-events-none absolute inset-0 dark:hidden"
        style={{
          background:
            "linear-gradient(180deg, #541F30 0%, rgba(84, 31, 48, 0.72) 24%, transparent 58%)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 hidden dark:block"
        style={{
          background:
            "linear-gradient(180deg, #27121A 0%, rgba(39, 18, 26, 0.78) 24%, transparent 58%)",
        }}
      />
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
    </div>
  );
}
