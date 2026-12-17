import { z } from "zod";
import { futureShieldInputSchema } from "@navisure/shared-schemas";
import type { SupplementalEngineInputs } from "./financialIntelligenceTypes";

export { futureShieldInputSchema };

export const ENGINE_FIELD_STATUSES = [
  "known",
  "zero",
  "unknown",
  "not_provided",
  "not_applicable",
] as const;

export const engineFieldStatusSchema = z.enum(ENGINE_FIELD_STATUSES);

const MAX_INR_BOUND = 500_000_000; // ₹50 Cr defensive input cap aligned with F4-C bounds

/**
 * Preserves NaviSuRe's strict Unknown vs. Explicitly Zero (₹0) boundary on numeric supplemental inputs.
 */
export const supplementalAmountFieldSchema = z
  .object({
    value: z.number().finite().min(0, "Amount cannot be negative.").max(MAX_INR_BOUND).nullable(),
    status: engineFieldStatusSchema,
  })
  .superRefine((field, ctx) => {
    if (field.status === "known") {
      if (field.value === null || field.value <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["value"],
          message:
            "Enter a positive INR amount or switch status to Explicitly Zero (₹0) or Unknown.",
        });
      }
      return;
    }

    if (field.status === "zero" && field.value !== 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["value"],
        message: "Explicitly Zero status must preserve ₹0.",
      });
      return;
    }

    if (
      (field.status === "unknown" ||
        field.status === "not_provided" ||
        field.status === "not_applicable") &&
      field.value !== null
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["value"],
        message: "Unknown or Not Provided fields must never store a numeric ₹0 substitute.",
      });
    }
  });

export const supplementalEngineInputsSchema = z.object({
  liquidSavings: supplementalAmountFieldSchema,
  illiquidPropertyAssets: supplementalAmountFieldSchema,
  futureGoalsTarget: supplementalAmountFieldSchema,
  annualPremiumBudget: supplementalAmountFieldSchema,
  individualCoverBreakdown: supplementalAmountFieldSchema,
  employerGroupCoverBreakdown: supplementalAmountFieldSchema,
});

export const assumptionProfileSchema = z.enum([
  "conservative",
  "baseline",
  "extended_horizon",
]);

/**
 * Enforces explicit acknowledgment that life cover does not substitute for health or job-loss
 * insurance at calculation submission time (never blocks partial profile drafts).
 */
export const calculationAssumptionsSchema = z.object({
  assumptionProfile: assumptionProfileSchema,
  includeEmployerGroupCover: z.boolean(),
  acknowledgesNonHealthJobLossBoundary: z.literal(true, {
    error:
      "Confirm acknowledgment that life insurance protects mortality needs and does not replace health or job-loss cover.",
  }),
});

export const scenarioComparisonRequestSchema = z.object({
  runId: z.string().min(1).optional(),
  annualPremiumBudget: supplementalAmountFieldSchema,
  tenuresYears: z
    .array(z.number().int().min(5, "Minimum tenure is 5 years.").max(50, "Maximum tenure is 50 years."))
    .min(1, "Select at least one policy tenure to compare.")
    .max(4, "Compare up to 4 policy tenures at once.")
    .refine(
      (tenures) => new Set(tenures).size === tenures.length,
      "Select unique policy tenures without duplicates.",
    ),
  assumptionProfile: assumptionProfileSchema,
  coverageFocus: z.enum(["balanced_needs", "gap_closing", "hlv_full"]),
});

export const futureShieldScenarioRequestSchema = futureShieldInputSchema.extend({
  presetId: z.string().min(1).optional(),
  presetLabel: z.string().max(120).optional(),
});

/**
 * Runtime contract validators for live backend responses (`NEXT_PUBLIC_SERVICE_MODE=live`).
 * Prevents malformed or mock-labelled HTTP responses from being presented as authoritative live engine output.
 */
export const liveCalculationProvenanceSchema = z.object({
  engineVersion: z
    .string()
    .min(1)
    .refine(
      (v) => !v.toLowerCase().includes("mock"),
      "Live calculation provenance must not report a mock engineVersion.",
    ),
  computedBy: z.literal("python_deterministic_engine"),
  computedAt: z.string().min(1),
  assumptions: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
  missingInputs: z.array(z.string()),
  limitations: z.array(z.string()),
  dataOrigin: z.literal("live_verified"),
});

export const liveFinancialCalculationRunSchema = z.object({
  runId: z.string().min(1),
  profileSnapshotId: z.string().min(1),
  hlvRecommendedCoverInr: z.number().finite().min(0),
  needsApproachCoverInr: z.number().finite().min(0),
  itemizedBreakdown: z.object({
    incomeReplacementInr: z.number().finite().min(0),
    liabilitiesToClearInr: z.number().finite().min(0),
    educationAndLongTermGoalsInr: z.number().finite().min(0),
    eligibleLiquidAssetsOffsetInr: z.number().finite().min(0),
    existingLifeCoverOffsetInr: z.number().finite().min(0),
  }),
  netRequiredCoverInr: z.number().finite().min(0),
  protectionGapInr: z.number().finite().min(0),
  recommendedTenureYears: z.number().int().min(1).max(60),
  estimatedAffordablePremiumInr: z.number().finite().min(0),
  affordabilityStatus: z.enum(["within_budget", "stretched", "exceeds_budget", "budget_not_provided"]),
  provenance: liveCalculationProvenanceSchema,
});

export const liveScenarioComparisonSchema = z.object({
  comparisonId: z.string().min(1),
  baselineRunId: z.string().min(1),
  computedAt: z.string().min(1),
  engineVersion: z
    .string()
    .min(1)
    .refine(
      (v) => !v.toLowerCase().includes("mock"),
      "Live scenario engineVersion cannot be a mock version.",
    ),
  computedBy: z.literal("python_deterministic_engine"),
  dataOrigin: z.literal("live_verified"),
  statedBudgetInr: z.number().finite().min(0).nullable(),
  statedBudgetStatus: engineFieldStatusSchema,
  coverageFocus: z.enum(["balanced_needs", "gap_closing", "hlv_full"]).optional(),
  options: z.array(
    z.object({
      optionId: z.string().min(1),
      label: z.string().min(1),
      tenureYears: z.number().int().min(5).max(50),
      proposedCoverInr: z.number().finite().min(0),
      indicativeAnnualPremiumMinInr: z.number().finite().min(0),
      indicativeAnnualPremiumMaxInr: z.number().finite().min(0),
      residualGapInr: z.number().finite().min(0),
      affordabilityStatus: z.enum([
        "within_budget",
        "stretched",
        "exceeds_budget",
        "budget_not_provided",
      ]),
      assumptionProfile: assumptionProfileSchema,
      coverageFocus: z.enum(["balanced_needs", "gap_closing", "hlv_full"]).optional(),
      deltaFromBaselineSummary: z.string().min(1),
      tradeoffNote: z.string().min(1),
    }),
  ),
  unavailableTenures: z
    .array(
      z.object({
        tenureYears: z.number().int(),
        reason: z.string().min(1),
      }),
    )
    .optional(),
  caveatBanner: z.string().min(1),
  limitations: z.array(z.string()),
});

export const liveFutureShieldResponseSchema = z.object({
  scenarioId: z.string().min(1),
  input: futureShieldInputSchema,
  baselineShortfallInr: z.number().finite().min(0),
  stressedShortfallInr: z.number().finite().min(0),
  monthlySurplusBeforeInr: z.number().finite(),
  monthlySurplusAfterInr: z.number().finite(),
  premiumAffordabilityFlag: z.enum([
    "sustainable_in_scenario",
    "strained_in_scenario",
    "unaffordable_in_scenario",
  ]),
  isHypotheticalSensitivityOnly: z.literal(true),
  assumptionsAndLimitations: z.array(z.string()).min(1),
  dataOrigin: z.literal("live_verified"),
  computedAt: z.string().min(1),
  engineVersion: z
    .string()
    .min(1)
    .refine(
      (v) => !v.toLowerCase().includes("mock"),
      "Live FutureShield engineVersion cannot report a mock identifier.",
    ),
  computedBy: z.literal("python_deterministic_engine"),
});

export function createInitialSupplementalEngineInputs(): SupplementalEngineInputs {
  return {
    liquidSavings: { value: null, status: "not_provided" },
    illiquidPropertyAssets: { value: null, status: "not_provided" },
    futureGoalsTarget: { value: null, status: "not_provided" },
    annualPremiumBudget: { value: null, status: "not_provided" },
    individualCoverBreakdown: { value: null, status: "not_provided" },
    employerGroupCoverBreakdown: { value: null, status: "not_provided" },
  };
}
