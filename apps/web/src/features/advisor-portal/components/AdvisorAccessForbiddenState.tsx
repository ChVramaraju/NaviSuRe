"use client";

import Link from "next/link";
import { ArrowLeft, ShieldAlert, UserCheck } from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { isPersonaPreviewSwitcherEnabled } from "../services/advisorPortalAdapter";
import { useAdvisorPortalStore } from "../store/useAdvisorPortalStore";
import { getServiceMode } from "@/services/service-provider";

export function AdvisorAccessForbiddenState({
  status,
  reason,
}: {
  status: 401 | 403;
  reason: string;
}) {
  const { m } = useAppMessages();
  const setPersonaMode = useAdvisorPortalStore((s) => s.setPersonaMode);
  const serviceMode = getServiceMode();
  const previewEnabled = isPersonaPreviewSwitcherEnabled(serviceMode);

  return (
    <div
      data-testid="advisor-forbidden-state"
      className="mx-auto my-8 max-w-2xl rounded-2xl border border-rose-500/35 bg-card p-8 shadow-sm"
      role="alert"
    >
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-300">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <p className="text-xs font-semibold tracking-wider text-rose-700 uppercase dark:text-rose-300">
            HTTP {status} · Role Authorization Boundary
          </p>
          <h1 className="font-display text-2xl font-semibold text-foreground">
            {m.advisorPortal.forbiddenTitle}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">{reason}</p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {m.advisorPortal.forbiddenBody}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{m.advisorPortal.returnCustomerDashboard}</span>
            </Link>

            {previewEnabled && (
              <button
                type="button"
                data-testid="restore-verified-advisor-btn"
                onClick={() => setPersonaMode("verified_advisor")}
                className="inline-flex items-center gap-2 rounded-xl border border-border-interactive bg-surface px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <UserCheck className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
                <span>Switch Local Preview back to Verified Advisor</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
