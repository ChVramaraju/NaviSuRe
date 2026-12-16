"use client";

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import Image from "next/image";
import { useAppMessages } from "@/i18n/useAppMessages";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { getServiceMode } from "@/services/service-provider";
import {
  CONSENT_CATALOG_ITEMS,
  CONSENT_PLATFORM_BASELINES,
  consentSubmissionSchema,
  isConsentPurposeEnabledByCapability,
} from "../../model/customerSettingsSchemas";
import { useCustomerWorkspaceStore } from "../../store/useCustomerWorkspaceStore";
import { SettingsHeroSparkleLayer } from "./SettingsHeroSparkleLayer";

export interface PostAuthConsentPanelProps {
  serviceModeOverride?: "mock" | "live";
  liveApiBaseUrlOverride?: string;
}

export function PostAuthConsentPanel({
  serviceModeOverride,
  liveApiBaseUrlOverride,
}: PostAuthConsentPanelProps) {
  const { locale, m } = useAppMessages();
  const effectiveServiceMode = serviceModeOverride ?? getServiceMode();
  const [validationError, setValidationError] = useState<string | null>(null);
  const [blockedToast, setBlockedToast] = useState<string | null>(null);

  const platformAcknowledged = useCustomerWorkspaceStore((s) => s.platformAcknowledged);
  const consents = useCustomerWorkspaceStore((s) => s.consents);
  const capabilities = useCustomerWorkspaceStore((s) => s.capabilities);
  const consentSaveStatus = useCustomerWorkspaceStore((s) => s.consentSaveStatus);
  const consentSaveMessage = useCustomerWorkspaceStore((s) => s.consentSaveMessage);
  const consentLastSavedAt = useCustomerWorkspaceStore((s) => s.consentLastSavedAt);
  const setPlatformAcknowledged = useCustomerWorkspaceStore((s) => s.setPlatformAcknowledged);
  const toggleConsentPurpose = useCustomerWorkspaceStore((s) => s.toggleConsentPurpose);
  const saveConsents = useCustomerWorkspaceStore((s) => s.saveConsents);

  const optionalItems = CONSENT_CATALOG_ITEMS.filter((item) => item.tier !== "capability_gated");
  const capabilityLockedItems = CONSENT_CATALOG_ITEMS.filter(
    (item) => item.tier === "capability_gated",
  );

  const optionalGrantedCount = optionalItems.filter(
    (item) => consents.find((c) => c.purpose === item.purpose)?.granted,
  ).length;
  const lockedCount = capabilityLockedItems.filter(
    (item) => !isConsentPurposeEnabledByCapability(item.purpose, capabilities).allowed,
  ).length;

  const handleToggle = (purpose: (typeof CONSENT_CATALOG_ITEMS)[number]["purpose"]) => {
    setBlockedToast(null);
    const result = toggleConsentPurpose(purpose);
    if (!result.changed && result.blockedReason) {
      setBlockedToast(result.blockedReason);
    }
  };

  const handleSave = async () => {
    setValidationError(null);
    setBlockedToast(null);

    const parsed = consentSubmissionSchema.safeParse({ platformAcknowledged });
    if (!parsed.success) {
      const msg =
        parsed.error.issues[0]?.message ??
        "Please confirm the required platform terms & privacy acknowledgment before saving.";
      setValidationError(msg);
      return;
    }

    await saveConsents({
      serviceMode: effectiveServiceMode,
      liveApiBaseUrl: liveApiBaseUrlOverride,
    });
  };

  return (
    <div data-testid="post-auth-consent-panel" className="space-y-6">
      {/* Contextual Hero Card with Custom Shield Artwork + Live Readiness Strip */}
      <section
        aria-labelledby="consent-page-heading"
        className="relative overflow-hidden rounded-3xl border border-border-interactive/65 bg-card/92 shadow-sm"
      >
        <div className="pointer-events-none absolute inset-0 hidden md:block">
          <Image
            src="/branding/settings/consent-trust.jpg"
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
          <SettingsHeroSparkleLayer kind="consent" />
        </div>

        <div className="relative z-10 max-w-2xl space-y-3 p-6 sm:p-7">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="accent">SEC-003 · Consent Governance</StatusBadge>
            <StatusBadge tone={effectiveServiceMode === "mock" ? "warning" : "info"}>
              {effectiveServiceMode === "mock"
                ? "Local Preview Session Only"
                : "Live Audit Endpoint Required"}
            </StatusBadge>
          </div>

          <h1
            id="consent-page-heading"
            className="font-display text-3xl font-medium tracking-tight text-foreground sm:text-4xl"
          >
            {locale === "en" ? "Post-Authentication Consent" : m.settings.consentTitle}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Control exactly how NaviSuRe uses your verified session data. Mandatory platform
            disclosures are strictly separated from optional features and unverified communication
            channels, and every preference can be revisited at any time in Privacy &amp; Data
            Rights.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border-interactive/75 bg-surface/90 px-3 py-1 font-medium text-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              <span>
                {optionalGrantedCount} of {optionalItems.length} Optional Purposes Enabled
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border-interactive/75 bg-surface/90 px-3 py-1 font-medium text-muted-foreground">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lockedCount} Communication Channels Provider-Locked</span>
            </span>
          </div>
        </div>
      </section>

      {/* Split Governance Architecture: Sticky Platform Baselines Left + Six Granular Purposes Right */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.25fr)] lg:items-start">
        {/* Left Column: Mandatory Platform Acknowledgments & Save Deck */}
        <div className="space-y-4 lg:sticky lg:top-6">
          <section
            aria-labelledby="mandatory-baselines-heading"
            className="rounded-2xl border border-border-interactive/70 bg-surface/95 p-5 shadow-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2
                  id="mandatory-baselines-heading"
                  className="font-display text-xl font-medium text-foreground"
                >
                  Platform Baselines
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Distinct from optional consents — never bundled with marketing or unverified
                  channels.
                </p>
              </div>
              <StatusBadge tone="neutral">Required Layer</StatusBadge>
            </div>

            <div className="mt-4 space-y-3">
              {/* 1. Interactive Mandatory Platform Acknowledgment */}
              {(() => {
                const ackBaseline = CONSENT_PLATFORM_BASELINES[0]!;
                return (
                  <div
                    className={`rounded-xl border p-4 transition-colors ${
                      validationError
                        ? "border-[var(--nsr-error-text)]/60 bg-[var(--nsr-error-bg)]/55"
                        : platformAcknowledged
                          ? "border-primary/40 bg-card"
                          : "border-border-interactive bg-card"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        id="consent-platform-acknowledged"
                        data-testid="consent-platform-ack-checkbox"
                        type="checkbox"
                        checked={platformAcknowledged}
                        onChange={(e) => {
                          setPlatformAcknowledged(e.target.checked);
                          if (e.target.checked) setValidationError(null);
                        }}
                        aria-describedby="consent-platform-ack-desc"
                        className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--nsr-primary)]"
                      />
                      <div className="space-y-1.5">
                        <label
                          htmlFor="consent-platform-acknowledged"
                          className="block cursor-pointer text-xs font-semibold text-foreground"
                        >
                          {ackBaseline.title}{" "}
                          <span className="font-medium text-primary dark:text-accent">
                            ({ackBaseline.tierLabel})
                          </span>
                        </label>
                        <p
                          id="consent-platform-ack-desc"
                          className="text-[11px] leading-relaxed text-muted-foreground"
                        >
                          {ackBaseline.summary}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 2. Non-Toggleable Informational Necessary Processing Baseline */}
              {(() => {
                const sessionBaseline = CONSENT_PLATFORM_BASELINES[1]!;
                return (
                  <div
                    data-testid="consent-necessary-processing-info"
                    className="rounded-xl border border-border bg-elevated/55 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-foreground">{sessionBaseline.title}</p>
                      <StatusBadge tone="info">Informational Only</StatusBadge>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                      {sessionBaseline.summary}
                    </p>
                  </div>
                );
              })()}
            </div>

            {/* Inline Validation / Save States */}
            {validationError ? (
              <div
                role="alert"
                data-testid="consent-validation-error"
                className="mt-4 flex items-start gap-2 rounded-xl border border-[var(--nsr-error-text)]/35 bg-[var(--nsr-error-bg)] p-3 text-xs text-[var(--nsr-error-text)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{validationError}</span>
              </div>
            ) : null}

            {consentSaveStatus === "error" && consentSaveMessage ? (
              <div
                role="alert"
                data-testid="consent-save-error"
                className="mt-4 flex items-start gap-2 rounded-xl border border-[var(--nsr-error-text)]/35 bg-[var(--nsr-error-bg)] p-3 text-xs text-[var(--nsr-error-text)]"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{consentSaveMessage}</span>
              </div>
            ) : null}

            {consentSaveStatus === "saved" && consentSaveMessage ? (
              <div
                role="status"
                data-testid="consent-save-success"
                className="mt-4 space-y-1 rounded-xl border border-[var(--nsr-success-text)]/30 bg-[var(--nsr-success-bg)] p-3 text-xs text-[var(--nsr-success-text)]"
              >
                <p className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{consentSaveMessage}</span>
                </p>
                {consentLastSavedAt ? (
                  <p className="text-[11px] opacity-90">
                    Recorded in browser session at{" "}
                    {new Date(consentLastSavedAt).toLocaleTimeString()} (no live backend audit table
                    connected).
                  </p>
                ) : null}
              </div>
            ) : null}

            {/* Primary Save & Flow Navigation */}
            <div className="mt-5 flex flex-col gap-2.5">
              <Button
                type="button"
                data-testid="consent-save-button"
                disabled={consentSaveStatus === "saving"}
                onClick={() => void handleSave()}
                className="w-full rounded-full"
              >
                {consentSaveStatus === "saving"
                  ? "Saving Consent Preferences..."
                  : "Save Consent Preferences"}
              </Button>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Link
                  href="/settings/privacy"
                  data-testid="consent-go-to-privacy"
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-border-interactive bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-elevated"
                >
                  <span>Privacy &amp; Data Rights</span>
                  <ArrowRight className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                </Link>
                <Link
                  href="/dashboard"
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-border bg-transparent px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-elevated hover:text-foreground"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Customer Dashboard</span>
                </Link>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Six Granular Consent Purposes */}
        <div className="space-y-6">
          {/* Group 1: Optional Consents */}
          <section aria-labelledby="optional-purposes-heading" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2
                  id="optional-purposes-heading"
                  className="font-display text-xl font-medium text-foreground"
                >
                  Optional Analysis &amp; Notifications
                </h2>
                <p className="text-xs text-muted-foreground">
                  Choose any combination independently. Declining never blocks core account access.
                </p>
              </div>
              <span className="text-xs font-medium text-muted-foreground">4 Optional Purposes</span>
            </div>

            <div className="space-y-3">
              {optionalItems.map((item) => {
                const record = consents.find((c) => c.purpose === item.purpose);
                const isGranted = Boolean(record?.granted);

                return (
                  <article
                    key={item.purpose}
                    data-testid={`consent-card-${item.purpose}`}
                    className={`rounded-2xl border p-4 shadow-xs transition-all motion-reduce:transition-none ${
                      isGranted
                        ? "border-primary/40 bg-card/95"
                        : "border-border-interactive/60 bg-card/88"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
                          <StatusBadge tone={isGranted ? "success" : "neutral"}>
                            {isGranted ? "Granted" : "Not Granted"}
                          </StatusBadge>
                        </div>
                        <p className="text-[11px] font-mono text-muted-foreground">
                          Purpose key: {item.purpose}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={isGranted}
                        aria-label={`Toggle ${item.title}`}
                        data-testid={`consent-switch-${item.purpose}`}
                        onClick={() => handleToggle(item.purpose)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nsr-focus-ring)] motion-reduce:transition-none ${
                          isGranted
                            ? "border-primary bg-primary"
                            : "border-border-interactive bg-elevated"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`inline-block h-4 w-4 transform rounded-full bg-[#FFFDFB] shadow-xs transition-transform motion-reduce:transition-none ${
                            isGranted ? "translate-x-5" : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="rounded-xl border border-border/75 bg-surface/85 p-3">
                        <p className="text-[10px] font-semibold tracking-wide text-primary uppercase dark:text-accent">
                          What enabling permits
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-foreground/90">
                          {item.enablesSummary}
                        </p>
                      </div>
                      <div className="rounded-xl border border-border/75 bg-surface/65 p-3">
                        <p className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                          If declined
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                          {item.decliningConsequence}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Group 2: Capability-Locked Communication Consents */}
          <section aria-labelledby="locked-purposes-heading" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2
                  id="locked-purposes-heading"
                  className="font-display text-xl font-medium text-foreground"
                >
                  Capability-Gated Communication Channels
                </h2>
                <p className="text-xs text-muted-foreground">
                  Locked by system capability checks until verified external PSTN telephony and
                  messaging provider integrations are active. (In-browser Multilingual Voice AI via
                  Sarvam + Gemini is already ready above under <strong>ai_advisory</strong>.)
                </p>
              </div>
              <StatusBadge tone="warning">Provider Verification Required</StatusBadge>
            </div>

            {blockedToast ? (
              <div
                role="status"
                className="rounded-xl border border-[var(--nsr-warning-text)]/35 bg-[var(--nsr-warning-bg)] p-3 text-xs text-[var(--nsr-warning-text)]"
              >
                {blockedToast}
              </div>
            ) : null}

            <div className="space-y-3">
              {capabilityLockedItems.map((item) => {
                const record = consents.find((c) => c.purpose === item.purpose);
                const capability = isConsentPurposeEnabledByCapability(item.purpose, capabilities);
                const isGranted = Boolean(record?.granted) && capability.allowed;

                return (
                  <article
                    key={item.purpose}
                    data-testid={`consent-card-${item.purpose}`}
                    className="rounded-2xl border border-border-interactive/65 bg-card/85 p-4"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
                          <StatusBadge tone={capability.allowed ? "success" : "warning"}>
                            {capability.allowed
                              ? isGranted
                                ? "Granted"
                                : "Available"
                              : "Provider Unavailable"}
                          </StatusBadge>
                        </div>
                        <p className="text-[11px] font-mono text-muted-foreground">
                          Purpose key: {item.purpose}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        disabled={!capability.allowed}
                        aria-checked={isGranted}
                        aria-label={`Toggle ${item.title}`}
                        data-testid={`consent-switch-${item.purpose}`}
                        onClick={() => handleToggle(item.purpose)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors motion-reduce:transition-none ${
                          !capability.allowed
                            ? "cursor-not-allowed border-border bg-elevated/70 opacity-60"
                            : isGranted
                              ? "cursor-pointer border-primary bg-primary"
                              : "cursor-pointer border-border-interactive bg-elevated"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`inline-block h-4 w-4 transform rounded-full bg-[#FFFDFB] shadow-xs transition-transform motion-reduce:transition-none ${
                            isGranted ? "translate-x-5" : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>

                    {!capability.allowed && capability.reason ? (
                      <div
                        data-testid={`consent-lock-reason-${item.purpose}`}
                        className="mt-3 flex items-start gap-2 rounded-xl border border-border bg-elevated/75 p-3 text-xs text-muted-foreground"
                      >
                        <Lock
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary dark:text-accent"
                          aria-hidden="true"
                        />
                        <span>{capability.reason}</span>
                      </div>
                    ) : null}

                    <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="rounded-xl border border-border/75 bg-surface/85 p-3">
                        <p className="text-[10px] font-semibold tracking-wide text-primary uppercase dark:text-accent">
                          What enabling permits
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-foreground/90">
                          {item.enablesSummary}
                        </p>
                      </div>
                      <div className="rounded-xl border border-border/75 bg-surface/65 p-3">
                        <p className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                          Current status meaning
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                          {item.decliningConsequence}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
