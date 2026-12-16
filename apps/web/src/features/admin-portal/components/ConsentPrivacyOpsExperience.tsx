"use client";

import { FileCheck2, Lock, ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { getServiceMode } from "@/services/service-provider";
import { useAdminPortalStore } from "../store/useAdminPortalStore";
import { AdminIllustrationStage } from "./AdminIllustrationStage";

export function ConsentPrivacyOpsExperience() {
  const { m } = useAppMessages();
  const serviceMode = getServiceMode();
  const consentTemplates = useAdminPortalStore((s) => s.consentTemplates);
  const customers = useAdminPortalStore((s) => s.customers);
  const privacyRequests = useAdminPortalStore((s) => s.privacyRequests);
  const executePrivacyDeletion = useAdminPortalStore((s) => s.executePrivacyDeletion);
  const [deletionFeedback, setDeletionFeedback] = useState<string | null>(null);

  const triageQueueCount = customers.filter((c) => c.supportNoteStatus === "open_triage").length;
  const fullConsentCount = customers.filter((c) => c.grantedConsentCount >= 6).length;

  return (
    <div data-testid="admin-consent-page" className="space-y-6">
      <AdminIllustrationStage
        variant="privacy"
        eyebrow={m.adminPortal.navConsent}
        title="Consent Templates, DPDP Rights & Sharing Governance"
        subtitle="Inspect the eight canonical ConsentPurpose templates, anonymized cohort consent posture, and strict data-minimization boundaries protecting customers and advisors."
        badgeStrip={
          <span className="inline-flex rounded-full border border-border bg-surface px-3 py-1 text-[11px] font-medium text-foreground">
            {consentTemplates.length} Canonical Purposes · Synthetic Stats
          </span>
        }
      />

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-border/80 bg-card/94 p-4 shadow-xs">
          <p className="text-xs text-muted-foreground">Canonical Consent Purposes</p>
          <p className="mt-1 font-display text-2xl font-semibold text-foreground">
            {consentTemplates.length}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Matched strictly against `ConsentPurpose` union in `@navisure/shared-types`.
          </p>
        </div>
        <div className="rounded-2xl border border-border/80 bg-card/94 p-4 shadow-xs">
          <p className="text-xs text-muted-foreground">Privacy / Support Triage Queue</p>
          <p className="mt-1 font-display text-2xl font-semibold text-foreground">
            {triageQueueCount}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Full DPDP export jobs run in Stage 2/10 backend pipelines; zero raw PII displayed here.
          </p>
        </div>
        <div className="rounded-2xl border border-border/80 bg-card/94 p-4 shadow-xs">
          <p className="text-xs text-muted-foreground">Broadly Consented Cohorts (6+ Grants)</p>
          <p className="mt-1 font-display text-2xl font-semibold text-foreground">
            {fullConsentCount}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Audit ledger retention remains immutable alongside personal data erasure workflows.
          </p>
        </div>
      </div>

      <section
        aria-label="Canonical consent purpose template directory"
        className="rounded-2xl border border-border/80 bg-card/94 p-5 shadow-xs"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold">
              8-Purpose Consent Template & Policy Version Governance
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Policy template edits lock until backend legal workflow
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[660px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border text-[11px] text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Consent Purpose</th>
                <th className="py-2 pr-3 font-medium">Policy Version</th>
                <th className="py-2 pr-3 font-medium">Explicit Opt-In</th>
                <th className="py-2 pr-3 font-medium">Synthetic Cohort %</th>
                <th className="py-2 font-medium">DPDP Governance Summary</th>
              </tr>
            </thead>
            <tbody>
              {consentTemplates.map((tpl) => (
                <tr key={tpl.purpose} className="border-b border-border/60 last:border-0">
                  <td className="py-2.5 pr-3 font-mono font-semibold text-foreground">
                    {tpl.purpose}
                  </td>
                  <td className="py-2.5 pr-3 text-muted-foreground">{tpl.policyVersion}</td>
                  <td className="py-2.5 pr-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200">
                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      {tpl.requiredExplicitGrant ? "Explicit Required" : "Informational"}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 font-medium text-foreground">
                    {tpl.syntheticGrantPercent}% (Synthetic)
                  </td>
                  <td className="py-2.5 text-muted-foreground">{tpl.dpdpSummary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section
        aria-label="DPDP export and erasure requests"
        className="rounded-2xl border border-border/80 bg-card/94 p-5 shadow-xs space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-foreground">
            DPDP Export &amp; Account Deletion Queue ({privacyRequests.length})
          </h2>
          <span className="text-[11px] text-muted-foreground">
            {serviceMode === "live"
              ? "Live PostgreSQL privacy_requests governance queue."
              : "Connects to PostgreSQL privacy_requests in live mode."}
          </span>
        </div>
        {deletionFeedback ? (
          <p role="status" className="text-xs text-muted-foreground">
            {deletionFeedback}
          </p>
        ) : null}
        {privacyRequests.length === 0 ? (
          <p className="text-xs text-muted-foreground">No pending DPDP privacy requests.</p>
        ) : (
          <div className="space-y-2">
            {privacyRequests.map((req) => (
              <div
                key={req.requestId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-foreground">
                    {req.requestType} · <code>{req.requestCode}</code>
                  </p>
                  <p className="text-muted-foreground">
                    Status: {req.status} · {req.reason}
                  </p>
                </div>
                {req.requestType === "account_deletion" && req.status === "requested" ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await executePrivacyDeletion({
                        requestId: req.requestId,
                        rationale:
                          "Admin executed customer-requested DPDP account erasure SLA cleanly.",
                      });
                      setDeletionFeedback(
                        res.ok
                          ? `Completed DPDP erasure for ${req.requestCode}.`
                          : res.error ?? "Failed.",
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-3 py-1.5 font-semibold text-white hover:opacity-95"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Execute DPDP Deletion</span>
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
