"use client";

import { ArrowRight, CheckCircle2, Eye, RotateCcw, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/ui/status-badge";
import { maskContactDestination } from "./OtpCodeInput";
import type {
  RegistrationCompletionResult,
  RegistrationContactChannel,
} from "./registerAuthAdapter";

export interface RegisterStepSuccessProps {
  fullName: string;
  contactChannel: RegistrationContactChannel;
  destination: string;
  verificationMode: "live_provider" | "simulated_preview";
  completionResult: Extract<RegistrationCompletionResult, { ok: true }>;
  onRestartPreview: () => void;
}

export function RegisterStepSuccess({
  fullName,
  contactChannel,
  destination,
  verificationMode,
  completionResult,
  onRestartPreview,
}: RegisterStepSuccessProps) {
  const maskedDestination = maskContactDestination(contactChannel, destination);
  const isLiveAccountCreated =
    completionResult.mode === "live_provider" && completionResult.accountCreated;

  return (
    <div data-testid="register-step-success" className="space-y-4">
      <div className="flex items-start gap-3 rounded-xl border border-border-interactive bg-elevated/90 p-3.5 transition-colors motion-reduce:transition-none">
        <div
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
            isLiveAccountCreated
              ? "border-[var(--nsr-success-text)]/35 bg-[var(--nsr-success-bg)] text-[var(--nsr-success-text)]"
              : "border-border-interactive bg-surface text-primary dark:text-accent"
          }`}
        >
          {isLiveAccountCreated ? (
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Eye className="h-5 w-5" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={isLiveAccountCreated ? "success" : "warning"}>
              {isLiveAccountCreated ? "Account Created" : "Preview Complete — No Account Created"}
            </StatusBadge>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {completionResult.message}
          </p>
        </div>
      </div>

      <dl className="space-y-2 rounded-xl border border-border bg-surface/85 p-3.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted-foreground">Profile name</dt>
          <dd className="font-semibold text-foreground">{fullName}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted-foreground">
            {contactChannel === "email" ? "Email contact" : "Mobile contact"}
          </dt>
          <dd className="font-mono font-medium text-foreground">{maskedDestination}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted-foreground">Verification step</dt>
          <dd className="font-medium text-foreground">
            {verificationMode === "live_provider" ? "Live Verified" : "Simulated Local Preview"}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted-foreground">Terms &amp; Privacy consent</dt>
          <dd className="inline-flex items-center gap-1 font-medium text-[var(--nsr-success-text)]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Accepted</span>
          </dd>
        </div>
      </dl>

      <div className="space-y-2.5">
        <Link
          href={completionResult.nextRoute}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-6 text-base font-medium text-primary-foreground transition-colors hover:opacity-90 motion-reduce:transition-none"
        >
          <span>
            {isLiveAccountCreated
              ? "Continue to Customer Workspace"
              : "Continue to Workspace Preview"}
          </span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={onRestartPreview}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium text-muted-foreground hover:bg-surface hover:text-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Start Over</span>
          </button>

          <span className="text-muted-foreground">Destination route: /dashboard</span>
        </div>
      </div>
    </div>
  );
}
