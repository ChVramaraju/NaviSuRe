"use client";

import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Compass,
  Info,
  Play,
  Target,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState, type PointerEvent } from "react";
import { StatusBadge } from "@/components/ui/status-badge";
import type { AuthSession, CustomerDiscoveryProfile } from "@navisure/shared-types";
import {
  countSharedFieldPopulation,
  ONBOARDING_CATEGORIES,
} from "@/features/onboarding/model/onboardingState";
import { useOnboardingStore } from "@/features/onboarding/store/useOnboardingStore";
import { useAppMessages } from "@/i18n/useAppMessages";
import type { LiveSessionResolutionStatus } from "../../hooks/useLiveCustomerSessionSync";
import { useCustomerWorkspaceStore } from "../../store/useCustomerWorkspaceStore";
import { HeroRoadParticlesCanvas } from "./HeroRoadParticlesCanvas";

export interface CustomerHeroBannerProps {
  session: AuthSession | null;
  sessionStatus?: LiveSessionResolutionStatus;
  syntheticProfile: CustomerDiscoveryProfile | null;
  serviceMode: "mock" | "live";
  onOpenPreviewModal: () => void;
}

export function CustomerHeroBanner({
  session,
  sessionStatus,
  syntheticProfile,
  serviceMode,
  onOpenPreviewModal,
}: CustomerHeroBannerProps) {
  const { m } = useAppMessages();
  const [pointer, setPointer] = useState({ x: 0, y: 0 });

  const record = useOnboardingStore((s) => s.record);
  const { addressedCount, totalFields } = countSharedFieldPopulation(record);
  const workspaceProfile = useCustomerWorkspaceStore((s) => s.accountProfile);
  const workspaceOrigin = useCustomerWorkspaceStore((s) => s.accountProfileOrigin);

  const hasSessionData = addressedCount > 0;
  const isLive = serviceMode === "live";
  const rawName = session?.fullName
    ? session.fullName
    : record.personal.fullName.status === "known" && record.personal.fullName.value
      ? record.personal.fullName.value
      : workspaceOrigin !== "synthetic_demo" && workspaceProfile.fullName
        ? workspaceProfile.fullName
        : isLive
          ? "Customer"
          : "Aarav";
  const firstName = rawName.split(/\s+/)[0] || (isLive ? "Customer" : "Aarav");

  const hasLiveDbProfile = Boolean(
    isLive && session && (session.hasCustomerProfile || syntheticProfile),
  );
  const completionPct = hasSessionData
    ? Math.round((addressedCount / totalFields) * 100)
    : isLive
      ? hasLiveDbProfile
        ? (syntheticProfile?.completionPercent ?? session?.onboardingCompletionPercent ?? 0)
        : 0
      : (syntheticProfile?.completionPercent ?? 0);

  // Honest 4-category status preserving Completed vs Partial/Pending vs First-Time Live vs Synthetic Baseline
  const categoryChecklist = hasSessionData
    ? [
        {
          meta: ONBOARDING_CATEGORIES[0]!,
          fields: Object.values(record.personal),
        },
        {
          meta: ONBOARDING_CATEGORIES[1]!,
          fields: Object.values(record.family),
        },
        {
          meta: ONBOARDING_CATEGORIES[2]!,
          fields: Object.values(record.responsibilities),
        },
        {
          meta: ONBOARDING_CATEGORIES[3]!,
          fields: Object.values(record.protection),
        },
      ].map(({ meta, fields }) => {
        const doneCount = fields.filter((f) => f.status !== "not_provided").length;
        const unknownCount = fields.filter((f) => f.status === "unknown").length;
        const zeroCount = fields.filter((f) => f.status === "zero").length;
        return {
          key: meta.key,
          title: meta.title,
          done: doneCount === fields.length,
          summaryTag:
            doneCount === fields.length
              ? unknownCount > 0
                ? `${doneCount}/${fields.length} (${unknownCount} Unknown)`
                : zeroCount > 0
                  ? `${doneCount}/${fields.length} (₹0 Noted)`
                  : `${doneCount}/${fields.length}`
              : `${doneCount}/${fields.length}`,
        };
      })
    : isLive
      ? [
          {
            key: "personal",
            title: "Personal Profile",
            done: hasLiveDbProfile && Boolean(syntheticProfile?.occupation || syntheticProfile?.ageYears),
            summaryTag: hasLiveDbProfile ? "Saved" : "Not Started",
          },
          {
            key: "family",
            title: "Family & Dependents",
            done: hasLiveDbProfile && (syntheticProfile?.dependents.length ?? 0) > 0,
            summaryTag: hasLiveDbProfile ? "Profile" : "Not Started",
          },
          {
            key: "responsibilities",
            title: "Financial Responsibilities",
            done: hasLiveDbProfile && Boolean(syntheticProfile?.annualIncomeInr),
            summaryTag: hasLiveDbProfile ? "Profile" : "Not Started",
          },
          {
            key: "protection",
            title: "Existing Life Insurance",
            done: hasLiveDbProfile && completionPct >= 100,
            summaryTag:
              hasLiveDbProfile && completionPct >= 100
                ? "Confirmed"
                : hasLiveDbProfile
                  ? "Pending"
                  : "Not Started",
          },
        ]
      : [
          {
            key: "personal",
            title: "Personal Profile",
            done: true,
            summaryTag: "Fixture",
          },
          {
            key: "family",
            title: "Family & Dependents",
            done: true,
            summaryTag: "Fixture",
          },
          {
            key: "responsibilities",
            title: "Financial Responsibilities",
            done: true,
            summaryTag: "Fixture",
          },
          {
            key: "protection",
            title: "Existing Life Insurance",
            done: false,
            summaryTag: "Pending",
          },
        ];

  const handlePointerMove = (e: PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    setPointer({
      x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
      y: ((e.clientY - rect.top) / rect.height) * 2 - 1,
    });
  };

  const sessionIncome = record.responsibilities.approximateMonthlyIncomeInr;
  const sessionCoverage = record.protection.approximateCoverageAmountInr;
  const hasUnknownCoverage = sessionCoverage.status === "unknown";

  return (
    <section
      aria-labelledby="customer-dashboard-title"
      data-testid="hero-family-banner"
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setPointer({ x: 0, y: 0 })}
      className="relative overflow-hidden rounded-2xl border border-border-interactive/60 bg-surface shadow-sm"
    >
      {/* Background Cinematic Family-Protection Artwork (Desktop full-bleed backdrop) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 hidden lg:block"
      >
        <Image
          src="/branding/dashboard/hero-family-journey.jpg"
          alt=""
          fill
          priority
          sizes="(min-width: 1024px) 1100px, 100vw"
          className="object-cover object-center transition-transform duration-700 ease-out motion-reduce:transition-none"
          style={{
            transform: `scale(1.015) translate3d(${pointer.x * -3}px, ${pointer.y * -2}px, 0)`,
          }}
        />
        {/* Light Mode left warm-ivory atmospheric wash for effortless headline readability */}
        <div
          className="absolute inset-0 dark:hidden"
          style={{
            background:
              "linear-gradient(90deg, #FAF4EE 0%, #FAF4EE 29%, rgba(250,244,238,0.88) 41%, rgba(250,244,238,0.22) 56%, rgba(250,244,238,0.08) 100%)",
          }}
        />
        {/* Dark Mode atmospheric dusk wash preserving family, golden road & shield glow */}
        <div
          className="absolute inset-0 hidden dark:block"
          style={{
            background:
              "linear-gradient(90deg, rgba(23,18,19,0.96) 0%, rgba(33,26,28,0.92) 32%, rgba(33,26,28,0.68) 50%, rgba(23,18,19,0.28) 76%, rgba(23,18,19,0.52) 100%)",
          }}
        />
        <HeroRoadParticlesCanvas pointerX={pointer.x} pointerY={pointer.y} />
      </div>

      {/* Responsive Foreground Grid */}
      <div className="relative z-10 grid grid-cols-1 gap-5 p-5 sm:p-7 lg:grid-cols-12 lg:items-center lg:gap-4">
        {/* Left: Welcome Messaging & Primary Actions */}
        <div className="space-y-4 lg:col-span-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="accent">{m.dashboard.hero.badge}</StatusBadge>
            <button
              type="button"
              onClick={onOpenPreviewModal}
              className="inline-flex items-center gap-1 rounded-full border border-border-interactive/80 bg-card/90 px-2.5 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-elevated"
            >
              <span>{serviceMode === "mock" ? m.common.localPreviewMode : m.common.liveMode}</span>
              <Info className="h-3 w-3 text-primary dark:text-accent" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-2">
            <h1
              id="customer-dashboard-title"
              className="font-display text-3xl font-medium tracking-tight text-foreground sm:text-[2.35rem] sm:leading-[1.12]"
            >
              {`${m.dashboard.hero.welcomePrefix} ${firstName}!`}
            </h1>
            <p className="text-sm font-medium text-foreground/90 sm:text-base">
              {m.dashboard.hero.subtitle}
            </p>
            <p className="max-w-md text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
              {hasSessionData
                ? `You've captured ${addressedCount} of ${totalFields} shared fields in this session (${record.confirmation.customerConfirmed ? "Confirmed" : "Draft in Session"}).`
                : isLive
                  ? !session
                    ? sessionStatus === "loading"
                      ? "Verifying your live authenticated customer session..."
                      : "Authenticated customer profile could not be verified yet. Sign in or retry to load your workspace."
                    : hasLiveDbProfile
                      ? `Live customer profile: ${completionPct}% onboarding completed. Review or continue onboarding to keep your protection analysis up to date.`
                      : "Welcome to NaviSuRe. Your personal customer profile has not been created yet — start guided onboarding to enter your personal, family, and financial details."
                  : `Synthetic demo baseline: ${completionPct}% discovery populated. Start or review guided onboarding to enter your own details.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/onboarding"
              data-testid="dashboard-open-onboarding"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-sm transition-all hover:opacity-92 motion-reduce:transition-none sm:text-sm"
            >
              <span>
                {hasSessionData
                  ? m.dashboard.hero.reviewOnboarding
                  : m.dashboard.hero.continueOnboarding}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <a
              href="#protection-snapshot"
              className="inline-flex h-11 items-center gap-2 rounded-full border border-border-interactive bg-card/92 px-4 text-xs font-medium text-foreground transition-colors hover:bg-elevated sm:text-sm"
            >
              <Play className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              <span>{m.dashboard.hero.exploreDashboard}</span>
            </a>
          </div>
        </div>

        {/* Center Clearing: Dedicated Mobile/Tablet Family-Shield Visual + Desktop Window */}
        <div className="lg:col-span-3">
          {/* Desktop breathing spacer so integrated backdrop family + shield remain unobstructed */}
          <div className="hidden min-h-[250px] lg:block" aria-hidden="true" />

          {/* Tablet & Mobile dedicated framed Family-Protection Visual */}
          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl border border-border-interactive/50 lg:hidden">
            <Image
              src="/branding/dashboard/hero-family-journey.jpg"
              alt="A family viewed from behind walking beside a winding golden road toward a warm sunrise and luminous protection shield"
              fill
              priority
              sizes="(max-width: 1023px) 100vw, 320px"
              className="object-cover object-right"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 hidden dark:block"
              style={{
                background:
                  "linear-gradient(180deg, rgba(23,18,19,0.22) 0%, rgba(23,18,19,0.45) 100%)",
              }}
            />
            <HeroRoadParticlesCanvas testId="hero-road-particles-canvas-mobile" />
          </div>
        </div>

        {/* Right: Elevated Discovery Progress Overlay Card (Matches Image 2) */}
        <div
          data-testid="widget-discovery-completion"
          className="rounded-2xl border border-border-interactive/65 bg-card/94 p-4 shadow-md backdrop-blur-md lg:col-span-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border-interactive/60 bg-elevated text-primary dark:text-accent">
                <Target className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-semibold text-foreground">Discovery Progress</p>
                <p className="text-[11px] text-muted-foreground">
                  <strong className="text-sm font-semibold text-foreground">
                    {completionPct}%
                  </strong>{" "}
                  Completed
                </p>
              </div>
            </div>
            <StatusBadge
              tone={
                hasSessionData
                  ? "info"
                  : isLive
                    ? hasLiveDbProfile
                      ? "success"
                      : "neutral"
                    : "warning"
              }
            >
              {hasSessionData
                ? "In Session"
                : isLive
                  ? hasLiveDbProfile
                    ? "Live Profile"
                    : "Not Started"
                  : "Synthetic Baseline"}
            </StatusBadge>
          </div>

          <div
            role="progressbar"
            aria-label="Onboarding discovery completion percentage"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={completionPct}
            className="mt-3 h-2 w-full overflow-hidden rounded-full bg-elevated"
          >
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
              style={{ width: `${completionPct}%` }}
            />
          </div>

          <ul className="mt-3.5 space-y-2 text-xs">
            {categoryChecklist.map((row) => (
              <li key={row.key} className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-foreground">
                  {row.done ? (
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-[var(--nsr-success-text)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className="h-4 w-4 shrink-0 text-muted-foreground/70"
                      aria-hidden="true"
                    />
                  )}
                  <span>{row.title}</span>
                </span>
                <span className="text-[11px] font-medium text-muted-foreground">
                  {row.summaryTag}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              <Compass className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              <span>
                {hasSessionData
                  ? `${addressedCount} of ${totalFields} shared fields addressed`
                  : "Unknown ≠ ₹0 preserved"}
              </span>
            </span>
            <Link
              href="/onboarding"
              className="inline-flex items-center gap-1 rounded-full border border-border-interactive bg-surface px-3 py-1 text-[11px] font-semibold text-foreground transition-colors hover:bg-elevated"
            >
              <span>
                {hasSessionData && addressedCount === totalFields
                  ? "Review Answers"
                  : "Complete Remaining"}
              </span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          {hasSessionData && (hasUnknownCoverage || sessionIncome.status !== "not_provided") ? (
            <p className="mt-2 rounded-lg bg-surface/85 px-2.5 py-1.5 text-[11px] text-muted-foreground">
              {hasUnknownCoverage
                ? "Coverage: Unknown (customer does not currently know — never treated as ₹0)."
                : `Income: ${sessionIncome.status === "zero" ? "₹0 (explicitly zero)" : sessionIncome.status === "known" && sessionIncome.value !== null ? `₹${sessionIncome.value.toLocaleString("en-IN")}` : "Unknown"}.`}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
