"use client";

import Image from "next/image";
import { useEffect, useRef, type ReactNode } from "react";
import { hexToRgba, resolveAmbientPalette } from "@/features/landing/engine/ambientField";

export type AdminVisualVariant = "command" | "advisors" | "privacy" | "catalog" | "ai";

const VARIANT_ASSETS: Record<AdminVisualVariant, { src: string; alt: string }> = {
  command: {
    src: "/branding/admin-portal/hero-admin-command.jpg",
    alt: "NaviSuRe governance study window overlooking sunrise path with astrolabe, compass, and shield ledger",
  },
  advisors: {
    src: "/branding/admin-portal/banner-advisor-verification.jpg",
    alt: "Burgundy wax-sealed verification dossier beside brass magnifying lens and ordered credential cards",
  },
  privacy: {
    src: "/branding/admin-portal/banner-customer-privacy.jpg",
    alt: "Concentric glass and brass vault sheltering family silhouettes under golden privacy ribbons",
  },
  catalog: {
    src: "/branding/admin-portal/banner-catalog-provenance.jpg",
    alt: "Indexed insurance folios tethered by champagne-gold citation threads and optical prisms",
  },
  ai: {
    src: "/branding/admin-portal/banner-ai-monitoring.jpg",
    alt: "Six concentric orbital astrolabe rings and jewel nodes around a central deterministic plumb-line compass",
  },
};

interface SceneParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  hasHalo: boolean;
}

/**
 * Coordinates Layer 2 illustration-integrated animated particles clipped inside
 * bespoke NaviSuRe Admin watercolor plates, respecting `prefers-reduced-motion`
 * and Light/Dark themes without obscuring left-hand editorial typography.
 */
export function AdminIllustrationStage({
  variant,
  eyebrow,
  title,
  subtitle,
  actions,
  badgeStrip,
}: {
  variant: AdminVisualVariant;
  eyebrow: string;
  title: string;
  subtitle: string;
  actions?: ReactNode;
  badgeStrip?: ReactNode;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const asset = VARIANT_ASSETS[variant];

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

    const particles: SceneParticle[] = Array.from({ length: 28 }, (_, idx) => ({
      x: 0.1 + ((idx * 17) % 84) / 100,
      y: 0.1 + ((idx * 23) % 80) / 100,
      vx: (((idx % 5) - 2) * 0.0045),
      vy: -0.005 - (idx % 4) * 0.0022,
      radius: 1.2 + (idx % 4) * 0.55,
      phase: idx * 0.65,
      hasHalo: idx % 3 === 0,
    }));

    const measure = () => {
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

    let dims = measure();
    let last = performance.now();
    let elapsed = 0;

    const draw = (now: number) => {
      if (disposed || !ctx) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;

      if (!dims.visible) {
        if (!reduced) rafId = window.requestAnimationFrame(draw);
        return;
      }

      if (!reduced && !document.hidden) {
        elapsed += dt;
      }

      const { w, h, dpr } = dims;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const isDark = palette.mode === "dark";
      const goldHex = isDark ? "#E5C8A3" : "#B57B32";
      const plumHex = isDark ? "#C495B8" : "#80617C";

      // Contextual luminous arc passing across illustrated focus zone
      ctx.save();
      const pulse = 0.72 + 0.28 * Math.sin(elapsed * 1.15);
      ctx.strokeStyle = hexToRgba(goldHex, (isDark ? 0.34 : 0.24) * pulse);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      if (variant === "ai") {
        ctx.arc(w * 0.64, h * 0.5, Math.min(w, h) * 0.32, 0, Math.PI * 2);
      } else {
        ctx.moveTo(w * 0.08, h * 0.84);
        ctx.quadraticCurveTo(w * 0.52, h * 0.38, w * 0.9, h * 0.2);
      }
      ctx.stroke();
      ctx.restore();

      // Shimmering foreground & constellation motes clipped inside artwork
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i]!;
        const px = (((p.x + p.vx * elapsed) % 0.92) + 0.92) % 0.92;
        const py = (((p.y + p.vy * elapsed) % 0.88) + 0.88) % 0.88;
        const x = px * w + w * 0.04;
        const y = py * h + h * 0.06;
        const shimmer = 0.52 + 0.48 * Math.sin(elapsed * 1.8 + p.phase);
        const tone = i % 4 === 0 ? plumHex : goldHex;

        if (p.hasHalo) {
          const glow = ctx.createRadialGradient(x, y, 0, x, y, p.radius * 4.5);
          glow.addColorStop(0, hexToRgba(tone, 0.42 * shimmer));
          glow.addColorStop(1, hexToRgba(tone, 0));
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(x, y, p.radius * 4.5, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = hexToRgba(i % 5 === 0 ? "#FFFDFB" : tone, (isDark ? 0.86 : 0.72) * shimmer);
        ctx.beginPath();
        ctx.arc(x, y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduced) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const ro = new ResizeObserver(() => {
      dims = measure();
      if (reduced) draw(performance.now());
    });
    ro.observe(canvas);

    const mo = new MutationObserver(() => {
      palette = resolveAmbientPalette(document.documentElement);
      if (reduced) draw(performance.now());
    });
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "class"],
    });

    const onReducedChange = () => {
      reduced = reducedMql.matches;
      if (reduced) {
        if (rafId) window.cancelAnimationFrame(rafId);
        draw(performance.now());
      } else {
        last = performance.now();
        rafId = window.requestAnimationFrame(draw);
      }
    };
    reducedMql.addEventListener("change", onReducedChange);

    if (reduced) {
      draw(performance.now());
    } else {
      rafId = window.requestAnimationFrame(draw);
    }

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      ro.disconnect();
      mo.disconnect();
      reducedMql.removeEventListener("change", onReducedChange);
    };
  }, [variant]);

  return (
    <section
      data-testid={`admin-hero-${variant}`}
      className="relative overflow-hidden rounded-3xl border border-border/80 bg-card/94 shadow-sm backdrop-blur-[2px]"
    >
      <div className="grid items-stretch lg:grid-cols-12">
        <div className="flex flex-col justify-between gap-4 p-6 sm:p-8 lg:col-span-7">
          <div className="space-y-2.5">
            <p className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/8 px-3 py-1 text-[11px] font-semibold text-primary dark:border-accent/30 dark:bg-accent/12 dark:text-accent">
              <span>{eyebrow}</span>
            </p>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {title}
            </h1>
            <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {subtitle}
            </p>
            {badgeStrip && <div className="flex flex-wrap gap-2 pt-1">{badgeStrip}</div>}
          </div>

          {actions && <div className="flex flex-wrap items-center gap-2.5 pt-2">{actions}</div>}
        </div>

        {/* Illustration Container with Integrated Clipped Canvas Particles */}
        <div className="relative min-h-[210px] overflow-hidden border-t border-border/50 bg-[#F7F1EB] lg:col-span-5 lg:min-h-[260px] lg:border-t-0 lg:border-l dark:bg-[#211A1C]">
          <Image
            src={asset.src}
            alt={asset.alt}
            fill
            priority={variant === "command"}
            sizes="(max-width: 1024px) 100vw, 42vw"
            className="object-cover object-right opacity-95 dark:opacity-85"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-card/70 via-transparent to-transparent dark:from-card/85" />
          <canvas
            ref={canvasRef}
            data-testid={`admin-hero-particles-${variant}`}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
        </div>
      </div>
    </section>
  );
}
