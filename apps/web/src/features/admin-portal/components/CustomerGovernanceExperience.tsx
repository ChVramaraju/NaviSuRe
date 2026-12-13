"use client";

import { EyeOff, Search, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { useAdminPortalStore } from "../store/useAdminPortalStore";
import { AdminIllustrationStage } from "./AdminIllustrationStage";

const PAGE_SIZE = 20;

export function CustomerGovernanceExperience() {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "complete" | "in_progress" | "not_started"
  >("all");
  const [pageIndex, setPageIndex] = useState(0);
  const [selectedId, setSelectedId] = useState("syn-profile-001");

  const customers = useAdminPortalStore((s) => s.customers);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter((c) => {
      if (statusFilter !== "all" && c.onboardingStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        c.customerId.toLowerCase().includes(q) ||
        c.maskedAlias.toLowerCase().includes(q) ||
        c.cityBand.toLowerCase().includes(q)
      );
    });
  }, [customers, searchQuery, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const clampedPage = Math.min(pageIndex, pageCount - 1);
  const pageItems = filtered.slice(clampedPage * PAGE_SIZE, (clampedPage + 1) * PAGE_SIZE);
  const selectedCustomer = customers.find((c) => c.customerId === selectedId) ?? filtered[0] ?? null;

  const summaryCounts = {
    complete: customers.filter((c) => c.onboardingStatus === "complete").length,
    inProgress: customers.filter((c) => c.onboardingStatus === "in_progress").length,
    notStarted: customers.filter((c) => c.onboardingStatus === "not_started").length,
  };

  return (
    <div data-testid="admin-customers-page" className="space-y-6">
      <AdminIllustrationStage
        variant="privacy"
        eyebrow="OPS-002 · Privacy-Scrubbed Customer Lifecycle Oversight"
        title="Customer Governance & PII Boundary Monitor"
        subtitle="Inspect anonymized onboarding completion, active consent counts, and support triage status across 200 synthetic customer records without exposing unconsented personal documents or AI chat histories."
      />

      {/* Ecosystem Privacy Distribution */}
      <section className="grid gap-3 rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs sm:grid-cols-3">
        <div className="rounded-xl border border-emerald-600/30 bg-emerald-500/8 p-3.5">
          <p className="text-xs font-medium text-muted-foreground">Onboarding Complete</p>
          <p className="mt-1 font-display text-2xl font-semibold text-foreground">
            {summaryCounts.complete}
          </p>
        </div>
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 p-3.5">
          <p className="text-xs font-medium text-muted-foreground">Discovery In Progress</p>
          <p className="mt-1 font-display text-2xl font-semibold text-foreground">
            {summaryCounts.inProgress}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface/80 p-3.5">
          <p className="text-xs font-medium text-muted-foreground">Early / Not Started</p>
          <p className="mt-1 font-display text-2xl font-semibold text-foreground">
            {summaryCounts.notStarted}
          </p>
        </div>
      </section>

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card/92 p-4">
        <label className="relative min-w-[220px] flex-1">
          <Search
            className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPageIndex(0);
            }}
            aria-label="Search scrubbed customer records"
            placeholder="Search synthetic profile ID or city region..."
            className="w-full rounded-xl border border-border-interactive bg-surface py-2 pr-3 pl-9 text-xs text-foreground"
          />
        </label>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter onboarding status">
          {(["all", "complete", "in_progress", "not_started"] as const).map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={statusFilter === status}
              onClick={() => {
                setStatusFilter(status);
                setPageIndex(0);
              }}
              className={cn(
                "rounded-lg border px-2.5 py-1.5 text-xs font-medium",
                statusFilter === status
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border-interactive bg-surface text-foreground",
              )}
            >
              {status.replace(/_/g, " ")}
            </button>
          ))}
        </div>
      </div>

      {/* List + PII-Minimization Dossier */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-3 rounded-2xl border border-border/80 bg-card/92 p-4 lg:col-span-7">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Showing {pageItems.length} of {filtered.length} synthetic profiles
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={clampedPage === 0}
                onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                className="rounded-lg border border-border-interactive bg-surface px-2.5 py-1 text-xs disabled:opacity-40"
              >
                Prev
              </button>
              <span>
                Page {clampedPage + 1} / {pageCount}
              </span>
              <button
                type="button"
                disabled={clampedPage >= pageCount - 1}
                onClick={() => setPageIndex((p) => Math.min(pageCount - 1, p + 1))}
                className="rounded-lg border border-border-interactive bg-surface px-2.5 py-1 text-xs disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>

          <ul className="space-y-2">
            {pageItems.map((c) => (
              <li
                key={c.customerId}
                className={cn(
                  "flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-surface/80 p-3 text-xs",
                  selectedCustomer?.customerId === c.customerId ? "border-primary" : "border-border",
                )}
              >
                <div>
                  <p className="font-semibold text-foreground">{c.maskedAlias}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {c.cityBand} · Consents: {c.grantedConsentCount}/8 · Onboarding:{" "}
                    {c.completionPercent}%
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(c.customerId)}
                  className="rounded-lg border border-border-interactive bg-card px-2.5 py-1 text-[11px] font-medium text-foreground"
                >
                  Inspect Scrubbed Summary
                </button>
              </li>
            ))}
          </ul>
        </div>

        <aside className="space-y-4 rounded-2xl border border-border/80 bg-card/92 p-5 lg:col-span-5">
          {selectedCustomer ? (
            <>
              <div className="border-b border-border pb-3">
                <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
                  PII-Minimized Customer Record
                </p>
                <h2 className="mt-1 font-display text-lg font-semibold">
                  {selectedCustomer.maskedAlias}
                </h2>
                <p className="text-xs text-muted-foreground">
                  Profile ID: <code>{selectedCustomer.customerId}</code>
                </p>
              </div>

              <dl className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">City Region Band</dt>
                  <dd className="font-semibold text-foreground">{selectedCustomer.cityBand}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Onboarding Progress</dt>
                  <dd className="font-semibold text-foreground">
                    {selectedCustomer.completionPercent}%
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Granted Consent Purposes</dt>
                  <dd className="font-semibold text-foreground">
                    {selectedCustomer.grantedConsentCount} / 8
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Deterministic Calculation Present</dt>
                  <dd className="font-semibold text-foreground">
                    {selectedCustomer.hasCalculationRun ? "Yes" : "Pending"}
                  </dd>
                </div>
              </dl>

              <div className="space-y-2 rounded-xl border border-primary/25 bg-primary/5 p-3 text-[11px] text-muted-foreground dark:border-accent/25 dark:bg-accent/8">
                <p className="flex items-center gap-1.5 font-semibold text-foreground">
                  <EyeOff className="h-3.5 w-3.5 text-primary dark:text-accent" />
                  <span>Unrestricted Record Browsing Blocked</span>
                </p>
                <p>
                  Raw PolicyLens PDFs, OTP credentials, income line-items, and private Unified AI
                  chats are strictly scrubbed from Admin Customer views per DPDP governance.
                </p>
              </div>
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-primary dark:text-accent" />
                <span>Admin cannot silently grant or alter customer consent flags.</span>
              </p>
            </>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
