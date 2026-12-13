"use client";

import Link from "next/link";
import { ArrowRight, FileLock2, ShieldCheck } from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";

export function AdvisorPolicyLensBoundaryExperience() {
  const { m } = useAppMessages();

  return (
    <div data-testid="advisor-policylens-boundary-page" className="space-y-6">
      <header className="rounded-2xl border border-border bg-card p-6 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary dark:bg-accent/15 dark:text-accent">
            <FileLock2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
              Privacy Isolation Boundary · Stage 4 / Stage 6 RBAC Pending
            </p>
            <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
              {m.advisorPortal.navPolicyLens}
            </h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
              {m.advisorPortal.policyLensIsolated} Customer-uploaded policy PDFs, OCR clauses, claim
              audit reports, and PolicyLens Q&A history remain isolated inside the Customer
              workspace.
            </p>
          </div>
        </div>
      </header>

      <section className="grid gap-4 md:grid-cols-2">
        <article className="space-y-2 rounded-2xl border border-border bg-card p-5 shadow-xs">
          <h2 className="flex items-center gap-2 font-display text-base font-semibold text-foreground">
            <ShieldCheck className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            <span>Why Document Previews Are Blocked Here</span>
          </h2>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Under NaviSuRe consent governance, customer booking consent shares high-level protection
            gap summaries, preferred horizon, or shortlisted plans only when explicitly enabled.
            Uploaded insurer policies contain sensitive personal and family medical disclosures that
            cannot be exposed without dedicated backend RBAC and signed provenance trails.
          </p>
        </article>

        <article className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-xs">
          <h2 className="font-display text-base font-semibold text-foreground">
            Safe Alternatives Available Now
          </h2>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Ask the customer to clarify waiting-period or rider disclosures verbally during your IST
            consultation, or review synthetic policy structure inside the Advisory Workbench.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/advisor/enquiries"
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground"
            >
              <span>Inspect Consented Briefs</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/advisor/advisory"
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-surface px-3.5 py-2 text-xs font-semibold text-foreground"
            >
              <span>Open Advisory Workbench</span>
            </Link>
          </div>
        </article>
      </section>
    </div>
  );
}
