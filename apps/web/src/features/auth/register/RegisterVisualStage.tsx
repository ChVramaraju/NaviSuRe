"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Compass, ShieldCheck } from "lucide-react";
import { forwardRef, useRef, type PointerEvent } from "react";
import { BrandEmblem } from "@/components/shared/brand-emblem";

const LoginParticleOverlay = dynamic(
  () =>
    import("@/features/auth/components/LoginParticleOverlay").then(
      (mod) => mod.LoginParticleOverlay,
    ),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden="true"
        data-testid="register-particle-overlay-loading"
        className="pointer-events-none absolute inset-0"
      />
    ),
  },
);

const STEP_MILESTONES = [
  { id: "account", label: "Account" },
  { id: "verify", label: "Verify" },
  { id: "consent", label: "Consent" },
  { id: "ready", label: "Ready" },
] as const;

export const RegisterVisualStage = forwardRef<HTMLElement>(function RegisterVisualStage(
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
      aria-label="NaviSuRe first step toward family protection"
      className="relative z-20 flex flex-col justify-between overflow-hidden bg-transparent text-[#F7F1EB] lg:min-h-screen lg:px-8 lg:py-6"
    >
      {/* Desktop Top Navigation Row */}
      <div className="relative z-20 hidden items-center justify-between lg:flex">
        <Link
          href={process.env.NEXT_PUBLIC_SERVICE_MODE === "live" ? "/?landing=1" : "/"}
          className="inline-flex items-center gap-3 rounded-xl border border-[#D8B991]/25 bg-[#1D0811]/78 px-3.5 py-2 text-sm font-medium text-[#F7F1EB] backdrop-blur-xs transition-colors hover:border-[#D8B991]/60 hover:bg-[#2A0C18]/90"
        >
          <span className="inline-flex items-center rounded-lg bg-[#F7F1EB] px-1.5 py-0.5">
            <BrandEmblem size="sm" priority className="[&_img]:h-7" />
          </span>
          <span className="font-display text-base font-semibold tracking-tight text-[#F7F1EB]">
            NaviSuRe
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <Link
            href={process.env.NEXT_PUBLIC_SERVICE_MODE === "live" ? "/?landing=1" : "/"}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D8B991]/30 bg-[#1D0811]/75 px-3 py-1.5 text-xs font-medium text-[#F7F1EB] transition-colors hover:border-[#D8B991]/70 hover:text-[#D8B991]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Landing</span>
          </Link>
        </div>
      </div>

      {/* Center Brand Narrative + Preserved Artwork & Direct-Mapped Particles */}
      <div className="relative z-20 mx-auto flex w-full max-w-[740px] flex-1 flex-col items-center justify-center gap-3 px-3 py-3 sm:gap-4 sm:px-6 sm:py-4 lg:gap-4 lg:px-2 lg:py-3">
        {/* Concise Editorial Welcome Block — cleanly separated above artwork */}
        <div className="w-full max-w-[660px] rounded-2xl border border-[#D8B991]/20 bg-[#1D0811]/72 px-4 py-3 text-center backdrop-blur-xs sm:px-5 sm:py-3.5 lg:text-left">
          <div className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-[#D8B991]">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Your First Step Toward Assurance</span>
          </div>
          <p className="font-display text-lg leading-snug font-medium text-[#F7F1EB] sm:text-xl lg:text-[1.45rem]">
            Begin a clearer path to protecting the people who rely on you.
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#E9DCD5] sm:text-[13px]">
            Set up your private NaviSuRe account before structured financial discovery, PolicyLens
            evaluation, and advisor support.
          </p>
        </div>

        {/* Preserved 3:2 Illustration Container + Particle Layer A */}
        <div
          data-testid="register-illustration-frame"
          className="relative aspect-[3/2] w-full max-w-[330px] overflow-hidden rounded-2xl border border-[#D8B991]/18 shadow-[0_24px_70px_-24px_rgba(12,3,8,0.85)] sm:max-w-[500px] lg:max-w-[660px]"
        >
          <Image
            src="/branding/guided-family-financial-journey.png"
            alt="A family looking along a golden financial navigation pathway framed by a protective shield crest and icons representing financial growth, financial planning, PolicyLens evidence, and advisor guidance"
            width={1536}
            height={1024}
            sizes="(min-width: 1024px) 48vw, (min-width: 640px) 500px, 330px"
            priority
            className="h-full w-full object-contain select-none"
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_62%,rgba(29,8,17,0.84)_98%)]"
          />

          <LoginParticleOverlay pointerRef={pointerRef} />
        </div>

        {/* Minimal Desktop Journey Milestone Indicator */}
        <ol
          aria-label="Registration milestones"
          className="hidden w-full max-w-[660px] grid-cols-4 gap-2 lg:grid"
        >
          {STEP_MILESTONES.map((step, index) => (
            <li
              key={step.id}
              className="flex items-center gap-2 rounded-xl border border-[#D8B991]/20 bg-[#1D0811]/72 px-3 py-2 text-xs text-[#E9DCD5] backdrop-blur-xs"
            >
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D8B991]/20 text-[11px] font-semibold text-[#D8B991]">
                {index + 1}
              </span>
              <span className="truncate font-medium text-[#F7F1EB]">{step.label}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* Calm Desktop Caption Pill */}
      <div className="relative z-20 hidden items-center justify-between gap-4 rounded-xl border border-[#D8B991]/25 bg-[#1D0811]/82 px-4 py-2.5 text-xs text-[#F7F1EB] backdrop-blur-xs lg:flex">
        <p className="inline-flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#D8B991]" aria-hidden="true" />
          <span>
            Private account setup only — financial details are gathered gently after verification.
          </span>
        </p>
        <span className="shrink-0 font-medium text-[#D8B991]">ZENITH 2K26 · SyNtRax</span>
      </div>
    </section>
  );
});
