"use client";

import { CheckCircle2, Clock3, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import type { AdminAdvisorRecord, AdminEligibilityRule, AdminIngestionJobItem, AdminServiceIntegrationNode } from "../model/adminPortalTypes";

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mql.matches);
    sync();
    mql.addEventListener("change", sync);
    return () => mql.removeEventListener("change", sync);
  }, []);
  return reduced;
}

/**
 * Layer 3 Visual Storyteller: Animated Advisor Verification Lifecycle Diagram
 */
export function AdvisorVerificationPipelineDiagram({
  advisors,
}: {
  advisors: AdminAdvisorRecord[];
}) {
  const reduced = usePrefersReducedMotion();
  const counts = {
    draft: advisors.filter((a) => a.verificationStage === "draft").length,
    pending: advisors.filter((a) => a.verificationStage === "pending_admin_review").length,
    verified: advisors.filter((a) => a.verificationStage === "verified").length,
    suspendedOrRejected: advisors.filter(
      (a) => a.verificationStage === "suspended" || a.verificationStage === "rejected",
    ).length,
  };

  const stages = [
    { label: "Submitted Dossier", count: counts.draft + counts.pending, accent: "border-amber-500/45 bg-amber-500/10" },
    { label: "Ops Credential Checklist", count: counts.pending, accent: "border-primary/40 bg-primary/10" },
    { label: "Admin Verified Publicly Bookable", count: counts.verified, accent: "border-emerald-600/35 bg-emerald-500/10" },
    { label: "Suspended / Rejected Hold", count: counts.suspendedOrRejected, accent: "border-rose-500/35 bg-rose-500/10" },
  ];

  return (
    <section
      aria-label="Advisor verification lifecycle pipeline"
      className="rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs backdrop-blur-[2px]"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-foreground">
          Authoritative Advisor Verification Pipeline (`OPS-002`)
        </p>
        <span className="text-[11px] text-muted-foreground">
          Pending approvals stay invisible to Customer `/advisors` booking
        </span>
      </div>
      <div className="relative grid gap-3 sm:grid-cols-4">
        {stages.map((st, idx) => (
          <div key={st.label} className={cn("relative rounded-xl border p-3.5", st.accent)}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-foreground">{st.label}</span>
              <span
                className={cn(
                  "h-2 w-2 rounded-full bg-primary dark:bg-accent",
                  !reduced && st.count > 0 && "animate-pulse",
                )}
                aria-hidden="true"
              />
            </div>
            <p className="mt-1.5 font-display text-2xl font-semibold text-foreground">{st.count}</p>
            {idx < stages.length - 1 && (
              <span
                aria-hidden="true"
                className="pointer-events-none hidden sm:block absolute top-1/2 -right-2.5 z-10 h-0.5 w-3 bg-[#D8B991]"
              />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

/**
 * Layer 3 Visual Storyteller: Deterministic Suitability Gate BEFORE ML Ranking Tree
 */
export function DeterministicEligibilityTreeDiagram({
  rules,
}: {
  rules: AdminEligibilityRule[];
}) {
  const reduced = usePrefersReducedMotion();

  return (
    <section
      aria-label="Deterministic eligibility hard filter flow"
      className="rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs backdrop-blur-[2px]"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-foreground">
            Deterministic Hard-Filter Decision Gate Tree (`PROD-004`)
          </p>
          <p className="text-[11px] text-muted-foreground">
            AI / ML ranking executes ONLY AFTER deterministic hard filters pass.
          </p>
        </div>
        <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary dark:border-accent/35 dark:bg-accent/12 dark:text-accent">
          ML Bypass Permanently Locked
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-4">
        {rules.map((r, idx) => (
          <div
            key={r.ruleId}
            className="relative rounded-xl border border-border bg-surface/85 p-3.5 text-xs"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-semibold text-primary dark:text-accent">
                Gate {idx + 1}
              </span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                  r.active
                    ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {r.active ? "Active" : "Paused"}
              </span>
            </div>
            <p className="mt-1 font-semibold text-foreground">{r.name}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{r.thresholdSummary}</p>
            <span
              aria-hidden="true"
              className={cn(
                "mt-2 block h-0.5 w-full rounded bg-gradient-to-r from-[#713B4A] via-[#D8B991] to-transparent",
                !reduced && r.active && "animate-pulse",
              )}
            />
          </div>
        ))}

        <div className="flex flex-col justify-between rounded-xl border border-[#D8B991]/50 bg-[#D8B991]/10 p-3.5 text-xs">
          <div>
            <p className="font-semibold text-foreground">Final Ranking Stage</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              `BAAI/bge-reranker-base` ranks eligible survivors only. Ineligible products never rank.
            </p>
          </div>
          <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold text-primary dark:text-accent">
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            Rule-Subordinate Architecture
          </span>
        </div>
      </div>
    </section>
  );
}

/**
 * Layer 3 Visual Storyteller: 8-Stage PolicyLens Ingestion Pipeline Diagram
 */
export function IngestionPipelineDiagram({ jobs }: { jobs: AdminIngestionJobItem[] }) {
  const reduced = usePrefersReducedMotion();
  const steps = [
    "1. Authorized Fetch",
    "2. File Validation",
    "3. PyMuPDF / OCR",
    "4. LayoutLM-QA Sections",
    "5. Chunk + Provenance",
    "6. MiniLM Embeddings",
    "7. BGE Rerank Ready",
    "8. NLI Claim Verifier",
  ];
  const requiresReviewCount = jobs.filter(
    (j) => j.pipelineStage === "requires_review" || j.pipelineStage === "failed",
  ).length;
  const hasLiveJobs = jobs.some((j) => j.dataOrigin === "live_verified");

  return (
    <section
      aria-label="Eight-stage PolicyLens document ingestion pipeline"
      className="rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs backdrop-blur-[2px]"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-foreground">
          8-Stage Document Intelligence & OCR Provenance Pipeline
        </p>
        <span className="text-[11px] text-amber-800 dark:text-amber-200">
          {requiresReviewCount} job(s) awaiting review ·{" "}
          {hasLiveJobs ? "Live Olostep + DocIntel Active" : "Local Preview Fixture Mode"}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
        {steps.map((step, i) => (
          <div
            key={step}
            className="flex flex-col justify-between rounded-xl border border-border bg-surface/80 p-2.5 text-[11px]"
          >
            <span className="font-semibold text-foreground">{step}</span>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[10px] text-muted-foreground">
                {hasLiveJobs
                  ? i < 2
                    ? "Olostep Live"
                    : "DocIntel Active"
                  : i < 2
                    ? "Preview Sim"
                    : "Stage 4 Worker"}
              </span>
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full bg-[#D8B991]",
                  !reduced && "animate-pulse",
                )}
                aria-hidden="true"
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/**
 * Layer 3 Visual Storyteller: System Integration Readiness Topology
 */
export function SystemTopologyStatusMap({
  services,
}: {
  services: AdminServiceIntegrationNode[];
}) {
  return (
    <section
      aria-label="Platform system topology and integration readiness"
      className="rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs backdrop-blur-[2px]"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-foreground">
          NaviSuRe Topology & Dependency Gate Readiness
        </p>
        <span className="text-[11px] text-muted-foreground">
          Honest readiness — offline / compliance-locked services never faked healthy
        </span>
      </div>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {services.map((svc) => (
          <article
            key={svc.serviceId}
            className="space-y-1.5 rounded-xl border border-border bg-surface/85 p-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-foreground">{svc.name}</p>
              {svc.readinessState === "verified_live" ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Verified Live
                </span>
              ) : svc.readinessState === "not_connected" ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-800 dark:text-rose-200">
                  <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                  Not Connected
                </span>
              ) : svc.readinessState === "pending_compliance_verification" ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200">
                  <Clock3 className="h-3 w-3" aria-hidden="true" />
                  Compliance Locked
                </span>
              ) : (
                <span className="inline-flex shrink-0 items-center rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  Local Preview Mock
                </span>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-muted-foreground">{svc.detail}</p>
            <p className="text-[10px] font-medium text-primary dark:text-accent">
              Owner: {svc.stageOwner}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
