"use client";

import { AlertCircle, ArrowLeft, CheckCircle2, Info, ShieldCheck, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";

export type VerificationStatusMode = "live_provider" | "simulated_preview";

export interface RegisterStepConsentProps {
  verificationMode: VerificationStatusMode;
  consentAccepted: boolean;
  isSubmitting?: boolean;
  completionError?: string | null;
  onBackToVerify: () => void;
  onAcceptConsent: () => void | Promise<void>;
}

type LegalTopic = "terms" | "privacy" | null;

const LEGAL_SUMMARIES: Record<
  Exclude<LegalTopic, null>,
  { title: string; summary: string; points: string[] }
> = {
  terms: {
    title: "NaviSuRe Terms of Service Summary",
    summary:
      "NaviSuRe provides life-insurance discovery, deterministic coverage calculations, and policy evidence analysis for educational guidance.",
    points: [
      "NaviSuRe is not an insurance company, underwriter, or seller of policies.",
      "FutureShield stress tests represent hypothetical sensitivity analyses, not guaranteed returns or coverage promises.",
      "Verified human advisors support review conversations when you book with explicit consent.",
    ],
  },
  privacy: {
    title: "NaviSuRe Privacy & Data Protection Notice",
    summary:
      "Intended live NaviSuRe architecture governs account data through explicit purpose-based consent and per-user data isolation. In Local Preview mode, no personal details or credentials are transmitted or stored.",
    points: [
      "Contact credentials are intended solely for private authentication and consented notifications once live backend auth is connected.",
      "Financial discovery, AI guidance, and advisor sharing require separate granular permissions after account setup.",
      "Granular consent review and revocation controls are planned for authenticated privacy settings in the live platform.",
    ],
  },
};

export function RegisterStepConsent({
  verificationMode,
  consentAccepted,
  isSubmitting = false,
  completionError = null,
  onBackToVerify,
  onAcceptConsent,
}: RegisterStepConsentProps) {
  // Strictly starts unchecked — never preselected
  const [checked, setChecked] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [activeLegalModal, setActiveLegalModal] = useState<LegalTopic>(null);

  useEffect(() => {
    if (!activeLegalModal) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveLegalModal(null);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [activeLegalModal]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!checked) {
      setValidationError("Please accept the Terms of Service and Privacy Policy to continue.");
      return;
    }
    setValidationError(null);
    onAcceptConsent();
  };

  return (
    <div className="space-y-4">
      {/* Honest Verification State Disclosure */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-elevated/80 px-3 py-2.5 text-xs">
        <div className="flex items-center gap-2">
          {verificationMode === "live_provider" ? (
            <StatusBadge tone="success">Contact Verified</StatusBadge>
          ) : (
            <StatusBadge tone="warning">Simulated Preview (Unverified in Local Mode)</StatusBadge>
          )}
        </div>
        <button
          type="button"
          onClick={onBackToVerify}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-surface dark:text-accent"
        >
          <ArrowLeft className="h-3 w-3" aria-hidden="true" />
          <span>Back to verify</span>
        </button>
      </div>

      {/* Concise Consent Summary */}
      <div className="space-y-2 rounded-xl border border-border bg-surface/80 p-3.5 text-xs leading-relaxed text-muted-foreground">
        <p className="flex items-center gap-1.5 font-semibold text-foreground">
          <ShieldCheck className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
          <span>Data Protection &amp; Platform Role</span>
        </p>
        <p>
          Intended live authentication stores credentials only after verification and explicit
          consent. Financial discovery, AI guidance, and voice features request separate permissions
          when activated; Local Preview stores no account data.
        </p>
        <p className="flex flex-wrap items-center gap-3 pt-0.5 text-xs">
          <a
            href="#terms-summary"
            onClick={(e) => {
              e.preventDefault();
              setActiveLegalModal("terms");
            }}
            className="font-semibold text-primary underline underline-offset-4 hover:opacity-85 dark:text-accent"
          >
            Terms of Service
          </a>
          <a
            href="#privacy-summary"
            onClick={(e) => {
              e.preventDefault();
              setActiveLegalModal("privacy");
            }}
            className="font-semibold text-primary underline underline-offset-4 hover:opacity-85 dark:text-accent"
          >
            Privacy Policy
          </a>
        </p>
      </div>

      <form noValidate onSubmit={handleSubmit} className="space-y-3.5">
        <div
          className={`rounded-xl border p-3 transition-colors ${
            validationError
              ? "border-[var(--nsr-error-text)] bg-[var(--nsr-error-bg)]/50"
              : "border-border-interactive bg-surface"
          }`}
        >
          <label
            htmlFor="register-consent-checkbox"
            className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-foreground"
          >
            <input
              id="register-consent-checkbox"
              type="checkbox"
              checked={checked}
              aria-invalid={Boolean(validationError)}
              aria-describedby={validationError ? "register-consent-error" : undefined}
              onChange={(event) => {
                setChecked(event.target.checked);
                if (event.target.checked) setValidationError(null);
              }}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-border-interactive accent-primary"
            />
            <span>
              I accept NaviSuRe&apos;s{" "}
              <span className="font-semibold">Terms of Service</span> and{" "}
              <span className="font-semibold">Privacy Policy</span> and understand that NaviSuRe is
              a life-insurance guidance platform, not an insurer.
            </span>
          </label>
        </div>

        {validationError ? (
          <p
            id="register-consent-error"
            role="alert"
            className="flex items-center gap-1.5 text-xs text-[var(--nsr-error-text)]"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{validationError}</span>
          </p>
        ) : null}

        {completionError ? (
          <p
            role="alert"
            className="flex items-center gap-1.5 text-xs text-[var(--nsr-error-text)]"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{completionError}</span>
          </p>
        ) : null}

        <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
          {isSubmitting ? "Finalizing..." : "Accept Consent & Continue"}
        </Button>
      </form>

      {consentAccepted ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="register-gate-c-consent-accepted"
          className="flex items-start gap-2 rounded-lg border border-border-interactive bg-elevated px-3 py-2.5 text-xs"
        >
          {verificationMode === "live_provider" ? (
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--nsr-success-text)]"
              aria-hidden="true"
            />
          ) : (
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent" aria-hidden="true" />
          )}
          <div className="space-y-1">
            <p className="font-semibold text-foreground">
              {verificationMode === "live_provider"
                ? "Step 3 Consent recorded"
                : "Step 3 Consent validated (Simulated Local Preview)"}
            </p>
            <p className="leading-relaxed text-muted-foreground">
              {verificationMode === "live_provider"
                ? "Account details, verified contact, and explicit consent are ready."
                : "Consent validation succeeded cleanly in Local Preview. Because NEXT_PUBLIC_SERVICE_MODE=mock is active, no real user account was created."}
            </p>
          </div>
        </div>
      ) : null}

      {/* Accessible Terms / Privacy Summary Dialog */}
      {activeLegalModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171213]/75 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-border-interactive bg-card p-5 text-foreground shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <h2 id="legal-dialog-title" className="font-display text-lg font-medium text-foreground">
                {LEGAL_SUMMARIES[activeLegalModal].title}
              </h2>
              <button
                type="button"
                aria-label="Close legal summary"
                onClick={() => setActiveLegalModal(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-elevated hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {LEGAL_SUMMARIES[activeLegalModal].summary}
            </p>
            <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-foreground">
              {LEGAL_SUMMARIES[activeLegalModal].points.map((pt) => (
                <li key={pt}>{pt}</li>
              ))}
            </ul>
            <div className="mt-4 flex justify-end">
              <Button type="button" size="sm" onClick={() => setActiveLegalModal(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
