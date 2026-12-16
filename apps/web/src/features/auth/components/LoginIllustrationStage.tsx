"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { forwardRef, useRef, type PointerEvent } from "react";
import { BrandEmblem } from "@/components/shared/brand-emblem";

const LoginParticleOverlay = dynamic(
  () => import("./LoginParticleOverlay").then((mod) => mod.LoginParticleOverlay),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden="true"
        data-testid="login-particle-overlay"
        data-login-particle-mode="hydrating"
        className="pointer-events-none absolute inset-0"
      />
    ),
  },
);

export const LoginIllustrationStage = forwardRef<HTMLElement>(function LoginIllustrationStage(
  _props,
  forwardedRef,
) {
  const stageRef = useRef<HTMLElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const setRefs = (node: HTMLElement | null) => {
    stageRef.current = node;
    if (typeof forwardedRef === "function") {
      forwardedRef(node);
    } else if (forwardedRef) {
      forwardedRef.current = node;
    }
  };

  const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    pointerRef.current = {
      x: Math.max(-1, Math.min(1, nx)),
      y: Math.max(-1, Math.min(1, ny)),
    };
  };

  const handlePointerLeave = () => {
    pointerRef.current = { x: 0, y: 0 };
  };

  return (
    <section
      ref={setRefs}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      aria-label="NaviSuRe family financial protection visual"
      className="relative z-20 flex flex-col justify-between overflow-hidden bg-transparent text-[#F7F1EB] lg:min-h-screen lg:px-8 lg:py-7"
    >
      {/* Subtle top bar on desktop; compact bar handles mobile/tablet */}
      <div className="relative z-20 hidden items-center justify-between lg:flex">
        <Link
          href={process.env.NEXT_PUBLIC_SERVICE_MODE === "live" ? "/?landing=1" : "/"}
          className="inline-flex items-center gap-3 rounded-xl border border-[#D8B991]/25 bg-[#1D0811]/75 px-3.5 py-2 text-sm font-medium text-[#F7F1EB] backdrop-blur-xs transition-colors hover:border-[#D8B991]/60 hover:bg-[#2A0C18]/90"
        >
          <span className="inline-flex items-center rounded-lg bg-[#F7F1EB] px-1.5 py-0.5">
            <BrandEmblem size="sm" priority className="[&_img]:h-7" />
          </span>
          <span className="font-display text-base font-semibold tracking-tight text-[#F7F1EB]">
            NaviSuRe
          </span>
        </Link>

        <Link
          href={process.env.NEXT_PUBLIC_SERVICE_MODE === "live" ? "/?landing=1" : "/"}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#D8B991]/30 bg-[#1D0811]/70 px-3 py-1.5 text-xs font-medium text-[#F7F1EB] transition-colors hover:border-[#D8B991]/70 hover:text-[#D8B991]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Landing</span>
        </Link>
      </div>

      {/* Central Illustration + Direct-Mapped WebGL Particle Canvas (Full 3:2 aspect preserved) */}
      <div className="relative z-20 flex flex-1 items-center justify-center px-3 py-3 sm:px-6 sm:py-4 lg:px-2 lg:py-4">
        <div
          data-testid="login-illustration-frame"
          className="relative aspect-[3/2] w-full max-w-[330px] overflow-hidden rounded-2xl border border-[#D8B991]/15 shadow-[0_24px_70px_-24px_rgba(12,3,8,0.85)] sm:max-w-[540px] lg:max-w-[780px]"
        >
          <Image
            src="/branding/guided-family-financial-journey.png"
            alt="A family looking along a golden financial navigation pathway framed by a protective shield crest and icons representing financial growth, financial planning, PolicyLens evidence, and advisor guidance"
            width={1536}
            height={1024}
            sizes="(min-width: 1024px) 54vw, (min-width: 640px) 540px, 330px"
            priority
            className="h-full w-full object-contain select-none"
          />

          {/* Soft perimeter integration vignette — melts frame into atmospheric burgundy stage */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_62%,rgba(29,8,17,0.86)_98%)]"
          />

          {/* Custom WebGL particle system flowing across artwork road, shield, nodes & halo */}
          <LoginParticleOverlay pointerRef={pointerRef} />
        </div>
      </div>

      {/* Calm desktop footer caption */}
      <div className="relative z-20 hidden items-center justify-between gap-4 rounded-xl border border-[#D8B991]/25 bg-[#1D0811]/82 px-4 py-2.5 text-xs text-[#F7F1EB] backdrop-blur-xs lg:flex">
        <p className="inline-flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#D8B991]" aria-hidden="true" />
          <span>
            Financial clarity, deterministic protection math, PolicyLens evidence, and human guidance.
          </span>
        </p>
        <span className="shrink-0 font-medium text-[#D8B991]">ZENITH 2K26 · SyNtRax</span>
      </div>
    </section>
  );
});
