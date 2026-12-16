"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Globe,
  Info,
  KeyRound,
  Lock,
  Palette,
  ShieldCheck,
  Smartphone,
  UserCog,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useAppMessages } from "@/i18n/useAppMessages";
import { LocaleSwitcher } from "@/components/navigation/locale-switcher";
import { ThemeToggle } from "@/components/navigation/theme-toggle";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { getServiceMode } from "@/services/service-provider";
import {
  customerAccountProfileSchema,
  EMPLOYMENT_STATUS_VALUES,
  type CustomerAccountProfileInput,
} from "../../model/customerSettingsSchemas";
import { useCustomerWorkspaceStore } from "../../store/useCustomerWorkspaceStore";
import { SettingsHeroSparkleLayer } from "./SettingsHeroSparkleLayer";

const EMPLOYMENT_LABELS: Record<(typeof EMPLOYMENT_STATUS_VALUES)[number], string> = {
  salaried: "Salaried",
  self_employed: "Self-Employed / Professional",
  business: "Business Owner",
  homemaker: "Homemaker",
  retired: "Retired",
  other: "Other",
};

const SECURITY_BOUNDARY_ITEMS = [
  {
    id: "password",
    label: "Password Management",
    icon: KeyRound,
    note: "Stage 2 Supabase Auth integration required (not simulated in Local Preview).",
  },
  {
    id: "otp-channel",
    label: "Verified OTP Channel Updates",
    icon: Smartphone,
    note: "Email & mobile contact verification changes require live provider verification.",
  },
  {
    id: "session-revocation",
    label: "Active Session Revocation",
    icon: Lock,
    note: "Live multi-device session invalidation awaits server auth endpoints.",
  },
  {
    id: "mfa",
    label: "Multi-Factor Authentication (MFA)",
    icon: ShieldCheck,
    note: "Not yet implemented; scheduled with Stage 2 security & identity hardening.",
  },
] as const;

function getMonogram(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "NS";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

export interface AccountSettingsPanelProps {
  serviceModeOverride?: "mock" | "live";
  liveApiBaseUrlOverride?: string;
}

export function AccountSettingsPanel({
  serviceModeOverride,
  liveApiBaseUrlOverride,
}: AccountSettingsPanelProps) {
  const effectiveServiceMode = serviceModeOverride ?? getServiceMode();
  const { locale, m } = useAppMessages();

  const accountProfile = useCustomerWorkspaceStore((s) => s.accountProfile);
  const accountProfileOrigin = useCustomerWorkspaceStore((s) => s.accountProfileOrigin);
  const hydratedUserId = useCustomerWorkspaceStore((s) => s.hydratedUserId);
  const accountSaveStatus = useCustomerWorkspaceStore((s) => s.accountSaveStatus);
  const accountSaveMessage = useCustomerWorkspaceStore((s) => s.accountSaveMessage);
  const accountLastUpdatedAt = useCustomerWorkspaceStore((s) => s.accountLastUpdatedAt);
  const saveAccountProfile = useCustomerWorkspaceStore((s) => s.saveAccountProfile);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CustomerAccountProfileInput>({
    resolver: zodResolver(customerAccountProfileSchema),
    defaultValues: accountProfile,
  });

  useEffect(() => {
    reset(accountProfile);
  }, [accountProfile, reset]);

  const onSubmitProfile = async (values: CustomerAccountProfileInput) => {
    await saveAccountProfile(values, {
      serviceMode: effectiveServiceMode,
      liveApiBaseUrl: liveApiBaseUrlOverride,
    });
  };

  return (
    <div data-testid="account-settings-panel" className="space-y-6">
      {/* Masthead Profile Summary Hero with Custom Compass Artwork */}
      <section
        aria-labelledby="account-page-heading"
        className="relative overflow-hidden rounded-3xl border border-border-interactive/65 bg-card/92 shadow-sm"
      >
        <div className="pointer-events-none absolute inset-0 hidden md:block">
          <Image
            src="/branding/settings/account-compass.jpg"
            alt=""
            fill
            sizes="1080px"
            priority
            className="object-cover object-right opacity-90 dark:opacity-35"
          />
          <div
            className="absolute inset-0 dark:hidden"
            style={{
              background:
                "linear-gradient(95deg, rgba(247,241,235,0.98) 0%, rgba(247,241,235,0.92) 48%, rgba(247,241,235,0.34) 76%, rgba(247,241,235,0.06) 100%)",
            }}
          />
          <div
            className="hidden h-full w-full dark:block"
            style={{
              background:
                "linear-gradient(95deg, rgba(42,33,36,0.98) 0%, rgba(42,33,36,0.92) 48%, rgba(42,33,36,0.52) 78%, rgba(33,26,28,0.22) 100%)",
            }}
          />
          <SettingsHeroSparkleLayer kind="account" />
        </div>

        <div className="relative z-10 flex max-w-2xl flex-col gap-4 p-6 sm:p-7">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="accent">PROD-006 · Account &amp; Preferences</StatusBadge>
            <StatusBadge
              tone={
                accountProfileOrigin === "local_preview_edited" ||
                accountProfileOrigin === "live_verified"
                  ? "success"
                  : "warning"
              }
              data-testid="account-origin-badge"
            >
              {accountProfileOrigin === "live_verified"
                ? "Live Verified Account"
                : accountProfileOrigin === "local_preview_edited"
                  ? "Local Preview Edited (Session Only)"
                  : "Synthetic Demo Baseline"}
            </StatusBadge>
          </div>

          <div className="flex items-center gap-4">
            <span
              aria-hidden="true"
              className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#D8B991]/60 bg-primary font-display text-xl font-semibold text-primary-foreground shadow-xs"
            >
              {getMonogram(accountProfile.fullName)}
            </span>
            <div>
              <h1
                id="account-page-heading"
                className="font-display text-3xl font-medium tracking-tight text-foreground sm:text-4xl"
              >
                {locale === "en" ? "Account Settings" : m.settings.accountTitle}
              </h1>
              <p className="mt-0.5 text-xs text-muted-foreground" data-testid="account-hero-subtitle">
                {accountProfile.fullName} · {accountProfile.occupation} ·{" "}
                {accountProfile.cityAndLocation}
              </p>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-muted-foreground">
            Manage workspace identity details, policy timeline preferences, Light/Dark theme, and
            language settings. Financial &amp; dependent onboarding details stay protected inside{" "}
            <Link
              href="/onboarding"
              className="font-medium text-primary underline dark:text-accent"
            >
              Guided Onboarding
            </Link>
            .
          </p>
        </div>
      </section>

      {/* Asymmetric 7/5 Bento Grid: Profile Form Left + Preferences & Security Right */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Customer Account Profile Form */}
        <section
          aria-labelledby="profile-editor-heading"
          className="rounded-3xl border border-border-interactive/65 bg-card/94 p-5 shadow-xs sm:p-6 lg:col-span-7"
        >
          <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
            <div className="min-w-0 flex-1">
              <h2
                id="profile-editor-heading"
                className="font-display text-2xl font-medium text-foreground"
              >
                Account Profile &amp; Horizon Preferences
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Validated against existing workspace boundaries. Changes sync across the session
                store and do not mutate a live database.
              </p>
            </div>
            <UserCog className="h-5 w-5 text-primary dark:text-accent" aria-hidden="true" />
          </div>

          <form
            onSubmit={handleSubmit(onSubmitProfile)}
            noValidate
            className="mt-5 space-y-5"
            data-testid="account-profile-form"
          >
            {/* Identity & Location Group */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="account-full-name"
                  className="block text-xs font-semibold text-foreground"
                >
                  Full name <span aria-hidden="true">*</span>
                </label>
                <input
                  id="account-full-name"
                  data-testid="account-full-name-input"
                  type="text"
                  {...register("fullName")}
                  className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-xs text-foreground focus:outline-2 focus:outline-[var(--nsr-focus-ring)]"
                />
                <p className="text-[11px] text-muted-foreground">
                  Displayed across the workspace header and greeting.
                </p>
                {errors.fullName ? (
                  <p
                    role="alert"
                    data-testid="account-full-name-error"
                    className="text-[11px] text-[var(--nsr-error-text)]"
                  >
                    {errors.fullName.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="account-city"
                  className="block text-xs font-semibold text-foreground"
                >
                  City and location <span aria-hidden="true">*</span>
                </label>
                <input
                  id="account-city"
                  data-testid="account-city-input"
                  type="text"
                  {...register("cityAndLocation")}
                  className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-xs text-foreground focus:outline-2 focus:outline-[var(--nsr-focus-ring)]"
                />
                <p className="text-[11px] text-muted-foreground">
                  Used for regional cost and advisor language context.
                </p>
                {errors.cityAndLocation ? (
                  <p role="alert" className="text-[11px] text-[var(--nsr-error-text)]">
                    {errors.cityAndLocation.message}
                  </p>
                ) : null}
              </div>
            </div>

            {/* Work Context Group */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="account-occupation"
                  className="block text-xs font-semibold text-foreground"
                >
                  Occupation <span aria-hidden="true">*</span>
                </label>
                <input
                  id="account-occupation"
                  data-testid="account-occupation-input"
                  type="text"
                  {...register("occupation")}
                  className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-xs text-foreground focus:outline-2 focus:outline-[var(--nsr-focus-ring)]"
                />
                <p className="text-[11px] text-muted-foreground">
                  Role context for deterministic eligibility rules.
                </p>
                {errors.occupation ? (
                  <p role="alert" className="text-[11px] text-[var(--nsr-error-text)]">
                    {errors.occupation.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="account-employment-status"
                  className="block text-xs font-semibold text-foreground"
                >
                  Employment status <span aria-hidden="true">*</span>
                </label>
                <select
                  id="account-employment-status"
                  data-testid="account-employment-select"
                  {...register("employmentStatus")}
                  className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-xs text-foreground focus:outline-2 focus:outline-[var(--nsr-focus-ring)]"
                >
                  {EMPLOYMENT_STATUS_VALUES.map((val) => (
                    <option key={val} value={val}>
                      {EMPLOYMENT_LABELS[val]}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-muted-foreground">
                  Matches F2-A canonical employment taxonomy.
                </p>
              </div>
            </div>

            {/* Numeric Planning Bounds */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="account-retirement-age"
                  className="block text-xs font-semibold text-foreground"
                >
                  Planned retirement age (40–85) <span aria-hidden="true">*</span>
                </label>
                <input
                  id="account-retirement-age"
                  data-testid="account-retirement-age-input"
                  type="number"
                  min={40}
                  max={85}
                  {...register("retirementAge", { valueAsNumber: true })}
                  className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-xs text-foreground focus:outline-2 focus:outline-[var(--nsr-focus-ring)]"
                />
                <p className="text-[11px] text-muted-foreground">
                  Whole years between 40 and 85.
                </p>
                {errors.retirementAge ? (
                  <p
                    role="alert"
                    data-testid="account-retirement-age-error"
                    className="text-[11px] text-[var(--nsr-error-text)]"
                  >
                    {errors.retirementAge.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="account-policy-duration"
                  className="block text-xs font-semibold text-foreground"
                >
                  Preferred policy duration in years (5–50) <span aria-hidden="true">*</span>
                </label>
                <input
                  id="account-policy-duration"
                  data-testid="account-policy-duration-input"
                  type="number"
                  min={5}
                  max={50}
                  {...register("preferredPolicyDurationYears", { valueAsNumber: true })}
                  className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-xs text-foreground focus:outline-2 focus:outline-[var(--nsr-focus-ring)]"
                />
                <p className="text-[11px] text-muted-foreground">
                  Target protection term between 5 and 50 years.
                </p>
                {errors.preferredPolicyDurationYears ? (
                  <p
                    role="alert"
                    data-testid="account-policy-duration-error"
                    className="text-[11px] text-[var(--nsr-error-text)]"
                  >
                    {errors.preferredPolicyDurationYears.message}
                  </p>
                ) : null}
              </div>
            </div>

            {accountSaveStatus === "error" && accountSaveMessage ? (
              <div
                role="alert"
                data-testid="account-save-error"
                className="flex items-start gap-2 rounded-xl border border-[var(--nsr-error-text)]/35 bg-[var(--nsr-error-bg)] p-3 text-xs text-[var(--nsr-error-text)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{accountSaveMessage}</span>
              </div>
            ) : null}

            {accountSaveStatus === "saved" && accountSaveMessage ? (
              <div
                role="status"
                data-testid="account-save-success"
                className="space-y-1 rounded-xl border border-[var(--nsr-success-text)]/30 bg-[var(--nsr-success-bg)] p-3 text-xs text-[var(--nsr-success-text)]"
              >
                <p className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{accountSaveMessage}</span>
                </p>
                {accountLastUpdatedAt ? (
                  <p className="text-[11px] opacity-90">
                    Session updated at {new Date(accountLastUpdatedAt).toLocaleTimeString()} (not
                    persisted across full browser reloads or to PostgreSQL).
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <Button
                type="submit"
                data-testid="account-save-btn"
                disabled={accountSaveStatus === "saving"}
                className="rounded-full"
              >
                {accountSaveStatus === "saving"
                  ? "Saving Account Details..."
                  : "Save Account Details"}
              </Button>

              <Link
                href="/onboarding"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline dark:text-accent"
              >
                <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Update Discovery Inputs (/onboarding)</span>
              </Link>
            </div>
          </form>
        </section>

        {/* Right Column: Theme/Language Card + Honest Security Boundaries */}
        <div className="space-y-5 lg:col-span-5">
          {/* Panel A: Appearance & Language */}
          <section
            aria-labelledby="appearance-language-heading"
            data-testid="account-appearance-card"
            className="rounded-3xl border border-border-interactive/65 bg-card/94 p-5 shadow-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2
                  id="appearance-language-heading"
                  className="font-display text-xl font-medium text-foreground"
                >
                  Appearance &amp; Language
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Synchronized globally across public pages, onboarding, dashboard, and settings.
                </p>
              </div>
              <Palette className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            </div>

            <div className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-foreground">Interface Theme</p>
                <ThemeToggle />
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-foreground">Display Language</p>
                <div className="flex flex-wrap items-center gap-2">
                  <LocaleSwitcher />
                  <StatusBadge tone="info" data-testid="account-locale-badge">
                    <Globe className="h-3 w-3" aria-hidden="true" />
                    <span>{locale.toUpperCase()}</span>
                  </StatusBadge>
                </div>
                <div className="mt-2 flex items-start gap-2 rounded-xl border border-border bg-elevated/55 p-3 text-[11px] leading-relaxed text-muted-foreground">
                  <Info
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary dark:text-accent"
                    aria-hidden="true"
                  />
                  <span>{m.common.regulatoryTranslationNote}</span>
                </div>
              </div>
            </div>
          </section>

          {/* Panel B: Honest Security Boundaries */}
          <section
            aria-labelledby="security-boundaries-heading"
            data-testid="account-security-boundaries"
            className="rounded-3xl border border-border-interactive/65 bg-card/94 p-5 shadow-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2
                  id="security-boundaries-heading"
                  className="font-display text-xl font-medium text-foreground"
                >
                  Security Boundaries
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Session mode:{" "}
                  <strong className="text-foreground">
                    {effectiveServiceMode === "mock"
                      ? "Local Preview Session (No Live Auth Cookie)"
                      : "Stage 2 Live Auth Required"}
                  </strong>
                </p>
              </div>
              <StatusBadge tone={effectiveServiceMode === "live" && hydratedUserId ? "success" : "neutral"}>
                {effectiveServiceMode === "live" && hydratedUserId
                  ? "Live Auth Active"
                  : effectiveServiceMode === "live"
                    ? "Sign-In Required"
                    : "Local Preview"}
              </StatusBadge>
            </div>

            <ul className="mt-4 space-y-2.5">
              {SECURITY_BOUNDARY_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <li
                    key={item.id}
                    className="flex items-start gap-2.5 rounded-xl border border-border bg-surface/85 p-3 text-xs"
                  >
                    <Icon
                      className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent"
                      aria-hidden="true"
                    />
                    <div className="space-y-0.5">
                      <p className="font-semibold text-foreground">{item.label}</p>
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        {item.note}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Link
                href="/onboarding/consent"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-border-interactive bg-surface px-3 text-xs font-medium text-foreground hover:bg-elevated"
              >
                <span>Consent Settings</span>
                <ArrowRight className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              </Link>
              <Link
                href="/settings/privacy"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-border-interactive bg-surface px-3 text-xs font-medium text-foreground hover:bg-elevated"
              >
                <span>Privacy &amp; Export</span>
                <ArrowRight className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-3 pt-2">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Return to Customer Dashboard</span>
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
