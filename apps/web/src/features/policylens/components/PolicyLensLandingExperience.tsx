"use client";

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  FileSearch,
  FileWarning,
  Lock,
  Scale,
  ShieldAlert,
  Upload,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { D2ConsentGateCard } from "@/features/insurance-discovery/components/D2ConsentGateCard";
import { DiscoveryHeroBanner } from "@/features/insurance-discovery/components/DiscoveryHeroBanner";
import { useHydratedDiscoveryContext } from "@/features/insurance-discovery/hooks/useHydratedDiscoveryContext";
import { getLiveApiBaseUrl } from "@/services/live-adapter";
import { MAX_POLICY_FILE_BYTES } from "../model/policyLensSchemas";
import { usePolicyLensStore } from "../store/usePolicyLensStore";

export interface PolicyLensLandingExperienceProps {
  serviceMode: "mock" | "live";
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.round(bytes / 1024)} KB`;
}

export function PolicyLensLandingExperience({
  serviceMode,
}: PolicyLensLandingExperienceProps) {
  const { locale, m } = useAppMessages();
  const { consents, policyConsentGuards } = useHydratedDiscoveryContext({
    forceAuthenticatedCustomer: true,
    serviceMode,
  });

  const {
    analyses,
    uploadJobs,
    capabilityFeedback,
    loadAnalyses,
    uploadPolicyDocument,
  } = usePolicyLensStore();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const adapterOptions = useMemo(
    () => ({
      serviceMode,
      liveApiBaseUrl: getLiveApiBaseUrl(),
    }),
    [serviceMode],
  );

  useEffect(() => {
    if (
      serviceMode === "live" &&
      policyConsentGuards.uploadAndExtractionAllowed &&
      capabilityFeedback.catalog.status === "idle"
    ) {
      void loadAnalyses(adapterOptions);
    }
  }, [
    serviceMode,
    policyConsentGuards.uploadAndExtractionAllowed,
    capabilityFeedback.catalog.status,
    loadAnalyses,
    adapterOptions,
  ]);

  const handleSelectedFile = async (
    fileName: string,
    mimeType: string,
    fileSizeBytes: number,
    simulateCorruptFile = false,
    file?: File,
  ) => {
    await uploadPolicyDocument({
      fileName,
      mimeType,
      fileSizeBytes,
      file,
      consents,
      simulateCorruptFile,
      options: adapterOptions,
    });
  };

  const onFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await handleSelectedFile(file.name, file.type || "application/pdf", file.size, false, file);
    e.target.value = "";
  };

  const onDropFile = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await handleSelectedFile(file.name, file.type || "application/pdf", file.size, false, file);
  };

  const uploadFeedback = capabilityFeedback.upload;

  return (
    <div className="space-y-6 pb-12" data-testid="policylens-landing-experience">
      {/* Editorial Hero Banner */}
      <DiscoveryHeroBanner
        badgeLabel={locale === "en" ? "POL-001 · PolicyLens Document Intelligence" : m.discovery.navPolicyLens}
        title={locale === "en" ? "Inspect Fine Print Without Guessing Coverage" : m.discovery.policyLensTitle}
        description="Examine policy documents across four clear trust layers: Verbatim Evidence, AI Explanation, Conflict Detection, and Missing Disclosures — never mistaking an AI summary for binding contractual wording."
        imageSrc="/branding/policylens/hero-policylens-workbench.jpg"
        imageAlt="Open cream insurance policy book inspected beneath a chamfered gold magnifying glass with a deep burgundy silk bookmark"
        asideBadge={
          <StatusBadge tone={policyConsentGuards.documentIntelligenceGranted ? "success" : "warning"}>
            {policyConsentGuards.documentIntelligenceGranted
              ? "Document Ingestion Consent Active"
              : "Upload Consent Paused"}
          </StatusBadge>
        }
        actions={
          <>
            {analyses[0]?.analysisId ? (
              <Link
                href={`/policy-lens/${analyses[0].analysisId}`}
                data-testid="policylens-open-first-sample"
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-92"
              >
                <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{m.discovery.navPolicyLens}</span>
              </Link>
            ) : (
              <a
                href="#policylens-upload-workbench"
                data-testid="policylens-open-first-sample"
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-92"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload First Policy</span>
              </a>
            )}
            <Link
              href="/policy-lens/compare"
              data-testid="policylens-goto-compare"
              className="inline-flex items-center gap-2 rounded-xl border border-border-interactive bg-card/90 px-4 py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-card"
            >
              <Scale className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              <span>{m.discovery.navPolicyCompare}</span>
            </Link>
          </>
        }
      />

      {/* D2 Option A Consent Gate (Enforced BEFORE queuing uploads) */}
      <D2ConsentGateCard
        title="Manage PolicyLens Ingestion & AI Consents (D2 Option A)"
        description="Uploading and extracting clauses from your PDF/DOCX policies requires 'PolicyLens Document Ingestion & Analysis'. Plain-language summaries and claim verification additionally check 'Unified Conversational AI Explanations' (ai_advisory)."
        requiredPurposes={["policy_document_intelligence", "ai_advisory"]}
        serviceMode={serviceMode}
        testId="policylens-consent-gate"
      />

      {/* Upload Dropzone & File Validation Constraints */}
      <section
        id="policylens-upload-workbench"
        aria-label="Policy document upload workbench"
        data-testid="policylens-upload-section"
        className="rounded-2xl border border-border bg-card/95 p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-medium text-foreground">
              Upload Policy Brochure or Wording
            </h2>
            <p className="text-xs text-muted-foreground">
              Accepts <strong>PDF</strong> or <strong>DOCX</strong> documents up to{" "}
              <strong>15 MB</strong> ({formatFileSize(MAX_POLICY_FILE_BYTES)}).{" "}
              {serviceMode === "mock"
                ? "Local Preview simulates extraction locally without transmitting files or running cloud OCR workers."
                : "Uploads archive to owner-scoped private Supabase Storage, parse text/OCR via DocIntel, and index 384-dim embeddings for evidence-grounded Q&A."}
            </p>
          </div>
          <StatusBadge tone="neutral">PDF / DOCX · Max 15 MB</StatusBadge>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={onDropFile}
          data-testid="policylens-dropzone"
          className={`flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
            !policyConsentGuards.uploadAndExtractionAllowed
              ? "border-border bg-surface/50 opacity-85"
              : dragActive
                ? "border-primary bg-primary/10 dark:border-accent"
                : "border-border-interactive bg-surface/80"
          }`}
        >
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-card text-primary shadow-xs dark:text-accent">
            {policyConsentGuards.uploadAndExtractionAllowed ? (
              <Upload className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Lock className="h-5 w-5" aria-hidden="true" />
            )}
          </span>

          <div className="space-y-1">
            <p className="text-sm font-semibold text-foreground">
              {policyConsentGuards.uploadAndExtractionAllowed
                ? "Drop your policy PDF or DOCX here, or choose a file"
                : "Upload & OCR Extraction Paused Pending Document Consent"}
            </p>
            <p className="text-xs text-muted-foreground">
              Client- and contract-validated against allowed MIME types and the 15 MB limit.
            </p>
          </div>

          <input
            ref={fileInputRef}
            id="policylens-file-upload"
            type="file"
            aria-label="Upload PDF or DOCX policy document"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={onFileInputChange}
            disabled={!policyConsentGuards.uploadAndExtractionAllowed}
            data-testid="policylens-file-input"
            className="sr-only"
          />

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              disabled={!policyConsentGuards.uploadAndExtractionAllowed}
              data-testid="policylens-choose-file-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              Choose PDF / DOCX File
            </Button>

            {serviceMode === "mock" ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  data-testid="policylens-sim-valid-upload"
                  onClick={() =>
                    void handleSelectedFile(
                      "family-protection-schedule.pdf",
                      "application/pdf",
                      1_240_000,
                    )
                  }
                >
                  Simulate Valid PDF
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  data-testid="policylens-sim-oversize"
                  onClick={() =>
                    void handleSelectedFile(
                      "oversized-scan.pdf",
                      "application/pdf",
                      MAX_POLICY_FILE_BYTES + 2_000_000,
                    )
                  }
                >
                  Test 17 MB Rejection
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  data-testid="policylens-sim-corrupt"
                  onClick={() =>
                    void handleSelectedFile(
                      "corrupt-password-scan.pdf",
                      "application/pdf",
                      420_000,
                      true,
                    )
                  }
                >
                  Test Corrupt Scan
                </Button>
              </>
            ) : null}
          </div>
        </div>

        {/* Upload Feedback Alert */}
        {uploadFeedback.message ? (
          <div
            role={uploadFeedback.status === "error" ? "alert" : "status"}
            data-testid="policylens-upload-feedback"
            className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
              uploadFeedback.status === "error"
                ? "border-border-interactive bg-[var(--nsr-error-bg)] text-[var(--nsr-error-text)]"
                : uploadFeedback.status === "consent_paused"
                  ? "border-[var(--nsr-warning-border)]/45 bg-[var(--nsr-warning-bg)]/45 text-[var(--nsr-warning-text)]"
                  : "border-emerald-700/25 bg-[var(--nsr-success-bg)]/40 text-[var(--nsr-success-text)]"
            }`}
          >
            {uploadFeedback.status === "error" || uploadFeedback.status === "consent_paused" ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{uploadFeedback.message}</span>
          </div>
        ) : null}

        {/* Upload & Extraction Job Pipeline Tracker */}
        {uploadJobs.length > 0 ? (
          <div className="space-y-2 pt-1" data-testid="policylens-jobs-list">
            <h3 className="text-xs font-semibold text-foreground uppercase">
              Session Upload &amp; Processing Tracker ({uploadJobs.length})
            </h3>
            <div className="space-y-2">
              {uploadJobs.map((job) => (
                <div
                  key={job.jobId}
                  data-testid={`upload-job-${job.stage}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface/85 p-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">{job.fileName}</span>
                      <StatusBadge
                        tone={
                          job.stage === "completed"
                            ? "success"
                            : job.stage === "failed"
                              ? "error"
                              : "warning"
                        }
                      >
                        {job.stage.replaceAll("_", " ")}
                      </StatusBadge>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {formatFileSize(job.fileSizeBytes)} ·{" "}
                      {job.failureReason ??
                        (job.isLocalPreviewSimulation
                          ? "Processed locally in session preview — review extracted clauses carefully."
                          : "Archived in private Storage and parsed via live DocIntel OCR — inspect extracted clauses carefully.")}
                    </p>
                  </div>

                  {job.analysisId ? (
                    <Link
                      href={`/policy-lens/${job.analysisId}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-1.5 font-semibold text-primary-foreground"
                    >
                      <span>Open Workbench</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {/* PolicyLens Analysed Document Library */}
      <section aria-label="PolicyLens analysed documents" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-medium text-foreground">
              Available PolicyLens Reports ({analyses.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              {serviceMode === "live"
                ? "Inspect your uploaded policy PDF/DOCX analyses stored privately under your account inside the 4-layer evidence workbench."
                : "Inspect sample synthetic policies or newly simulated session uploads inside the 4-layer evidence workbench."}
            </p>
          </div>
        </div>

        {serviceMode === "live" && analyses.length === 0 ? (
          <div
            data-testid="policylens-live-empty"
            className="rounded-2xl border border-dashed border-border-interactive bg-card/80 p-6 text-center text-xs text-muted-foreground space-y-1.5"
          >
            <p className="font-semibold text-foreground">
              {capabilityFeedback.catalog.status === "loading"
                ? "Loading your private PolicyLens documents..."
                : !policyConsentGuards.uploadAndExtractionAllowed
                  ? "Grant Policy Document Intelligence consent above to upload or view your PolicyLens analyses."
                  : "No live PolicyLens documents uploaded yet."}
            </p>
            <p>
              Synthetic sample certificates remain strictly isolated in Mock / Local Preview mode.
              Upload any real PDF or DOCX brochure/wording above to run live extraction and AI Q&amp;A.
            </p>
          </div>
        ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {analyses.map((doc) => {
            const requiresReview = doc.extractionStatus === "requires_review";
            const firstConfidence = doc.sections[0]?.citation.extractionConfidence;

            return (
              <article
                key={doc.analysisId}
                data-testid={`policylens-doc-card-${doc.analysisId}`}
                className="flex flex-col justify-between rounded-2xl border border-border bg-card/95 p-5 shadow-xs space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge tone={requiresReview ? "warning" : "success"}>
                      {requiresReview ? "Requires Human Review" : doc.extractionStatus}
                    </StatusBadge>
                    <StatusBadge tone="neutral">
                      {doc.dataOrigin === "live_verified" ? "Live OCR" : "Synthetic Sample"}
                    </StatusBadge>
                  </div>

                  <div className="flex items-start gap-2.5">
                    {requiresReview ? (
                      <FileWarning
                        className="mt-0.5 h-5 w-5 shrink-0 text-[var(--nsr-warning-text)]"
                        aria-hidden="true"
                      />
                    ) : (
                      <FileCheck2
                        className="mt-0.5 h-5 w-5 shrink-0 text-primary dark:text-accent"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-lg font-medium text-foreground">
                        {doc.fileName}
                      </h3>
                      <p className="text-[11.5px] text-muted-foreground">
                        {doc.sections.length} extracted clause section
                        {doc.sections.length === 1 ? "" : "s"} · Confidence:{" "}
                        {typeof firstConfidence === "number"
                          ? `${Math.round(firstConfidence * 100)}%`
                          : "Unknown"}
                      </p>
                    </div>
                  </div>

                  {doc.conflictsDetected.length > 0 ? (
                    <div className="rounded-xl border border-[var(--nsr-warning-border)]/40 bg-[var(--nsr-warning-bg)]/35 p-3 text-[11.5px] text-foreground space-y-1">
                      <p className="flex items-center gap-1 font-semibold text-[var(--nsr-warning-text)]">
                        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{doc.conflictsDetected.length} Conflict / Caveat Flagged</span>
                      </p>
                      <p className="line-clamp-2 text-muted-foreground">
                        {doc.conflictsDetected[0]}
                      </p>
                    </div>
                  ) : null}

                  {doc.missingInformation.length > 0 ? (
                    <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="line-clamp-2">Missing: {doc.missingInformation[0]}</span>
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center justify-between border-t border-border/60 pt-3">
                  <Link
                    href={`/policy-lens/${doc.analysisId}`}
                    prefetch={false}
                    data-testid={`open-policylens-doc-${doc.analysisId}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                  >
                    <span>Open 4-Layer Analysis</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
        )}
      </section>
    </div>
  );
}
