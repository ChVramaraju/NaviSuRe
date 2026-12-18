import { z } from "zod";
import {
  ALLOWED_POLICY_MIME_TYPES,
  MAX_POLICY_FILE_BYTES,
  policyUploadMetadataSchema,
} from "@navisure/shared-schemas";

export { ALLOWED_POLICY_MIME_TYPES, MAX_POLICY_FILE_BYTES, policyUploadMetadataSchema };

export const policyClaimVerificationInputSchema = z.object({
  analysisId: z.string().trim().min(1, "Select an analyzed document before verifying a claim."),
  claimText: z
    .string()
    .trim()
    .min(5, "Enter the marketing or advisor claim to verify (at least 5 characters).")
    .max(320, "Keep the claim statement under 320 characters."),
});

export const policyComparisonSelectionSchema = z
  .tuple([z.string().trim().min(1), z.string().trim().min(1)])
  .refine(
    ([leftId, rightId]) => leftId !== rightId,
    "Select two different policy documents to compare clauses side-by-side.",
  );

export const policyHumanReviewRequestSchema = z.object({
  analysisId: z.string().trim().min(1),
  reason: z
    .string()
    .trim()
    .min(8, "Explain what unclear clause or conflict needs human advisor review.")
    .max(500, "Keep review notes under 500 characters."),
});

const liveCitationSchema = z.object({
  publisher: z.string().min(1),
  sourceUrl: z.string().min(1),
  documentTitle: z.string().min(1),
  productVersion: z.string().min(1),
  effectiveDate: z.string().optional(),
  retrievalTimestamp: z.string().min(1),
  checksum: z.string().min(1),
  pageNumber: z.number().int().min(1).optional(),
  sectionRef: z.string().optional(),
  parserOrOcrVersion: z
    .string()
    .optional()
    .refine(
      (v) => !v || !v.toLowerCase().includes("mock"),
      "Live PolicyLens parserOrOcrVersion cannot report a mock identifier.",
    ),
  extractionConfidence: z.number().min(0).max(1).optional(),
  reviewStatus: z.enum(["verified", "requires_human_review"]),
});

export const livePolicyClaimVerdictSchema = z.object({
  claimId: z.string().min(1),
  claimText: z.string().min(1),
  verdict: z.enum(["supported", "contradicted", "unknown_requires_review"]),
  verbatimPolicyExcerpt: z.string().optional(),
  aiExplanation: z.string().min(1),
  requiresHumanReview: z.boolean(),
  citation: liveCitationSchema.optional(),
});

export const livePolicyAnalysisSchema = z.object({
  analysisId: z.string().min(1),
  fileName: z.string().min(1),
  extractionStatus: z.enum([
    "queued",
    "extracting",
    "layout_analyzing",
    "completed",
    "failed",
    "requires_review",
  ]),
  sections: z.array(
    z.object({
      sectionName: z.string().min(1),
      category: z.enum(["benefits", "conditions", "exclusions", "waiting_period", "other"]),
      verbatimWording: z.string().min(1),
      plainLanguageSummary: z.string().min(1),
      citation: liveCitationSchema,
    }),
  ),
  conflictsDetected: z.array(z.string()),
  missingInformation: z.array(z.string()),
  claims: z.array(livePolicyClaimVerdictSchema),
  dataOrigin: z.enum(["live_verified", "unverified_upload", "requires_review"]),
});

export const livePolicyUploadResponseSchema = z.object({
  jobId: z.string().min(1),
  analysisId: z.string().min(1),
  extractionStatus: z.enum(["queued", "extracting", "layout_analyzing", "completed", "requires_review"]),
  dataOrigin: z.enum(["live_verified", "unverified_upload", "requires_review"]),
});
