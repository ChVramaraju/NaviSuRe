"use client";

import Link from "next/link";
import type { AppRole } from "@navisure/shared-config";
import { ArrowLeft, ShieldAlert, UserCheck } from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { getServiceMode } from "@/services/service-provider";
import { isAdminPersonaPreviewEnabled } from "../services/adminPortalAdapter";
import { useAdminPortalStore } from "../store/useAdminPortalStore";

export function AdminAccessForbiddenState({
  status,
  reason,
  blockedRole,
}: {
  status: 401 | 403;
  reason: string;
  blockedRole: AppRole | "anonymous";
}) {
  const { m } = useAppMessages();
  const setPersonaMode = useAdminPortalStore((s) => s.setPersonaMode);
  const previewEnabled = isAdminPersonaPreviewEnabled(getServiceMode());
  const safeReturnHref = blockedRole === "advisor" ? "/advisor/dashboard" : "/dashboard";

  return (
    <div
      data-testid="admin-forbidden-state"
      role="alert"
      className="mx-auto my-8 max-w-2xl rounded-2xl border border-rose-500/35 bg-card/95 p-8 shadow-sm backdrop-blur-xs"
    >
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-300">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <p className="text-xs font-semibold tracking-wider text-rose-700 uppercase dark:text-rose-300">
            HTTP {status} · Role Authorization Boundary ({blockedRole})
          </p>
          <h1 className="font-display text-2xl font-semibold text-foreground">
            {m.adminPortal.forbiddenTitle}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">{reason}</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {m.adminPortal.forbiddenBody}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href={safeReturnHref}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{m.adminPortal.returnSafePortal}</span>
            </Link>

            {previewEnabled && (
              <button
                type="button"
                data-testid="restore-platform-admin-btn"
                onClick={() => setPersonaMode("platform_admin")}
                className="inline-flex items-center gap-2 rounded-xl border border-border-interactive bg-surface px-4 py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-card"
              >
                <UserCheck className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
                <span>Restore Platform Admin Local Preview</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
