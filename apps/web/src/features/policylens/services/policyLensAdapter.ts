import { ApiClientError, apiFetchJson } from "@navisure/api-client";
import type {
  ConsentRecord,
  PolicyClaimVerification,
  PolicyLensDocumentAnalysis,
} from "@navisure/shared-types";
import { resolveConfiguredLiveApiBaseUrl } from "@/services/live-adapter";
import { getServiceMode } from "@/services/service-provider";
import {
  livePolicyAnalysisSchema,
  livePolicyClaimVerdictSchema,
  livePolicyUploadResponseSchema,
  policyClaimVerificationInputSchema,
  policyComparisonSelectionSchema,
  policyHumanReviewRequestSchema,
  policyUploadMetadataSchema,
} from "../model/policyLensSchemas";
import type {
  PolicyComparisonMatrix,
  PolicyHumanReviewReceipt,
  PolicyLensConsentGuardSummary,
  PolicyUploadJob,
} from "../model/policyLensTypes";
import {
  buildPolicyComparisonMatrix,
  SYNTHETIC_POLICYLENS_ANALYSES,
  verifyMockClaimAgainstAnalysis,
} from "../model/syntheticPolicyFixtures";

export interface PolicyLensAdapterOptions {
  serviceMode?: "mock" | "live";
  liveApiBaseUrl?: string;
}

export type PolicyLensAdapterResult<T> =
  | {
      ok: true;
      mode: "local_preview_only" | "live_verified";
      data: T;
      message: string;
    }
  | {
      ok: false;
      mode: "failed" | "consent_paused" | "validation_error";
      message: string;
      statusCode?: number;
      failedJob?: PolicyUploadJob;
    };

function hasConsentGranted(consents: ConsentRecord[], purpose: ConsentRecord["purpose"]): boolean {
  const match = consents.find((item) => item.purpose === purpose);
  return Boolean(match?.granted);
}

/**
 * Decision D2 (Option A) Consent Guard for PolicyLens:
 * Upload, ingestion, and clause extraction require `policy_document_intelligence`.
 * Plain-language AI summaries and interactive claim verification additionally require `ai_advisory`.
 */
export function evaluatePolicyLensConsentGuards(
  consents: ConsentRecord[],
): PolicyLensConsentGuardSummary {
  const documentIntelligenceGranted = hasConsentGranted(consents, "policy_document_intelligence");
  const aiAdvisoryGranted = hasConsentGranted(consents, "ai_advisory");

  const missingPurposes: PolicyLensConsentGuardSummary["missingPurposes"] = [];
  const blockedReasons: string[] = [];

  if (!documentIntelligenceGranted) {
    missingPurposes.push("policy_document_intelligence");
    blockedReasons.push(
      "Grant 'PolicyLens Document Ingestion & Analysis' consent before uploading or analyzing policy documents.",
    );
  }
  if (!aiAdvisoryGranted) {
    missingPurposes.push("ai_advisory");
    blockedReasons.push(
      "AI plain-language summaries and claim verification checks require 'Unified Conversational AI Explanations' (ai_advisory) consent.",
    );
  }

  return {
    documentIntelligenceGranted,
    aiAdvisoryGranted,
    uploadAndExtractionAllowed: documentIntelligenceGranted,
    aiSummariesAndClaimChecksAllowed: documentIntelligenceGranted && aiAdvisoryGranted,
    missingPurposes,
    blockedReasons,
  };
}

function resolveBaseUrl(options?: PolicyLensAdapterOptions): string {
  return resolveConfiguredLiveApiBaseUrl(options?.liveApiBaseUrl);
}

function formatLiveError(err: unknown, label: string): PolicyLensAdapterResult<never> {
  if (err instanceof ApiClientError) {
    return {
      ok: false,
      mode: "failed",
      statusCode: err.status,
      message: `${label} failed against live API (HTTP ${err.status}): ${err.message}. Live mode never falls back to synthetic fixtures.`,
    };
  }
  const msg = err instanceof Error ? err.message : "Network or unexpected error";
  return {
    ok: false,
    mode: "failed",
    message: `${label} could not reach the live PolicyLens service (${msg}). Live mode refuses mock fallback.`,
  };
}

export const policyLensService = {
  async listAnalyses(
    options?: PolicyLensAdapterOptions,
  ): Promise<PolicyLensAdapterResult<PolicyLensDocumentAnalysis[]>> {
    const mode = options?.serviceMode ?? getServiceMode();
    if (mode === "mock") {
      return {
        ok: true,
        mode: "local_preview_only",
        data: SYNTHETIC_POLICYLENS_ANALYSES.map((item) => ({ ...item })),
        message:
          "Loaded 3 Synthetic PolicyLens sample analyses (Local Preview). Uploaded documents are processed only after document intelligence consent.",
      };
    }

    const baseUrl = resolveBaseUrl(options);
    if (!baseUrl) {
      return {
        ok: false,
        mode: "failed",
        message:
          "Live PolicyLens analyses endpoint is unconfigured (NEXT_PUBLIC_API_BASE_URL missing).",
      };
    }

    try {
      const payload = await apiFetchJson<unknown>({ baseUrl }, "/api/v1/policylens/analyses", {
        method: "GET",
      });
      if (!Array.isArray(payload)) {
        return {
          ok: false,
          mode: "validation_error",
          message: "Live PolicyLens analyses response must be an array.",
        };
      }
      const validated: PolicyLensDocumentAnalysis[] = [];
      for (const item of payload) {
        const parsed = livePolicyAnalysisSchema.safeParse(item);
        if (!parsed.success) {
          return {
            ok: false,
            mode: "validation_error",
            message:
              "Live PolicyLens analysis list rejected a malformed or mock-tagged OCR provenance record.",
          };
        }
        validated.push(parsed.data);
      }

      return {
        ok: true,
        mode: "live_verified",
        data: validated,
        message: "Loaded live PolicyLens analyses.",
      };
    } catch (err) {
      return formatLiveError(err, "Live PolicyLens list");
    }
  },

  async getAnalysis(
    analysisId: string,
    options?: PolicyLensAdapterOptions,
  ): Promise<PolicyLensAdapterResult<PolicyLensDocumentAnalysis>> {
    const mode = options?.serviceMode ?? getServiceMode();
    if (mode === "mock") {
      const match = SYNTHETIC_POLICYLENS_ANALYSES.find((item) => item.analysisId === analysisId);
      if (!match) {
        return {
          ok: false,
          mode: "failed",
          statusCode: 404,
          message: `Synthetic PolicyLens analysis '${analysisId}' was not found.`,
        };
      }
      return {
        ok: true,
        mode: "local_preview_only",
        data: { ...match },
        message: "Loaded synthetic PolicyLens document analysis.",
      };
    }

    const baseUrl = resolveBaseUrl(options);
    if (!baseUrl) {
      return {
        ok: false,
        mode: "failed",
        message: "Live PolicyLens analysis endpoint is unconfigured.",
      };
    }

    try {
      const payload = await apiFetchJson<unknown>(
        { baseUrl },
        `/api/v1/policylens/analyses/${encodeURIComponent(analysisId)}`,
        { method: "GET" },
      );
      const parsed = livePolicyAnalysisSchema.safeParse(payload);
      if (!parsed.success) {
        return {
          ok: false,
          mode: "validation_error",
          message: "Live PolicyLens document failed strict provenance validation.",
        };
      }
      return {
        ok: true,
        mode: "live_verified",
        data: parsed.data,
        message:
          parsed.data.dataOrigin === "live_verified"
            ? "Loaded verified live PolicyLens document."
            : "Loaded PolicyLens document (review required).",
      };
    } catch (err) {
      return formatLiveError(err, "Live PolicyLens document lookup");
    }
  },

  async getSignedDocumentUrl(
    analysisId: string,
    options?: PolicyLensAdapterOptions,
  ): Promise<
    PolicyLensAdapterResult<{
      signedUrl: string;
      expiresInSeconds: number | null;
      fileName: string;
      mimeType: string | null;
      storageMode: string;
    }>
  > {
    const mode = options?.serviceMode ?? getServiceMode();
    if (mode === "mock") {
      return {
        ok: false,
        mode: "failed",
        message: "Signed private Storage document URLs require live mode.",
      };
    }
    const baseUrl = resolveBaseUrl(options);
    if (!baseUrl) {
      return {
        ok: false,
        mode: "failed",
        message: "Live PolicyLens document URL endpoint is unconfigured.",
      };
    }
    try {
      const payload = await apiFetchJson<{
        signedUrl?: string;
        expiresInSeconds?: number | null;
        fileName?: string;
        mimeType?: string | null;
        storageMode?: string;
      }>(
        { baseUrl },
        `/api/v1/policylens/analyses/${encodeURIComponent(analysisId)}/document-url`,
        { method: "GET" },
      );
      if (!payload.signedUrl) {
        return {
          ok: false,
          mode: "failed",
          message: "Signed URL response did not include a document URL.",
        };
      }
      return {
        ok: true,
        mode: "live_verified",
        data: {
          signedUrl: payload.signedUrl,
          expiresInSeconds: payload.expiresInSeconds ?? null,
          fileName: payload.fileName ?? "policy-document",
          mimeType: payload.mimeType ?? null,
          storageMode: payload.storageMode ?? "supabase_signed_url",
        },
        message: "Generated owner-scoped private storage document URL.",
      };
    } catch (err) {
      return formatLiveError(err, "Live PolicyLens signed document URL");
    }
  },

  async uploadAndAnalyze(params: {
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    file?: File;
    consents: ConsentRecord[];
    simulateCorruptFile?: boolean;
    options?: PolicyLensAdapterOptions;
  }): Promise<
    PolicyLensAdapterResult<{
      job: PolicyUploadJob;
      analysis: PolicyLensDocumentAnalysis | null;
    }>
  > {
    const nowIso = new Date().toISOString();
    const guards = evaluatePolicyLensConsentGuards(params.consents);

    // Must check document intelligence consent BEFORE queuing, parsing, or reading any file
    if (!guards.uploadAndExtractionAllowed) {
      return {
        ok: false,
        mode: "consent_paused",
        message:
          "Upload and clause extraction paused: grant 'PolicyLens Document Ingestion & Analysis' consent before uploading a file.",
      };
    }

    const metadataCheck = policyUploadMetadataSchema.safeParse({
      fileName: params.fileName,
      mimeType: params.mimeType,
      sizeBytes: params.fileSizeBytes,
    });
    if (!metadataCheck.success) {
      return {
        ok: false,
        mode: "validation_error",
        message:
          metadataCheck.error.issues[0]?.message ??
          "Invalid policy document metadata. Upload a PDF or DOCX file up to 15 MB.",
      };
    }

    const jobId = `job-${Date.now()}`;
    const mode = params.options?.serviceMode ?? getServiceMode();

    if (mode === "mock") {
      if (params.simulateCorruptFile || params.fileName.toLowerCase().includes("corrupt")) {
        const failedJob: PolicyUploadJob = {
          jobId,
          fileName: metadataCheck.data.fileName,
          mimeType: metadataCheck.data.mimeType,
          fileSizeBytes: metadataCheck.data.sizeBytes,
          stage: "failed",
          failureReason:
            "Simulated OCR / file integrity failure in Local Preview (corrupted or password-protected PDF).",
          isLocalPreviewSimulation: true,
          startedAt: nowIso,
          updatedAt: nowIso,
        };
        return {
          ok: false,
          mode: "failed",
          failedJob,
          message: failedJob.failureReason ?? "Document extraction failed.",
        };
      }

      const analysisId = `syn-upload-${Date.now()}`;
      const uploadedAnalysis: PolicyLensDocumentAnalysis = {
        analysisId,
        fileName: metadataCheck.data.fileName,
        extractionStatus: "completed",
        sections: [
          {
            sectionName: "Uploaded Schedule Summary (Local Preview Mock)",
            category: "benefits",
            verbatimWording: `[Local Preview Extracted Wording from ${metadataCheck.data.fileName}] Death benefit clause detected in uploaded policy text; verify exact Sum Assured schedule against original insurer PDF.`,
            plainLanguageSummary:
              "Shows extracted protection wording in Local Preview — live OCR worker parsing runs in Stage 4.",
            citation: {
              publisher: "User Uploaded Policy (Local Preview Simulation)",
              sourceUrl: `urn:navisure:local-preview:upload:${analysisId}`,
              documentTitle: metadataCheck.data.fileName,
              productVersion: "local-preview-upload",
              retrievalTimestamp: nowIso,
              checksum: `local-sha256-${analysisId}`,
              pageNumber: 1,
              sectionRef: "Section 1 (Simulated OCR)",
              parserOrOcrVersion: "mock-f4a",
              extractionConfidence: 0.89,
              reviewStatus: "requires_human_review",
            },
          },
        ],
        conflictsDetected: [],
        missingInformation: [
          "Live server-side PDF/DOCX OCR, page bounding boxes, and checksum verification require Stage 4 Python worker.",
        ],
        claims: [],
        dataOrigin: "mock_adapter",
      };

      const completedJob: PolicyUploadJob = {
        jobId,
        fileName: metadataCheck.data.fileName,
        mimeType: metadataCheck.data.mimeType,
        fileSizeBytes: metadataCheck.data.sizeBytes,
        stage: "completed",
        analysisId,
        isLocalPreviewSimulation: true,
        startedAt: nowIso,
        updatedAt: nowIso,
      };

      return {
        ok: true,
        mode: "local_preview_only",
        data: { job: completedJob, analysis: uploadedAnalysis },
        message:
          "Processed policy upload in Local Preview simulation. No file was transmitted to cloud storage or OCR workers.",
      };
    }

    const baseUrl = resolveBaseUrl(params.options);
    if (!baseUrl) {
      return {
        ok: false,
        mode: "failed",
        message: "Live PolicyLens upload endpoint is unconfigured.",
      };
    }

    try {
      const fetchInit: RequestInit = params.file
        ? (() => {
            const fd = new FormData();
            fd.append("file", params.file, params.fileName);
            return { method: "POST", body: fd };
          })()
        : {
            method: "POST",
            body: JSON.stringify(metadataCheck.data),
          };
      const payload = await apiFetchJson<unknown>(
        { baseUrl, timeoutMs: 60_000 },
        "/api/v1/policylens/upload",
        fetchInit,
      );
      const parsed = livePolicyUploadResponseSchema.safeParse(payload);
      if (!parsed.success) {
        return {
          ok: false,
          mode: "validation_error",
          message: "Live upload response failed strict provenance schema validation.",
        };
      }

      const hydratedAnalysis = await this.getAnalysis(parsed.data.analysisId, params.options);

      return {
        ok: true,
        mode: "live_verified",
        data: {
          job: {
            jobId: parsed.data.jobId,
            fileName: metadataCheck.data.fileName,
            mimeType: metadataCheck.data.mimeType,
            fileSizeBytes: metadataCheck.data.sizeBytes,
            stage: parsed.data.extractionStatus,
            analysisId: parsed.data.analysisId,
            isLocalPreviewSimulation: false,
            startedAt: nowIso,
            updatedAt: nowIso,
          },
          analysis: hydratedAnalysis.ok ? hydratedAnalysis.data : null,
        },
        message: "Uploaded document parsed and saved via live PolicyLens extraction.",
      };
    } catch (err) {
      return formatLiveError(err, "Live PolicyLens upload");
    }
  },

  async verifyClaim(params: {
    analysis: PolicyLensDocumentAnalysis;
    claimText: string;
    consents: ConsentRecord[];
    options?: PolicyLensAdapterOptions;
  }): Promise<PolicyLensAdapterResult<PolicyClaimVerification>> {
    const inputValid = policyClaimVerificationInputSchema.safeParse({
      analysisId: params.analysis.analysisId,
      claimText: params.claimText,
    });
    if (!inputValid.success) {
      return {
        ok: false,
        mode: "validation_error",
        message: inputValid.error.issues[0]?.message ?? "Enter a claim statement to check.",
      };
    }

    const guards = evaluatePolicyLensConsentGuards(params.consents);
    if (!guards.aiSummariesAndClaimChecksAllowed) {
      return {
        ok: false,
        mode: "consent_paused",
        message:
          "Claim verification requires both 'PolicyLens Document Ingestion & Analysis' and 'Unified Conversational AI Explanations' (ai_advisory) consents.",
      };
    }

    const mode = params.options?.serviceMode ?? getServiceMode();
    if (mode === "mock") {
      const verdict = verifyMockClaimAgainstAnalysis(params.analysis, inputValid.data.claimText);
      return {
        ok: true,
        mode: "local_preview_only",
        data: verdict,
        message:
          verdict.verdict === "unknown_requires_review"
            ? "Claim could not be verified from extracted clauses — flagged Unknown / Requires Human Review."
            : "Claim verified against extracted wording (Local Preview).",
      };
    }

    const baseUrl = resolveBaseUrl(params.options);
    if (!baseUrl) {
      return {
        ok: false,
        mode: "failed",
        message: "Live PolicyLens claim-verification endpoint is unconfigured.",
      };
    }

    try {
      const payload = await apiFetchJson<unknown>(
        { baseUrl, timeoutMs: 60_000 },
        `/api/v1/policylens/analyses/${encodeURIComponent(params.analysis.analysisId)}/verify-claim`,
        {
          method: "POST",
          body: JSON.stringify({ claim_text: inputValid.data.claimText }),
        },
      );
      const parsed = livePolicyClaimVerdictSchema.safeParse(payload);
      if (!parsed.success) {
        return {
          ok: false,
          mode: "validation_error",
          message: "Live claim verification response failed strict citation/provenance validation.",
        };
      }
      return {
        ok: true,
        mode: "live_verified",
        data: parsed.data,
        message: "Claim verification verdict returned by live service.",
      };
    } catch (err) {
      return formatLiveError(err, "Live PolicyLens claim verification");
    }
  },

  compareAnalyses(
    analyses: PolicyLensDocumentAnalysis[],
    pairIds: [string, string],
  ): PolicyLensAdapterResult<PolicyComparisonMatrix> {
    const pairCheck = policyComparisonSelectionSchema.safeParse(pairIds);
    if (!pairCheck.success) {
      return {
        ok: false,
        mode: "validation_error",
        message: pairCheck.error.issues[0]?.message ?? "Select two distinct policy analyses.",
      };
    }

    const left = analyses.find((a) => a.analysisId === pairCheck.data[0]);
    const right = analyses.find((a) => a.analysisId === pairCheck.data[1]);
    if (!left || !right) {
      return {
        ok: false,
        mode: "validation_error",
        message: "One or both selected PolicyLens documents could not be found.",
      };
    }

    const matrix = buildPolicyComparisonMatrix(left, right);
    return {
      ok: true,
      mode: matrix.dataOrigin === "live_verified" ? "live_verified" : "local_preview_only",
      data: matrix,
      message: `Comparing ${left.fileName} vs. ${right.fileName}.`,
    };
  },

  async flagForHumanReview(params: {
    analysisId: string;
    reason: string;
    options?: PolicyLensAdapterOptions;
  }): Promise<PolicyLensAdapterResult<PolicyHumanReviewReceipt>> {
    const valid = policyHumanReviewRequestSchema.safeParse({
      analysisId: params.analysisId,
      reason: params.reason,
    });
    if (!valid.success) {
      return {
        ok: false,
        mode: "validation_error",
        message: valid.error.issues[0]?.message ?? "Provide a clear reason for advisor review.",
      };
    }

    const mode = params.options?.serviceMode ?? getServiceMode();
    const submittedAt = new Date().toISOString();

    if (mode === "mock") {
      return {
        ok: true,
        mode: "local_preview_only",
        data: {
          ticketId: `syn-review-${Date.now()}`,
          analysisId: valid.data.analysisId,
          reason: valid.data.reason,
          status: "queued_local_preview",
          submittedAt,
          message:
            "Flagged for Human Advisor Review in Local Preview session. Live review queue dispatch activates with Stage 2 backend.",
        },
        message: "Human review escalation saved locally (Local Preview).",
      };
    }

    const baseUrl = resolveBaseUrl(params.options);
    if (!baseUrl) {
      return {
        ok: false,
        mode: "failed",
        message: "Live PolicyLens human-review escalation endpoint is unconfigured.",
      };
    }

    try {
      const payload = await apiFetchJson<PolicyHumanReviewReceipt>(
        { baseUrl },
        `/api/v1/policylens/analyses/${encodeURIComponent(valid.data.analysisId)}/human-review`,
        {
          method: "POST",
          body: JSON.stringify({ reason: valid.data.reason }),
        },
      );
      return {
        ok: true,
        mode: "live_verified",
        data: payload,
        message: "Document flagged for licensed human advisor review.",
      };
    } catch (err) {
      return formatLiveError(err, "Live PolicyLens human-review escalation");
    }
  },
};
