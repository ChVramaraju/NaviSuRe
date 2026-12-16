"use client";

import { CheckCircle2, FileText, Globe, RefreshCw, SearchCheck, ShieldAlert, XCircle } from "lucide-react";
import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getLiveApiBaseUrl } from "@/services/live-adapter";
import { getServiceMode } from "@/services/service-provider";
import { resolveAdminPortalAccess } from "../services/adminPortalAdapter";
import { useAdminPortalStore } from "../store/useAdminPortalStore";
import { IngestionPipelineDiagram } from "./AdminSystemDiagrams";

const PERMITTED_SOURCE_PRESETS = [
  {
    label: "HDFC Life Click 2 Protect Super (Official PDF)",
    url: "https://www.hdfclife.com/content/dam/hdfclifeinsurancecompany/products-page/brochure-pdf/HDFC-Life-Click-2-Protect-Super.pdf",
    insurer: "HDFC Life Insurance Company Limited",
    product: "HDFC Life Click 2 Protect Super",
    category: "pure_term" as const,
  },
  {
    label: "Axis Max Life Smart Secure Plus (CIS PDF)",
    url: "https://www.axismaxlife.com/static-page/assets/homepage/SSPP-CIS.pdf",
    insurer: "Axis Max Life Insurance Limited",
    product: "Axis Max Life Smart Secure Plus Plan",
    category: "pure_term" as const,
  },
  {
    label: "ICICI Pru iProtect Smart",
    url: "https://www.iciciprulife.com/term-insurance-plans/iprotect-smart-term-plan.html",
    insurer: "ICICI Prudential Life Insurance Company Limited",
    product: "ICICI Pru iProtect Smart",
    category: "pure_term" as const,
  },
  {
    label: "Bajaj Life eTouch II",
    url: "https://www.bajajlifeinsurance.com/term-insurance-plans/etouch-term-insurance-plan.html",
    insurer: "Bajaj Allianz Life Insurance Company Limited",
    product: "Bajaj Life eTouch II Term Plan",
    category: "pure_term" as const,
  },
];

export function IngestionPipelineExperience() {
  const serviceMode = getServiceMode();
  const personaMode = useAdminPortalStore((s) => s.personaMode);
  const liveSessionRole = useAdminPortalStore((s) => s.liveSessionRole);
  const liveActorId = useAdminPortalStore((s) => s.liveActorId);
  const liveActorName = useAdminPortalStore((s) => s.liveActorName);
  const ingestionJobs = useAdminPortalStore((s) => s.ingestionJobs);
  const activeJobEvidence = useAdminPortalStore((s) => s.activeJobEvidence);
  const requeueIngestionJob = useAdminPortalStore((s) => s.requeueIngestionJob);
  const runOlostepCrawl = useAdminPortalStore((s) => s.runOlostepCrawl);
  const reviewIngestionJob = useAdminPortalStore((s) => s.reviewIngestionJob);
  const loadIngestionJobEvidence = useAdminPortalStore((s) => s.loadIngestionJobEvidence);
  const verifyIngestionEvidenceItem = useAdminPortalStore((s) => s.verifyIngestionEvidenceItem);
  const scheduleIngestionRefresh = useAdminPortalStore((s) => s.scheduleIngestionRefresh);

  const access = resolveAdminPortalAccess({
    serviceMode,
    personaMode,
    liveSessionRole,
    liveActorId,
    liveActorName,
  });
  const isAdmin = access.allowed && access.role === "admin";

  const [sourceUrl, setSourceUrl] = useState(PERMITTED_SOURCE_PRESETS[0]!.url);
  const [insurerName, setInsurerName] = useState(PERMITTED_SOURCE_PRESETS[0]!.insurer);
  const [productName, setProductName] = useState(PERMITTED_SOURCE_PRESETS[0]!.product);
  const [category, setCategory] = useState<
    "pure_term" | "term_return_of_premium" | "whole_life" | "savings_hybrid"
  >("pure_term");
  const [busyCrawl, setBusyCrawl] = useState(false);
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
  const [correctedValues, setCorrectedValues] = useState<Record<string, string>>({});
  const [reviewRationale, setReviewRationale] = useState(
    "Verified official insurer brochure metadata, provenance URL, and SHA-256 checksum for publication.",
  );

  const handleOpenArchivedPdf = async (jobCode: string) => {
    const supabase = createSupabaseBrowserClient();
    const token = supabase
      ? (await supabase.auth.getSession()).data.session?.access_token
      : undefined;
    const resp = await fetch(
      `${getLiveApiBaseUrl()}/api/v1/admin/ingestion/jobs/${encodeURIComponent(jobCode)}/document`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
    );
    if (!resp.ok) return;
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleToggleInspect = async (jobId: string) => {
    if (expandedJobId === jobId) {
      setExpandedJobId(null);
      return;
    }
    setExpandedJobId(jobId);
    await loadIngestionJobEvidence(jobId);
  };

  const handleCrawl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyCrawl) return;
    setBusyCrawl(true);
    await runOlostepCrawl({ sourceUrl, insurerName, productName, category });
    setBusyCrawl(false);
  };

  return (
    <div data-testid="admin-ingestion-page" className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-border/80 bg-card/92 p-6 shadow-xs">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
            OPS-002 / POL-001 · Document Extraction &amp; Source Freshness
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
            Policy Document Ingestion &amp; Olostep Monitor
          </h1>
          <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
            Run live permitted-source Olostep crawls (`irdai.gov.in`, `licindia.in`,
            `hdfclife.com`, `iciciprulife.com`, `sbilife.co.in`, `maxlifeinsurance.com`), detect
            SHA-256 brochure changes, and enforce mandatory Admin review before publishing live plans.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void scheduleIngestionRefresh()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs font-medium text-foreground hover:bg-card"
        >
          <RefreshCw className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
          <span>Run Scheduled Refresh</span>
        </button>
      </header>

      <section
        aria-label="Live Olostep permitted insurer crawl"
        className="rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-foreground">
              Permitted Public Insurer Crawl (Olostep v1)
            </h2>
          </div>
          <span className="text-[11px] text-muted-foreground">
            {serviceMode === "live"
              ? "Live mode: writes `under_review` draft to PostgreSQL until Admin publishes."
              : "Preview mode: live crawl runs when NEXT_PUBLIC_SERVICE_MODE=live."}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {PERMITTED_SOURCE_PRESETS.map((preset) => (
            <button
              key={preset.url}
              type="button"
              onClick={() => {
                setSourceUrl(preset.url);
                setInsurerName(preset.insurer);
                setProductName(preset.product);
                setCategory(preset.category);
              }}
              className="rounded-full border border-border bg-surface px-3 py-1 text-[11px] font-medium text-foreground hover:border-border-interactive"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleCrawl} className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1 text-xs">
            <span className="font-medium text-foreground">Permitted HTTPS URL</span>
            <input
              type="url"
              required
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              className="h-9 w-full rounded-lg border border-border-interactive bg-surface px-3 text-xs text-foreground"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-foreground">Insurer / Regulator Name</span>
            <input
              type="text"
              required
              value={insurerName}
              onChange={(e) => setInsurerName(e.target.value)}
              className="h-9 w-full rounded-lg border border-border-interactive bg-surface px-3 text-xs text-foreground"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-foreground">Target Product Title</span>
            <input
              type="text"
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              className="h-9 w-full rounded-lg border border-border-interactive bg-surface px-3 text-xs text-foreground"
            />
          </label>
          <div className="flex items-end gap-2">
            <label className="flex-1 space-y-1 text-xs">
              <span className="font-medium text-foreground">Category</span>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(
                    e.target.value as
                      | "pure_term"
                      | "term_return_of_premium"
                      | "whole_life"
                      | "savings_hybrid",
                  )
                }
                className="h-9 w-full rounded-lg border border-border-interactive bg-surface px-2.5 text-xs text-foreground"
              >
                <option value="pure_term">Pure Term</option>
                <option value="term_return_of_premium">Term Return of Premium</option>
                <option value="whole_life">Whole Life</option>
                <option value="savings_hybrid">Savings / Hybrid</option>
              </select>
            </label>
            <button
              type="submit"
              disabled={busyCrawl}
              data-testid="admin-trigger-olostep-crawl"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:opacity-95 disabled:opacity-60"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{busyCrawl ? "Crawling..." : "Trigger Olostep Crawl"}</span>
            </button>
          </div>
        </form>
      </section>

      <IngestionPipelineDiagram jobs={ingestionJobs} />

      <div className="rounded-2xl border border-border/80 bg-card/92 p-4 text-xs">
        <label className="block space-y-1">
          <span className="font-medium text-foreground">Admin Review Rationale (min 15 chars)</span>
          <input
            type="text"
            value={reviewRationale}
            onChange={(e) => setReviewRationale(e.target.value)}
            className="h-9 w-full rounded-lg border border-border-interactive bg-surface px-3 text-xs text-foreground"
          />
        </label>
      </div>

      <div className="space-y-3">
        {ingestionJobs.map((job) => {
          const inspection = activeJobEvidence[job.jobId];
          const isExpanded = expandedJobId === job.jobId;
          return (
            <article
              key={job.jobId}
              data-testid={`ingestion-job-card-${job.jobId}`}
              className="space-y-4 rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-foreground">{job.sourceTitle}</p>
                    {job.detectedUin && (
                      <span className="rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary dark:text-accent">
                        UIN: {job.detectedUin}
                      </span>
                    )}
                    {job.duplicateOfProductId && (
                      <span className="rounded-full border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-200">
                        Duplicate UIN Alert
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {job.insurerName} · Parser: <code>{job.parserVersion}</code> · Checksum:{" "}
                    <code>{job.checksum}</code>
                    {typeof job.pendingEvidenceCount === "number" && (
                      <>
                        {" "}
                        · Evidence: {job.verifiedEvidenceCount ?? 0} verified /{" "}
                        {job.pendingEvidenceCount} pending / {job.unknownEvidenceCount ?? 0} unknown
                      </>
                    )}
                  </p>
                  {job.errorDetail && (
                    <p className="flex items-start gap-1.5 text-xs text-amber-800 dark:text-amber-200">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{job.errorDetail}</span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-semibold uppercase text-foreground">
                    {job.pipelineStage.replace(/_/g, " ")}
                  </span>
                  {serviceMode === "live" && (
                    <button
                      type="button"
                      data-testid={`inspect-job-${job.jobId}`}
                      onClick={() => void handleToggleInspect(job.jobId)}
                      className="inline-flex items-center gap-1 rounded-xl border border-border-interactive bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:bg-card"
                    >
                      <SearchCheck className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                      <span>{isExpanded ? "Hide Evidence" : "Inspect Evidence"}</span>
                    </button>
                  )}
                  {job.archivedDocumentPath && serviceMode === "live" && (
                    <button
                      type="button"
                      onClick={() => void handleOpenArchivedPdf(job.jobId)}
                      className="inline-flex items-center gap-1 rounded-xl border border-border-interactive bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:bg-card"
                    >
                      <FileText className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                      <span>Archived PDF</span>
                    </button>
                  )}
                  {job.pipelineStage === "requires_review" && isAdmin ? (
                    <>
                      <button
                        type="button"
                        data-testid={`approve-job-${job.jobId}`}
                        onClick={() =>
                          void reviewIngestionJob({
                            jobCode: job.jobId,
                            action: "approve_and_publish",
                            rationale: reviewRationale,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Approve &amp; Publish Live</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void reviewIngestionJob({
                            jobCode: job.jobId,
                            action: "reject_stale",
                            rationale: reviewRationale,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-border-interactive bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:bg-card"
                      >
                        <XCircle className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    </>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => requeueIngestionJob(job.jobId)}
                    className="inline-flex items-center gap-1 rounded-xl border border-border-interactive bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:bg-card"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-primary dark:text-accent" />
                    <span>Dry-Run Re-Queue</span>
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div className="space-y-3 rounded-xl border border-border bg-surface/80 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-2">
                    <span className="font-semibold text-foreground">
                      Extracted Field-Level Provenance &amp; Evidence ({inspection?.evidence.length ?? 0} fields)
                    </span>
                    {job.sourceUrl && (
                      <a
                        href={job.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary underline dark:text-accent"
                      >
                        Official Source Link
                      </a>
                    )}
                  </div>

                  {!inspection ? (
                    <p className="text-muted-foreground">Loading staged extraction evidence...</p>
                  ) : inspection.evidence.length === 0 ? (
                    <p className="text-muted-foreground">No field-level evidence records attached yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {inspection.evidence.map((ev) => (
                        <div
                          key={ev.id}
                          className="space-y-2 rounded-lg border border-border/70 bg-card/80 p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <code className="font-semibold text-foreground">{ev.fieldKey}</code>
                              <span className="rounded-full border border-border px-2 py-0.5 text-[10px] uppercase text-muted-foreground">
                                {ev.verificationStatus.replace(/_/g, " ")}
                              </span>
                              {ev.pageNumber != null && (
                                <span className="text-[11px] text-muted-foreground">
                                  {ev.documentName} · Page {ev.pageNumber}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-muted-foreground">
                              Confidence: {Math.round(ev.confidence * 100)}%
                            </span>
                          </div>
                          <p className="font-medium text-foreground">
                            Extracted: {ev.extractedValueText ?? "Unknown / Not Specified"}
                          </p>
                          {ev.supportingText && (
                            <blockquote className="border-l-2 border-primary/50 pl-2 text-[11px] italic text-muted-foreground">
                              &ldquo;{ev.supportingText}&rdquo;
                            </blockquote>
                          )}
                          {isAdmin && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <input
                                type="text"
                                placeholder="Optional corrected value..."
                                value={correctedValues[ev.id] ?? ""}
                                onChange={(e) =>
                                  setCorrectedValues((prev) => ({
                                    ...prev,
                                    [ev.id]: e.target.value,
                                  }))
                                }
                                className="h-7 flex-1 rounded border border-border-interactive bg-surface px-2 text-[11px] text-foreground"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  void verifyIngestionEvidenceItem({
                                    jobCode: job.jobId,
                                    evidenceId: ev.id,
                                    verificationStatus: "verified",
                                    correctedValue: correctedValues[ev.id],
                                    reviewerNote: reviewRationale,
                                  })
                                }
                                className="rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white"
                              >
                                Verify
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void verifyIngestionEvidenceItem({
                                    jobCode: job.jobId,
                                    evidenceId: ev.id,
                                    verificationStatus: "rejected",
                                    reviewerNote: reviewRationale,
                                  })
                                }
                                className="rounded border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-200"
                              >
                                Flag Conflict
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
