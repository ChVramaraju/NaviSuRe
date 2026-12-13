"use client";

import { RefreshCw, ShieldAlert } from "lucide-react";
import { useAdminPortalStore } from "../store/useAdminPortalStore";
import { IngestionPipelineDiagram } from "./AdminSystemDiagrams";

export function IngestionPipelineExperience() {
  const ingestionJobs = useAdminPortalStore((s) => s.ingestionJobs);
  const requeueIngestionJob = useAdminPortalStore((s) => s.requeueIngestionJob);

  return (
    <div data-testid="admin-ingestion-page" className="space-y-6">
      <header className="rounded-2xl border border-border/80 bg-card/92 p-6 shadow-xs">
        <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
          OPS-002 / POL-001 · Document Extraction & Source Freshness
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
          Policy Document Ingestion & OCR Monitor
        </h1>
        <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
          Inspect 8-stage extraction readiness across synthetic brochures and pending Stage 4
          workers (`PyMuPDF`, `Tesseract`, `LayoutLMv3`). Olostep supports discovery/freshness only
          and never establishes policy truth independently.
        </p>
      </header>

      <IngestionPipelineDiagram jobs={ingestionJobs} />

      <div className="space-y-3">
        {ingestionJobs.map((job) => (
          <article
            key={job.jobId}
            className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs"
          >
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-sm font-semibold text-foreground">{job.sourceTitle}</p>
              <p className="text-xs text-muted-foreground">
                {job.insurerName} · Parser: <code>{job.parserVersion}</code> · Checksum:{" "}
                <code>{job.checksum}</code>
              </p>
              {job.errorDetail && (
                <p className="flex items-start gap-1.5 text-xs text-amber-800 dark:text-amber-200">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{job.errorDetail}</span>
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-semibold uppercase text-foreground">
                {job.pipelineStage.replace(/_/g, " ")}
              </span>
              <button
                type="button"
                onClick={() => requeueIngestionJob(job.jobId)}
                className="inline-flex items-center gap-1 rounded-xl border border-border-interactive bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:bg-card"
              >
                <RefreshCw className="h-3.5 w-3.5 text-primary dark:text-accent" />
                <span>Dry-Run Re-Queue</span>
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
