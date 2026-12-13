"use client";

import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  Info,
  Loader2,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import type { PendingExtractionCandidate } from "../ai/mockExtractionAdapter";
import {
  evaluateOnboardingSubmissionReadiness,
  onboardingConfirmationSchema,
} from "../model/onboardingF4DSchemas";
import type {
  ExtractionProvenanceRecord,
  OnboardingCategoryKey,
  SharedOnboardingRecord,
} from "../model/onboardingState";
import type { OnboardingSubmissionState } from "../store/useOnboardingStore";

export interface OnboardingConfirmationGateProps {
  record: SharedOnboardingRecord;
  extractions: ExtractionProvenanceRecord[];
  pendingExtractions: PendingExtractionCandidate[];
  submissionState: OnboardingSubmissionState;
  submissionMessage: string | null;
  submissionReferenceId: string | null;
  serviceMode: "mock" | "live";
  onConfirmSubmit: () => Promise<void>;
  onResetFeedback: () => void;
  onResolvePendingExtractions: (category: OnboardingCategoryKey) => void;
  onEditInManual: (category: OnboardingCategoryKey) => void;
}

export function OnboardingConfirmationGate({
  record,
  extractions,
  pendingExtractions,
  submissionState,
  submissionMessage,
  submissionReferenceId,
  serviceMode,
  onConfirmSubmit,
  onResetFeedback,
  onResolvePendingExtractions,
  onEditInManual,
}: OnboardingConfirmationGateProps) {
  const [attested, setAttested] = useState(false);
  const [attestationError, setAttestationError] = useState<string | null>(null);

  const readiness = useMemo(
    () => evaluateOnboardingSubmissionReadiness(record, pendingExtractions),
    [record, pendingExtractions],
  );

  const isConfirmed = record.confirmation.customerConfirmed;
  const isLocalPreviewOnly = record.confirmation.persistenceStatus === "local_preview_only";
  const isSubmitting = submissionState === "submitting";

  const handleSubmitConfirmation = async () => {
    const parsed = onboardingConfirmationSchema.safeParse({ customerAttested: attested });
    if (!parsed.success) {
      setAttestationError(
        parsed.error.issues[0]?.message ??
          "Please confirm that you have reviewed these details before saving.",
      );
      return;
    }
    setAttestationError(null);
    await onConfirmSubmit();
  };

  if (isConfirmed) {
    return (
      <div
        data-testid="onboarding-confirmation-complete"
        role="status"
        className="space-y-4 rounded-xl border border-border-interactive bg-elevated/95 p-5 text-xs"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            {isLocalPreviewOnly ? (
              <Eye
                className="mt-0.5 h-5 w-5 shrink-0 text-primary dark:text-accent"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className="mt-0.5 h-5 w-5 shrink-0 text-[var(--nsr-success-text)]"
                aria-hidden="true"
              />
            )}
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-foreground">
                  {isLocalPreviewOnly
                    ? "Onboarding Confirmed in Local Preview"
                    : "Onboarding Profile Confirmed & Saved"}
                </h3>
                <StatusBadge tone={isLocalPreviewOnly ? "warning" : "success"}>
                  {isLocalPreviewOnly
                    ? "Local Preview Only · No Live DB Write"
                    : "Saved Live"}
                </StatusBadge>
              </div>
              <p className="leading-relaxed text-muted-foreground">
                {submissionMessage ??
                  "Your reviewed onboarding answers have been confirmed in this preview session."}
              </p>
            </div>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-card/85 p-3.5 sm:grid-cols-2">
          <div>
            <dt className="text-[11px] text-muted-foreground">Shared profile coverage</dt>
            <dd className="mt-0.5 font-semibold text-foreground">
              {readiness.addressedCount} of {readiness.totalFields} fields captured
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-muted-foreground">Confirmation timestamp</dt>
            <dd className="mt-0.5 font-mono text-[11px] text-foreground">
              {record.confirmation.confirmedAt ?? "Recorded in session"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-muted-foreground">Persistence status</dt>
            <dd className="mt-0.5 font-medium text-foreground">
              {record.confirmation.persistenceStatus}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-muted-foreground">Session reference / AI confirmations</dt>
            <dd className="mt-0.5 font-mono text-[11px] text-foreground">
              {submissionReferenceId ?? "preview"} · {extractions.length} AI confirmed
            </dd>
          </div>
        </dl>

        {readiness.notProvidedFields.length > 0 ? (
          <p className="text-[11px] text-muted-foreground">
            Disclosed as Not Provided ({readiness.notProvidedFields.length}):{" "}
            {readiness.notProvidedFields
              .slice(0, 6)
              .map((item) => `${item.categoryCode}: ${item.label}`)
              .join(", ")}
            {readiness.notProvidedFields.length > 6
              ? `, +${readiness.notProvidedFields.length - 6} more`
              : ""}
            .
          </p>
        ) : null}

        <div className="flex items-start gap-2 rounded-lg border border-border bg-surface/85 px-3 py-2 text-[11px] text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary dark:text-accent" aria-hidden="true" />
          <span>
            {isLocalPreviewOnly
              ? "Local Preview notice: Continuing takes you to the Stage F0 Customer Workspace shell (/dashboard). Editing any category above automatically clears confirmation so you can re-verify changes."
              : "Editing any category above automatically clears confirmation so you can re-verify changes before saving again."}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onEditInManual("personal")}
          >
            Review or Edit Sections
          </Button>
          <Link
            href="/dashboard"
            data-testid="continue-to-dashboard"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:opacity-90 motion-reduce:transition-none"
          >
            <span>
              {isLocalPreviewOnly
                ? "Continue to Customer Dashboard (Local Preview)"
                : "Continue to Customer Dashboard"}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="onboarding-confirmation-gate"
      className="space-y-4 rounded-xl border border-border-interactive bg-elevated/90 p-5 text-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-foreground">
              Explicit Customer Confirmation &amp; Save Gate (Gate F4-D)
            </h3>
            <p className="leading-relaxed text-muted-foreground">
              Shared progress: <strong className="text-foreground">{readiness.addressedCount}</strong>{" "}
              of {readiness.totalFields} fields addressed ({readiness.unknownFieldsCount} Unknown ·{" "}
              {readiness.zeroFieldsCount} Explicitly Zero · {extractions.length} AI confirmed).
            </p>
          </div>
        </div>
        <StatusBadge tone={serviceMode === "mock" ? "warning" : "info"}>
          {serviceMode === "mock" ? "Local Preview Mode · Mock Persistence" : "Live Persistence Mode"}
        </StatusBadge>
      </div>

      {/* Category Summary Pills */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {readiness.categorySummary.map((cat) => (
          <div key={cat.key} className="rounded-lg border border-border bg-surface/85 px-3 py-2">
            <p className="font-semibold text-foreground">
              {cat.code}. {cat.title}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {cat.addressed} of {cat.total} addressed
            </p>
          </div>
        ))}
      </div>

      {/* Q1 Honest Not Provided Disclosure */}
      {readiness.notProvidedFields.length > 0 ? (
        <div
          data-testid="not-provided-disclosure"
          className="rounded-lg border border-border bg-surface/80 p-3 text-[11px] text-muted-foreground"
        >
          <p className="font-medium text-foreground">
            Remaining Not Provided fields ({readiness.notProvidedFields.length}) — transparently
            disclosed:
          </p>
          <p className="mt-1 leading-relaxed">
            {readiness.notProvidedFields
              .map((item) => `${item.categoryCode}. ${item.label}`)
              .join(" · ")}
          </p>
          <p className="mt-1">
            You are never forced to guess missing values. Use <strong>Edit in Text</strong> or{" "}
            <strong>Discuss with AI</strong> above if you want to update any item, or confirm below
            with these disclosures intact.
          </p>
        </div>
      ) : null}

      {/* Q2 Pending AI Extraction Blocker */}
      {readiness.pendingCount > 0 ? (
        <div
          role="alert"
          data-testid="pending-extractions-blocker"
          className="flex flex-col gap-2.5 rounded-lg border border-[var(--nsr-warning-text)]/40 bg-[var(--nsr-warning-bg)] p-3.5 text-[var(--nsr-warning-text)] sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="font-semibold">
                {readiness.pendingCount} pending AI{" "}
                {readiness.pendingCount === 1 ? "suggestion" : "suggestions"} require your review
              </p>
              <p className="text-[11px]">
                Accept or dismiss every pending suggestion in Talk to NaviSuRe before confirming.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="resolve-pending-extractions-btn"
            onClick={() =>
              onResolvePendingExtractions(readiness.firstPendingCategory ?? "personal")
            }
          >
            Review Pending Suggestions ({readiness.pendingCount})
          </Button>
        </div>
      ) : null}

      {/* Q1 Minimum Core Blocker */}
      {!readiness.minimumCoreMet ? (
        <div
          role="alert"
          data-testid="minimum-core-blocker"
          className="flex items-start gap-2 rounded-lg border border-[var(--nsr-warning-text)]/40 bg-[var(--nsr-warning-bg)] p-3 text-[var(--nsr-warning-text)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            Share minimum core information (at least 4 captured fields across your profile or
            financial context) before confirming your onboarding profile.
          </p>
        </div>
      ) : null}

      {/* Live Persistence / Submission Error Banner */}
      {submissionState === "error" && submissionMessage ? (
        <div
          role="alert"
          data-testid="onboarding-submit-error"
          className="flex flex-col gap-2 rounded-lg border border-[var(--nsr-error-text)]/40 bg-[var(--nsr-error-bg)] p-3.5 text-[var(--nsr-error-text)] sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{submissionMessage}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              onResetFeedback();
              void handleSubmitConfirmation();
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      ) : null}

      {/* Explicit Customer Attestation & Submit */}
      <div className="space-y-3 border-t border-border pt-3">
        <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-surface/90 p-3">
          <input
            type="checkbox"
            checked={attested}
            data-testid="confirmation-attestation-checkbox"
            onChange={(e) => {
              setAttested(e.target.checked);
              if (e.target.checked) setAttestationError(null);
            }}
            className="mt-0.5 h-4 w-4 shrink-0 rounded accent-primary"
          />
          <span className="leading-relaxed text-foreground">
            I confirm I have reviewed my shared onboarding profile above, including any entries
            preserved as <strong>Unknown (Not Zero)</strong>, <strong>Explicitly Zero</strong>, or{" "}
            <strong>Not Provided</strong>.
          </span>
        </label>

        {attestationError ? (
          <p role="alert" data-testid="attestation-error" className="text-xs text-[var(--nsr-error-text)]">
            {attestationError}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {serviceMode === "mock"
                ? "Confirming saves in this Local Preview session only (no PostgreSQL write)."
                : "Confirming submits your reviewed onboarding snapshot to the persistence service."}
            </span>
          </p>

          <Button
            type="button"
            disabled={!readiness.canConfirm || isSubmitting}
            aria-busy={isSubmitting}
            data-testid="confirm-submit-onboarding"
            onClick={() => void handleSubmitConfirmation()}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Saving Confirmation...</span>
              </>
            ) : (
              <>
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                <span>
                  {serviceMode === "mock"
                    ? "Confirm & Save in Local Preview"
                    : "Confirm & Save Onboarding Profile"}
                </span>
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
