"use client";

import { AlertTriangle, X } from "lucide-react";
import { useState } from "react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { adminHighRiskReasonSchema } from "../model/adminPortalSchemas";

export interface AdminHighRiskModalRequest {
  title: string;
  targetLabel: string;
  impactSummary: string;
  confirmButtonLabel: string;
  onConfirm: (reason: string) => { ok: boolean; error?: string };
}

export function AdminHighRiskConfirmModal({
  request,
  onClose,
}: {
  request: AdminHighRiskModalRequest | null;
  onClose: () => void;
}) {
  const { m } = useAppMessages();
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!request) return null;

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = adminHighRiskReasonSchema.safeParse({
      reason,
      confirmed,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Provide rationale and confirmation.");
      return;
    }
    const res = request.onConfirm(parsed.data.reason);
    if (!res.ok) {
      setErrorMsg(res.error ?? "Action rejected.");
      return;
    }
    setReason("");
    setConfirmed(false);
    setErrorMsg(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="high-risk-confirm-title"
      data-testid="admin-high-risk-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-[#171213]/70 backdrop-blur-xs"
        onClick={() => {
          setErrorMsg(null);
          onClose();
        }}
      />
      <form
        onSubmit={handleConfirm}
        className="relative z-10 w-full max-w-lg space-y-4 rounded-2xl border border-amber-500/45 bg-card p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" />
            <div>
              <p className="text-[10px] font-semibold tracking-wider text-amber-800 uppercase dark:text-amber-200">
                {m.adminPortal.highRiskConfirmTitle}
              </p>
              <h2 id="high-risk-confirm-title" className="font-display text-lg font-semibold">
                {request.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close confirmation dialog"
            onClick={onClose}
            className="rounded-lg border border-border p-1.5 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="rounded-xl border border-border bg-surface/80 p-3.5 text-xs">
          <p className="font-semibold text-foreground">Target: {request.targetLabel}</p>
          <p className="mt-1 leading-relaxed text-muted-foreground">{request.impactSummary}</p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="admin-audit-rationale" className="block text-xs font-semibold">
            Mandatory Audit Rationale (minimum 15 characters)
          </label>
          <textarea
            id="admin-audit-rationale"
            data-testid="high-risk-reason-input"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Record factual basis for audit traceability..."
            className="w-full rounded-xl border border-border-interactive bg-surface p-2.5 text-xs text-foreground"
          />
        </div>

        <label className="flex items-start gap-2.5 text-xs">
          <input
            type="checkbox"
            data-testid="high-risk-confirm-checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded accent-primary"
          />
          <span className="leading-relaxed text-muted-foreground">
            I confirm this governance mutation and understand it creates a session audit record (
            <code>local_preview_session_only</code>).
          </span>
        </label>

        {errorMsg && (
          <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">
            {errorMsg}
          </p>
        )}

        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border-interactive bg-surface px-4 py-2 text-xs font-medium text-foreground"
          >
            Cancel
          </button>
          <button
            type="submit"
            data-testid="high-risk-submit-btn"
            className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
          >
            {request.confirmButtonLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
