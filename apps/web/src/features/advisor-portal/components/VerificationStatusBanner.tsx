"use client";

import Link from "next/link";
import { BadgeCheck, Clock3, Lock } from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import type { AdvisorVerificationStage } from "../model/advisorPortalTypes";

export function VerificationStatusBanner({
  verificationStage,
  advisorName,
  credentialReference,
}: {
  verificationStage: AdvisorVerificationStage;
  advisorName: string;
  credentialReference: string;
}) {
  const { m } = useAppMessages();

  if (verificationStage === "verified") {
    return (
      <div
        data-testid="advisor-verification-banner"
        data-verification-stage={verificationStage}
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-600/25 bg-emerald-500/8 px-4 py-3 text-xs text-foreground dark:border-emerald-400/25 dark:bg-emerald-500/10"
      >
        <div className="flex items-center gap-2.5">
          <BadgeCheck
            className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300"
            aria-hidden="true"
          />
          <span>
            <strong className="font-semibold">{advisorName}</strong> ·{" "}
            {m.advisorPortal.verifiedLabel} (Ref: <code>{credentialReference}</code> · Synthetic
            Demo). Real credential verification stays controlled by Admin OPS-002.
          </span>
        </div>
        <Link
          href="/advisor/onboarding"
          className="font-medium text-primary underline-offset-4 hover:underline dark:text-accent"
        >
          View verification ledger
        </Link>
      </div>
    );
  }

  return (
    <div
      data-testid="advisor-verification-banner"
      data-verification-stage={verificationStage}
      role="status"
      className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3.5 text-sm text-foreground dark:border-amber-400/35 dark:bg-amber-500/12"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-800 dark:text-amber-200">
          <Clock3 className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-200">
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{m.advisorPortal.pendingBannerTitle}</span>
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {m.advisorPortal.pendingBannerBody} Current account: <strong>{advisorName}</strong> (
            <code>{credentialReference}</code>).
          </p>
        </div>
      </div>

      <Link
        href="/advisor/onboarding"
        className="shrink-0 rounded-lg border border-border-interactive bg-surface px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-card"
      >
        Open Onboarding Application
      </Link>
    </div>
  );
}
