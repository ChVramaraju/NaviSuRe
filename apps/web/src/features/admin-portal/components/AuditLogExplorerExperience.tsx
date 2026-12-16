"use client";

import { Download, Eye, Lock, Search, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { cn } from "@/lib/cn";
import type { AdminAuditLogEntry } from "../model/adminPortalTypes";
import { useAdminPortalStore } from "../store/useAdminPortalStore";

const CATEGORY_OPTIONS: Array<{ value: "all" | AdminAuditLogEntry["category"]; label: string }> = [
  { value: "all", label: "All Categories" },
  { value: "advisor_verification", label: "Advisor Verification" },
  { value: "catalog_publication", label: "Catalog Publication" },
  { value: "eligibility_rule", label: "Eligibility Rule" },
  { value: "appointment_mediation", label: "Appointment Mediation" },
  { value: "recommendation_audit", label: "Recommendation Audit" },
  { value: "ingestion_job", label: "Ingestion Job" },
  { value: "rbac_change", label: "RBAC Change" },
  { value: "platform_config", label: "Platform Config" },
  { value: "consent_policy", label: "Consent Policy" },
];

export function AuditLogExplorerExperience() {
  const { m } = useAppMessages();
  const auditLogs = useAdminPortalStore((s) => s.auditLogs);

  const [roleFilter, setRoleFilter] = useState<"all" | "admin" | "ops">("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | AdminAuditLogEntry["category"]>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedEntry, setSelectedEntry] = useState<AdminAuditLogEntry | null>(null);
  const [showCsvPreview, setShowCsvPreview] = useState(false);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      if (roleFilter !== "all" && entry.actorRole !== roleFilter) return false;
      if (categoryFilter !== "all" && entry.category !== categoryFilter) return false;
      if (
        q &&
        !entry.actionLabel.toLowerCase().includes(q) &&
        !entry.targetResourceId.toLowerCase().includes(q) &&
        !entry.reason.toLowerCase().includes(q) &&
        !entry.actorName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [auditLogs, roleFilter, categoryFilter, searchQuery]);

  const csvPreview = useMemo(() => {
    const header = "auditId,timestamp,actorRole,actorName,category,actionLabel,targetResourceId,persistenceScope";
    const rows = filtered.map(
      (r) =>
        `"${r.auditId}","${r.timestamp}","${r.actorRole}","${r.actorName.replaceAll('"', '""')}","${r.category}","${r.actionLabel.replaceAll('"', '""')}","${r.targetResourceId}","${r.persistenceScope}"`,
    );
    return [header, ...rows].join("\n");
  }, [filtered]);

  return (
    <div data-testid="admin-audit-page" className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border/80 bg-card/94 p-5 shadow-xs">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
            {m.adminPortal.navAudit} · Append-Only Governance Trail
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
            Security & Governance Audit Log Explorer
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Every advisor verification, catalog publication, rule update, RBAC transition, and config
            mutation emits an append-only entry with mandatory rationale.
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/35 bg-emerald-500/12 px-3 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Zero Edit / Zero Delete — WORM Contract
          </span>
          <span className="text-[10px] text-muted-foreground">{m.adminPortal.auditScopeNotice}</span>
        </div>
      </header>

      <section
        aria-label="Filter and export governance audit logs"
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-border/80 bg-card/94 p-4 shadow-xs"
      >
        <div className="min-w-[200px] flex-1">
          <label htmlFor="audit-search-input" className="block text-[11px] font-semibold text-muted-foreground">
            Search Action, Resource ID, or Rationale
          </label>
          <div className="relative mt-1">
            <Search
              className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              id="audit-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="e.g. syn-adv-14 or catalog..."
              className="w-full rounded-xl border border-border bg-surface py-1.5 pr-3 pl-8 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </div>

        <div>
          <label htmlFor="audit-role-filter" className="block text-[11px] font-semibold text-muted-foreground">
            Actor Role
          </label>
          <select
            id="audit-role-filter"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as "all" | "admin" | "ops")}
            className="mt-1 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs text-foreground"
          >
            <option value="all">All Roles</option>
            <option value="admin">Platform Admin</option>
            <option value="ops">Operations (Ops)</option>
          </select>
        </div>

        <div>
          <label htmlFor="audit-category-filter" className="block text-[11px] font-semibold text-muted-foreground">
            Category
          </label>
          <select
            id="audit-category-filter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as "all" | AdminAuditLogEntry["category"])}
            className="mt-1 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs text-foreground"
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowCsvPreview((prev) => !prev)}
          data-testid="audit-csv-preview-btn"
          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground hover:border-primary/45"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          {showCsvPreview ? "Hide Redacted CSV" : "Redacted CSV Preview"}
        </button>
      </section>

      {showCsvPreview && (
        <section
          aria-label="PII-redacted session audit CSV export preview"
          className="space-y-2 rounded-2xl border border-border bg-card p-4 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-foreground">
              Redacted CSV Preview (
              {filtered.some((entry) => entry.persistenceScope === "live_postgresql_worm_audit")
                ? "live_postgresql_worm_audit"
                : "local_preview_session_only"}
              )
            </h2>
            <span className="text-[11px] text-muted-foreground">{filtered.length} rows</span>
          </div>
          <pre className="max-h-44 overflow-auto rounded-xl border border-border bg-surface p-3 font-mono text-[11px] text-foreground">
            {csvPreview}
          </pre>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <section
          aria-label="Session audit entries table"
          className={cn(
            "rounded-2xl border border-border/80 bg-card/94 p-4 shadow-xs",
            selectedEntry ? "lg:col-span-2" : "lg:col-span-3",
          )}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border text-[11px] text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Actor</th>
                  <th className="py-2 pr-3 font-medium">Category</th>
                  <th className="py-2 pr-3 font-medium">Action</th>
                  <th className="py-2 pr-3 font-medium">Target</th>
                  <th className="py-2 pr-3 font-medium">Rationale</th>
                  <th className="py-2 font-medium">Inspect</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry) => (
                  <tr
                    key={entry.auditId}
                    data-testid={`audit-row-${entry.targetResourceId}`}
                    className="border-b border-border/60 last:border-0"
                  >
                    <td className="py-2.5 pr-3">
                      <span className="font-semibold text-foreground">{entry.actorName}</span>
                      <span className="ml-1.5 rounded bg-surface px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
                        {entry.actorRole}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-muted-foreground">
                      {entry.category}
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-foreground">{entry.actionLabel}</td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-foreground">
                      {entry.targetResourceId}
                    </td>
                    <td className="max-w-xs truncate py-2.5 pr-3 text-muted-foreground">
                      {entry.reason}
                    </td>
                    <td className="py-2.5">
                      <button
                        type="button"
                        onClick={() => setSelectedEntry(entry)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-primary/45"
                      >
                        <Eye className="h-3 w-3" aria-hidden="true" />
                        JSON
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {selectedEntry && (
          <aside
            aria-label="Selected audit event JSON payload"
            className="space-y-3 rounded-2xl border border-primary/40 bg-card p-4 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
                <h2 className="font-display text-sm font-semibold">Audit Record Payload</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                className="rounded-lg border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground"
              >
                Close
              </button>
            </div>
            <pre className="max-h-72 overflow-auto rounded-xl border border-border bg-surface p-3 font-mono text-[11px] text-foreground">
              {JSON.stringify(selectedEntry, null, 2)}
            </pre>
          </aside>
        )}
      </div>
    </div>
  );
}
