import { z } from "zod";
import { APP_ROLES } from "@navisure/shared-config";

export const adminHighRiskReasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(15, "Provide a specific governance rationale (minimum 15 characters for audit trail)")
    .max(500),
  confirmed: z.literal(true, {
    error: "Confirm impact across downstream portals before applying this governance action",
  }),
});

export const adminProductDraftSchema = z
  .object({
    productName: z.string().trim().min(4, "Enter a descriptive product name").max(120),
    insurerName: z.string().trim().min(3, "Specify insurer label (Synthetic Demo Only)").max(120),
    category: z.enum([
      "pure_term",
      "term_return_of_premium",
      "whole_life",
      "savings_hybrid",
    ]),
    minEntryAge: z.number().int().min(18).max(75),
    maxEntryAge: z.number().int().min(18).max(85),
    minSumAssuredInr: z.number().int().min(100_000).max(500_000_000),
    maxSumAssuredInr: z.number().int().min(100_000).max(1_000_000_000),
    minTenureYears: z.number().int().min(5).max(60),
    maxTenureYears: z.number().int().min(5).max(80),
    indicativeAnnualPremiumInr: z.number().int().min(1_000).max(5_000_000),
    provenanceTier: z.enum([
      "officially_verified",
      "insurer_provided",
      "document_extracted",
      "indicative",
      "unknown_not_verified",
      "synthetic_demo",
    ]),
    publisher: z.string().trim().min(3, "Provenance publisher is required"),
    sourceUrl: z.string().trim().min(4, "Source reference URL/URN is required"),
    productVersion: z.string().trim().min(2, "Version tag is required"),
    checksum: z.string().trim().min(4, "Artifact checksum or fixture hash required"),
  })
  .superRefine((val, ctx) => {
    if (val.minEntryAge > val.maxEntryAge) {
      ctx.addIssue({
        code: "custom",
        path: ["maxEntryAge"],
        message: "Max entry age must be >= min entry age",
      });
    }
    if (val.minSumAssuredInr > val.maxSumAssuredInr) {
      ctx.addIssue({
        code: "custom",
        path: ["maxSumAssuredInr"],
        message: "Max sum assured must be >= min sum assured",
      });
    }
    if (val.minTenureYears > val.maxTenureYears) {
      ctx.addIssue({
        code: "custom",
        path: ["maxTenureYears"],
        message: "Max tenure must be >= min tenure",
      });
    }
  });

export type AdminProductDraftInput = z.infer<typeof adminProductDraftSchema>;

export const adminEligibilityRuleUpdateSchema = z
  .object({
    ruleId: z.string().min(1),
    minEntryAge: z.number().int().min(18).max(75),
    maxEntryAge: z.number().int().min(18).max(85),
    minMonthlyIncomeInr: z.number().int().min(0).max(10_000_000),
    active: z.boolean(),
    reason: z.string().trim().min(15, "Provide deterministic rule change rationale (min 15 chars)"),
  })
  .superRefine((val, ctx) => {
    if (val.minEntryAge > val.maxEntryAge) {
      ctx.addIssue({
        code: "custom",
        path: ["maxEntryAge"],
        message: "Max entry age must be >= min entry age",
      });
    }
  });

export type AdminEligibilityRuleUpdateInput = z.infer<typeof adminEligibilityRuleUpdateSchema>;

export const adminRbacUpdateSchema = z.object({
  operatorId: z.string().min(1),
  nextRole: z.enum(["admin", "ops"]),
  reason: z.string().trim().min(15, "Provide security authorization rationale (min 15 chars)"),
});

export const adminGlobalConfigUpdateSchema = z.object({
  maintenanceBannerEnabled: z.boolean(),
  maintenanceBannerMessage: z.string().trim().max(240),
  weeklyNotificationCap: z.number().int().min(1).max(21),
  reason: z.string().trim().min(15, "Provide configuration change rationale (min 15 chars)"),
});

export const AUTHORITATIVE_APP_ROLES = APP_ROLES;
