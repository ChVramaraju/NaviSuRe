"use client";

import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileJson2,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import Image from "next/image";
import { useAppMessages } from "@/i18n/useAppMessages";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { getServiceMode } from "@/services/service-provider";
import {
  accountDeletionRequestSchema,
  CONSENT_CATALOG_ITEMS,
  DELETION_REASON_OPTIONS,
  isConsentPurposeEnabledByCapability,
} from "../../model/customerSettingsSchemas";

interface DeletionFormValues {
  reason: string;
  confirmationPhrase: string;
  acknowledgedConsequences: boolean;
}
import { useCustomerWorkspaceStore } from "../../store/useCustomerWorkspaceStore";
import { SettingsHeroSparkleLayer } from "./SettingsHeroSparkleLayer";

const EXPORT_INCLUDED_FIELDS = [
  "exportedAt (ISO generation timestamp)",
  'dataOrigin ("local_preview_only" vs live marker)',
  "disclaimer (honest Local Preview boundary notice)",
  "accountProfile (6 workspace profile preference fields)",
  "platformAcknowledged (terms & privacy boolean flag)",
  "consents (8 ConsentPurpose statuses & updated timestamps)",
] as const;

const EXPORT_EXCLUDED_ITEMS = [
  "Onboarding Categories A–D financial & dependent discovery data",
  "Authentication credentials, passwords & session tokens",
  "Security audit logs & IP/device event history",
  "PolicyLens uploaded documents & OCR artifacts",
  "Financial Engine calculation runs (HLV / Needs / FutureShield)",
  "AI conversation history & agent reasoning traces",
  "Voice AI call recordings & transcripts",
  "Advisor appointment records & follow-up notes",
] as const;

const LIVE_EXPORT_INCLUDED_FIELDS = [
  "exportedAt (ISO generation timestamp)",
  'dataOrigin ("live_verified" provenance marker)',
  "accountProfile (verified PostgreSQL user & locale preferences)",
  "platformAcknowledged (terms & privacy boolean flag)",
  "consents (8 ConsentPurpose statuses & audit timestamps)",
  "financialRuns / policyAnalyses / appointments summaries",
] as const;

const LIVE_EXPORT_EXCLUDED_ITEMS = [
  "Authentication credentials, passwords & session tokens",
  "Private internal security logs & other users' data",
  "Raw uploaded file binaries (downloaded via signed URLs)",
] as const;

export interface PrivacyRightsPanelProps {
  serviceModeOverride?: "mock" | "live";
  liveApiBaseUrlOverride?: string;
}

export function PrivacyRightsPanel({
  serviceModeOverride,
  liveApiBaseUrlOverride,
}: PrivacyRightsPanelProps) {
  const { locale, m } = useAppMessages();
  const effectiveServiceMode = serviceModeOverride ?? getServiceMode();
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [blockedReason, setBlockedReason] = useState<string | null>(null);

  const platformAcknowledged = useCustomerWorkspaceStore((s) => s.platformAcknowledged);
  const consents = useCustomerWorkspaceStore((s) => s.consents);
  const capabilities = useCustomerWorkspaceStore((s) => s.capabilities);
  const consentSaveStatus = useCustomerWorkspaceStore((s) => s.consentSaveStatus);
  const consentSaveMessage = useCustomerWorkspaceStore((s) => s.consentSaveMessage);
  const consentLastSavedAt = useCustomerWorkspaceStore((s) => s.consentLastSavedAt);
  const exportStatus = useCustomerWorkspaceStore((s) => s.exportStatus);
  const exportMessage = useCustomerWorkspaceStore((s) => s.exportMessage);
  const lastExportBundle = useCustomerWorkspaceStore((s) => s.lastExportBundle);
  const deletionStatus = useCustomerWorkspaceStore((s) => s.deletionStatus);
  const deletionMode = useCustomerWorkspaceStore((s) => s.deletionMode);
  const deletionMessage = useCustomerWorkspaceStore((s) => s.deletionMessage);
  const deletionReferenceId = useCustomerWorkspaceStore((s) => s.deletionReferenceId);

  const setPlatformAcknowledged = useCustomerWorkspaceStore((s) => s.setPlatformAcknowledged);
  const toggleConsentPurpose = useCustomerWorkspaceStore((s) => s.toggleConsentPurpose);
  const saveConsents = useCustomerWorkspaceStore((s) => s.saveConsents);
  const generatePrivacyExport = useCustomerWorkspaceStore((s) => s.generatePrivacyExport);
  const requestAccountDeletion = useCustomerWorkspaceStore((s) => s.requestAccountDeletion);
  const withdrawSimulatedDeletion = useCustomerWorkspaceStore((s) => s.withdrawSimulatedDeletion);

  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    reset: resetDeletionForm,
    formState: { errors },
  } = useForm<DeletionFormValues>({
    defaultValues: {
      reason: DELETION_REASON_OPTIONS[0],
      confirmationPhrase: "",
      acknowledgedConsequences: false,
    },
  });

  const grantedCount = consents.filter((c) => c.granted).length;
  const revokedCount = CONSENT_CATALOG_ITEMS.filter((item) => {
    const cap = isConsentPurposeEnabledByCapability(item.purpose, capabilities);
    const rec = consents.find((c) => c.purpose === item.purpose);
    return cap.allowed && !rec?.granted;
  }).length;
  const unavailableCount = CONSENT_CATALOG_ITEMS.filter(
    (item) => !isConsentPurposeEnabledByCapability(item.purpose, capabilities).allowed,
  ).length;

  const handleToggleConsent = (purpose: (typeof CONSENT_CATALOG_ITEMS)[number]["purpose"]) => {
    setBlockedReason(null);
    const result = toggleConsentPurpose(purpose);
    if (!result.changed && result.blockedReason) {
      setBlockedReason(result.blockedReason);
    }
  };

  const handleSaveConsents = async () => {
    setBlockedReason(null);
    await saveConsents({
      serviceMode: effectiveServiceMode,
      liveApiBaseUrl: liveApiBaseUrlOverride,
    });
  };

  const handleGenerateExport = async () => {
    setDownloadNotice(null);
    await generatePrivacyExport({
      serviceMode: effectiveServiceMode,
      liveApiBaseUrl: liveApiBaseUrlOverride,
    });
  };

  const handleDownloadJson = () => {
    if (!lastExportBundle || typeof window === "undefined") return;
    const jsonString = JSON.stringify(lastExportBundle, null, 2);
    const blob = new Blob([jsonString], { type: "application/json" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const fileName =
      effectiveServiceMode === "live"
        ? "navisure-live-privacy-export.json"
        : "navisure-local-preview-privacy-export.json";
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
    setDownloadNotice(
      effectiveServiceMode === "live"
        ? `Downloaded ${fileName} (live PostgreSQL DPDP export bundle).`
        : `Downloaded ${fileName} (partial Local Preview session snapshot only).`,
    );
  };

  const onSubmitDeletion = async (values: DeletionFormValues) => {
    clearErrors();
    const parsed = accountDeletionRequestSchema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (
          field === "reason" ||
          field === "confirmationPhrase" ||
          field === "acknowledgedConsequences"
        ) {
          setError(field, { type: "manual", message: issue.message });
        }
      }
      return;
    }

    await requestAccountDeletion(parsed.data, {
      serviceMode: effectiveServiceMode,
      liveApiBaseUrl: liveApiBaseUrlOverride,
    });
  };

  const handleWithdrawDeletion = () => {
    withdrawSimulatedDeletion();
    resetDeletionForm({
      reason: DELETION_REASON_OPTIONS[0],
      confirmationPhrase: "",
      acknowledgedConsequences: false,
    });
  };

  return (
    <div data-testid="privacy-rights-panel" className="space-y-6">
      {/* Editorial Privacy Hero Header with Custom Keyhole Vault Artwork */}
      <section
        aria-labelledby="privacy-page-heading"
        className="relative overflow-hidden rounded-3xl border border-border-interactive/65 bg-card/92 shadow-sm"
      >
        <div className="pointer-events-none absolute inset-0 hidden md:block">
          <Image
            src="/branding/settings/privacy-vault.jpg"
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
          <SettingsHeroSparkleLayer kind="privacy" />
        </div>

        <div className="relative z-10 max-w-2xl space-y-3 p-6 sm:p-7">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="accent">SEC-003 · Privacy &amp; Data Rights</StatusBadge>
            <StatusBadge tone={effectiveServiceMode === "mock" ? "warning" : "info"}>
              {effectiveServiceMode === "mock"
                ? "Local Preview Mode · Browser Session Only"
                : "Live Privacy Service Mode"}
            </StatusBadge>
          </div>

          <h1
            id="privacy-page-heading"
            className="font-display text-3xl font-medium tracking-tight text-foreground sm:text-4xl"
          >
            {locale === "en" ? "Privacy & Data Rights" : m.settings.privacyTitle}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {effectiveServiceMode === "live"
              ? "Manage your PostgreSQL-enforced consent purposes individually, generate a live DPDP JSON data export, or submit a safeguarded account deletion request logged to WORM audit history."
              : "Inspect active permissions, revoke optional consent purposes individually, inspect a transparent partial Local Preview JSON export, or test deletion request safeguards. Persistent audit logging and server deletion execute only once Stage 2 backend APIs are connected."}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border-interactive/75 bg-surface/90 px-3 py-1 font-medium text-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              <span>{grantedCount} Granted</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border-interactive/75 bg-surface/90 px-3 py-1 font-medium text-muted-foreground">
              <span>{revokedCount} Revoked / Inactive</span>
            </span>
            <span
              data-testid="browser-voice-readiness-pill"
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-700/35 bg-[var(--nsr-success-bg)]/70 px-3 py-1 font-medium text-[var(--nsr-success-text)]"
            >
              <span>Browser Multilingual Voice AI (Sarvam + Gemini): Available</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border-interactive/75 bg-surface/90 px-3 py-1 font-medium text-muted-foreground">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{unavailableCount} Telephony / External Provider Unavailable</span>
            </span>
          </div>
        </div>
      </section>

      {/* Zone 1: Full-Width Granular Consent Ledger & Revocation */}
      <section
        aria-labelledby="consent-ledger-heading"
        data-testid="privacy-consent-ledger"
        className="rounded-3xl border border-border-interactive/65 bg-card/94 p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="consent-ledger-heading"
              className="font-display text-2xl font-medium text-foreground"
            >
              Consent Ledger &amp; Revocation
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {effectiveServiceMode === "live"
                ? "Granting or revoking optional purposes updates your PostgreSQL consent ledger across Consent Checklist, Dashboard, Financial Engine, and PolicyLens immediately."
                : "Granting or revoking optional purposes updates shared session state across Consent Checklist and Dashboard immediately; permanent audit logs connect in Stage 2."}
            </p>
          </div>
          <Link
            href="/onboarding/consent"
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full border border-border-interactive bg-surface px-4 text-xs font-medium text-foreground transition-colors hover:bg-elevated"
          >
            <span>Open Guided Consent Checklist</span>
          </Link>
        </div>

        {blockedReason ? (
          <div
            role="status"
            className="mt-4 rounded-xl border border-[var(--nsr-warning-text)]/35 bg-[var(--nsr-warning-bg)] p-3 text-xs text-[var(--nsr-warning-text)]"
          >
            {blockedReason}
          </div>
        ) : null}

        <div className="mt-4 divide-y divide-border/75 rounded-2xl border border-border bg-surface/75">
          {CONSENT_CATALOG_ITEMS.map((item) => {
            const record = consents.find((c) => c.purpose === item.purpose);
            const capability = isConsentPurposeEnabledByCapability(item.purpose, capabilities);
            const isGranted = Boolean(record?.granted) && capability.allowed;
            const statusLabel = !capability.allowed
              ? "Provider Unavailable"
              : isGranted
                ? "Granted"
                : "Revoked";
            const statusTone = !capability.allowed
              ? "warning"
              : isGranted
                ? "success"
                : "neutral";
            const timestampDisplay = record?.updatedAt
              ? new Date(record.updatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
              : consentLastSavedAt
                ? new Date(consentLastSavedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
                : "Not modified in session";

            return (
              <div
                key={item.purpose}
                data-testid={`ledger-row-${item.purpose}`}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-foreground">{item.title}</p>
                    <StatusBadge tone={statusTone}>{statusLabel}</StatusBadge>
                  </div>
                  <p className="text-xs text-muted-foreground">{item.enablesSummary}</p>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                    <span>
                      Provider:{" "}
                      <strong className="font-medium text-foreground">
                        {item.purpose === "ai_advisory"
                          ? "Browser Voice AI (Sarvam + Gemini) & AI Gateway Ready"
                          : capability.allowed
                            ? "Available in Workspace"
                            : item.purpose === "voice_calling"
                              ? "PSTN Telephony Locked (Compliance Pending)"
                              : "Unverified / Unavailable"}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Updated: {timestampDisplay}</span>
                  </div>
                  {!capability.allowed && capability.reason ? (
                    <p className="pt-0.5 text-[11px] text-[var(--nsr-warning-text)]">
                      {capability.reason}
                    </p>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-3 self-end sm:self-center">
                  <button
                    type="button"
                    role="switch"
                    disabled={!capability.allowed}
                    aria-checked={isGranted}
                    aria-label={`${isGranted ? "Revoke" : "Grant"} ${item.title}`}
                    data-testid={`ledger-switch-${item.purpose}`}
                    onClick={() => handleToggleConsent(item.purpose)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nsr-focus-ring)] motion-reduce:transition-none ${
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
              </div>
            );
          })}
        </div>

        {/* Save Bar & Required Platform Acknowledgment Notice */}
        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-border bg-elevated/45 p-4 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-foreground">
            <input
              type="checkbox"
              data-testid="privacy-ledger-ack-checkbox"
              checked={platformAcknowledged}
              onChange={(e) => setPlatformAcknowledged(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--nsr-primary)]"
            />
            <span>
              <strong>Required Platform Acknowledgment:</strong>{" "}
              {effectiveServiceMode === "live"
                ? "Confirm DPDP privacy & platform boundaries before recording consent changes."
                : "Confirm Local Preview / Privacy boundaries before recording consent changes."}
            </span>
          </label>

          <Button
            type="button"
            data-testid="privacy-save-consents-btn"
            disabled={consentSaveStatus === "saving"}
            onClick={() => void handleSaveConsents()}
            className="shrink-0 rounded-full"
          >
            {consentSaveStatus === "saving" ? "Saving Changes..." : "Save Consent Changes"}
          </Button>
        </div>

        {consentSaveStatus === "error" && consentSaveMessage ? (
          <div
            role="alert"
            data-testid="privacy-consent-error"
            className="mt-3 flex items-start gap-2 rounded-xl border border-[var(--nsr-error-text)]/35 bg-[var(--nsr-error-bg)] p-3 text-xs text-[var(--nsr-error-text)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{consentSaveMessage}</span>
          </div>
        ) : null}

        {consentSaveStatus === "saved" && consentSaveMessage ? (
          <div
            role="status"
            data-testid="privacy-consent-success"
            className="mt-3 flex items-start gap-2 rounded-xl border border-[var(--nsr-success-text)]/30 bg-[var(--nsr-success-bg)] p-3 text-xs text-[var(--nsr-success-text)]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{consentSaveMessage}</span>
          </div>
        ) : null}
      </section>

      {/* Zone 2 & Zone 3: Split Data Export & Deletion Safeguards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
        {/* Left Deck: Partial Local Preview JSON Data Export */}
        <section
          aria-labelledby="privacy-export-heading"
          data-testid="privacy-export-section"
          className="flex flex-col gap-4 rounded-3xl border border-border-interactive/65 bg-card/94 p-5 shadow-xs sm:p-6"
        >
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-elevated text-primary dark:text-accent">
                  <FileJson2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2
                  id="privacy-export-heading"
                  className="font-display text-xl font-medium text-foreground"
                >
                  Privacy Data Export
                </h2>
              </div>
              <StatusBadge tone={effectiveServiceMode === "live" ? "success" : "warning"}>
                {effectiveServiceMode === "live"
                  ? "Live DPDP Data Export"
                  : "Partial Local Preview Session Snapshot"}
              </StatusBadge>
            </div>

            <p className="text-xs leading-relaxed text-muted-foreground">
              {effectiveServiceMode === "live" ? (
                <>
                  Exports your verified PostgreSQL profile, consent history, financial runs, and
                  PolicyLens analyses as a downloadable JSON bundle.
                </>
              ) : (
                <>
                  Generates a structured JSON bundle from your current browser workspace session only.
                  This is strictly a{" "}
                  <strong className="text-foreground">partial Local Preview session snapshot</strong>{" "}
                  — it is <strong>not</strong> a complete account-data export or live PostgreSQL archive.
                </>
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-border bg-surface/85 p-3.5">
              <p className="text-[11px] font-semibold tracking-wide text-primary uppercase dark:text-accent">
                {effectiveServiceMode === "live"
                  ? "Included in Live Export"
                  : "Included in Preview Export"}
              </p>
              <ul className="mt-2 space-y-1 text-[11px] text-foreground/90">
                {(effectiveServiceMode === "live"
                  ? LIVE_EXPORT_INCLUDED_FIELDS
                  : EXPORT_INCLUDED_FIELDS
                ).map((field) => (
                  <li key={field} className="flex items-start gap-1.5">
                    <span aria-hidden="true">•</span>
                    <span>{field}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-border bg-elevated/45 p-3.5">
              <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                {effectiveServiceMode === "live"
                  ? "Protected / Excluded from JSON"
                  : "Excluded / Not Connected Yet"}
              </p>
              <ul className="mt-2 space-y-1 text-[11px] text-muted-foreground">
                {(effectiveServiceMode === "live"
                  ? LIVE_EXPORT_EXCLUDED_ITEMS
                  : EXPORT_EXCLUDED_ITEMS
                ).map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <span aria-hidden="true">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              data-testid="privacy-generate-export-btn"
              disabled={exportStatus === "saving"}
              onClick={() => void handleGenerateExport()}
              className="rounded-full"
            >
              {exportStatus === "saving"
                ? "Generating Snapshot..."
                : "Generate Privacy Export (JSON)"}
            </Button>

            {lastExportBundle ? (
              <Button
                type="button"
                variant="outline"
                data-testid="privacy-download-export-btn"
                onClick={handleDownloadJson}
                className="rounded-full"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download JSON Snapshot</span>
              </Button>
            ) : null}
          </div>

          {exportStatus === "error" && exportMessage ? (
            <div
              role="alert"
              data-testid="privacy-export-error"
              className="flex items-start gap-2 rounded-xl border border-[var(--nsr-error-text)]/35 bg-[var(--nsr-error-bg)] p-3 text-xs text-[var(--nsr-error-text)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{exportMessage}</span>
            </div>
          ) : null}

          {exportStatus === "saved" && exportMessage ? (
            <div
              role="status"
              data-testid="privacy-export-success"
              className="flex items-start gap-2 rounded-xl border border-[var(--nsr-success-text)]/30 bg-[var(--nsr-success-bg)] p-3 text-xs text-[var(--nsr-success-text)]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{downloadNotice ?? exportMessage}</span>
            </div>
          ) : null}

          {lastExportBundle ? (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-muted-foreground">
                Formatted Preview Output ({lastExportBundle.dataOrigin})
              </p>
              <pre
                tabIndex={0}
                role="region"
                aria-label={
                  effectiveServiceMode === "live"
                    ? "Formatted Live DPDP JSON export output"
                    : "Formatted Local Preview JSON export output"
                }
                data-testid="privacy-export-json-preview"
                className="max-h-64 overflow-auto rounded-2xl border border-border bg-surface p-3.5 text-[11px] leading-relaxed text-foreground focus-visible:outline-2 focus-visible:outline-[var(--nsr-focus-ring)]"
              >
                {JSON.stringify(lastExportBundle, null, 2)}
              </pre>
            </div>
          ) : null}
        </section>

        {/* Right Deck: Account Deletion Safeguards */}
        <section
          aria-labelledby="account-deletion-heading"
          data-testid="privacy-deletion-section"
          className="flex flex-col gap-4 rounded-3xl border border-primary/35 bg-card/94 p-5 shadow-xs sm:p-6 dark:border-primary/45"
        >
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-primary/25 bg-[var(--nsr-error-bg)] text-[var(--nsr-error-text)]">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2
                  id="account-deletion-heading"
                  className="font-display text-xl font-medium text-foreground"
                >
                  Account Deletion Request
                </h2>
              </div>
              <StatusBadge tone="error">Safeguarded Operation</StatusBadge>
            </div>

            <div className="rounded-2xl border border-[var(--nsr-warning-text)]/30 bg-[var(--nsr-warning-bg)]/85 p-3.5 text-xs leading-relaxed text-[var(--nsr-warning-text)]">
              <p className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {effectiveServiceMode === "live"
                    ? "Deletion Consequences & Audit Retention"
                    : "Deletion Consequences & Local Preview Boundary"}
                </span>
              </p>
              <p className="mt-1">
                {effectiveServiceMode === "live" ? (
                  <>
                    Submitting a verified deletion request records an auditable DPDP request in
                    PostgreSQL and queues erasure of your profile, onboarding records, and
                    PolicyLens uploads subject to statutory audit retention rules.
                  </>
                ) : (
                  <>
                    Once Stage 2 backend deletion is active, submitting a verified deletion request
                    queues erasure of your profile, onboarding records, PolicyLens uploads, and
                    preferences subject to statutory audit retention rules. In{" "}
                    <strong>Local Preview (Mock Mode)</strong>, this workflow creates a simulated
                    reference only — <strong>no real account or database record is deleted</strong>.
                  </>
                )}
              </p>
            </div>
          </div>

          {deletionMode === "local_preview_only" || deletionMode === "saved_live" ? (
            <div
              role="status"
              data-testid="privacy-deletion-receipt"
              className="space-y-3 rounded-2xl border border-border-interactive bg-surface p-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge tone={deletionMode === "local_preview_only" ? "warning" : "info"}>
                  {deletionMode === "local_preview_only"
                    ? "Simulated Request Only (Local Preview)"
                    : "Live Request Queued"}
                </StatusBadge>
                {deletionReferenceId ? (
                  <span
                    data-testid="privacy-deletion-reference"
                    className="font-mono text-[11px] text-muted-foreground"
                  >
                    Ref: {deletionReferenceId}
                  </span>
                ) : null}
              </div>

              <p className="leading-relaxed text-foreground">{deletionMessage}</p>

              <Button
                type="button"
                variant="outline"
                data-testid="privacy-withdraw-deletion-btn"
                onClick={handleWithdrawDeletion}
                className="rounded-full"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {deletionMode === "saved_live"
                    ? "Withdraw Deletion Request"
                    : "Withdraw Simulated Deletion Request"}
                </span>
              </Button>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit(onSubmitDeletion)}
              noValidate
              className="space-y-4"
              data-testid="privacy-deletion-form"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="deletion-reason"
                  className="block text-xs font-semibold text-foreground"
                >
                  Reason for deletion request <span aria-hidden="true">*</span>
                </label>
                <select
                  id="deletion-reason"
                  data-testid="deletion-reason-select"
                  {...register("reason")}
                  className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-xs text-foreground focus:outline-2 focus:outline-[var(--nsr-focus-ring)]"
                >
                  {DELETION_REASON_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
                {errors.reason ? (
                  <p role="alert" className="text-[11px] text-[var(--nsr-error-text)]">
                    {errors.reason.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-start gap-2.5 rounded-xl border border-border bg-surface/85 p-3">
                  <input
                    id="deletion-ack-consequences"
                    data-testid="deletion-ack-checkbox"
                    type="checkbox"
                    {...register("acknowledgedConsequences")}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--nsr-primary)]"
                  />
                  <label
                    htmlFor="deletion-ack-consequences"
                    className="cursor-pointer text-xs leading-relaxed text-foreground"
                  >
                    {effectiveServiceMode === "live"
                      ? "I understand that submitting this verified request queues erasure of my account data subject to statutory audit retention rules."
                      : "I understand the erasure consequences in a live system and confirm this Local Preview test does not delete any external account."}
                  </label>
                </div>
                {errors.acknowledgedConsequences ? (
                  <p role="alert" className="text-[11px] text-[var(--nsr-error-text)]">
                    {errors.acknowledgedConsequences.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="deletion-confirmation-phrase"
                  className="block text-xs font-semibold text-foreground"
                >
                  Type{" "}
                  <code className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[11px]">
                    DELETE MY ACCOUNT
                  </code>{" "}
                  to confirm <span aria-hidden="true">*</span>
                </label>
                <input
                  id="deletion-confirmation-phrase"
                  data-testid="deletion-phrase-input"
                  type="text"
                  autoComplete="off"
                  placeholder="DELETE MY ACCOUNT"
                  {...register("confirmationPhrase")}
                  className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-xs text-foreground placeholder:text-muted-foreground/70 focus:outline-2 focus:outline-[var(--nsr-focus-ring)]"
                />
                {errors.confirmationPhrase ? (
                  <p
                    role="alert"
                    data-testid="deletion-phrase-error"
                    className="text-[11px] text-[var(--nsr-error-text)]"
                  >
                    {errors.confirmationPhrase.message}
                  </p>
                ) : null}
              </div>

              {deletionStatus === "error" && deletionMessage ? (
                <div
                  role="alert"
                  data-testid="privacy-deletion-error"
                  className="flex items-start gap-2 rounded-xl border border-[var(--nsr-error-text)]/35 bg-[var(--nsr-error-bg)] p-3 text-xs text-[var(--nsr-error-text)]"
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{deletionMessage}</span>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <Button
                  type="submit"
                  variant="secondary"
                  data-testid="deletion-submit-btn"
                  disabled={deletionStatus === "saving"}
                  className="rounded-full bg-[var(--nsr-error-bg)] text-[var(--nsr-error-text)] hover:opacity-90"
                >
                  {deletionStatus === "saving"
                    ? "Submitting Request..."
                    : effectiveServiceMode === "mock"
                      ? "Simulate Account Deletion Request"
                      : "Submit Deletion Request"}
                </Button>

                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back to Dashboard</span>
                </Link>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
