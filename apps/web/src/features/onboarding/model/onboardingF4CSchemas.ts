import { z } from "zod";
import type { IncomeFrequency } from "./onboardingState";

export const INCOME_FREQUENCY_OPTIONS: Array<{ value: IncomeFrequency; label: string }> = [
  { value: "monthly", label: "Monthly" },
  { value: "annual", label: "Annual / Yearly" },
  { value: "irregular", label: "Irregular / Seasonal" },
];

export const LOAN_TYPE_OPTIONS = [
  "Home loan",
  "Education loan",
  "Vehicle loan",
  "Personal loan",
  "Business / Gold loan",
  "Combined loans",
] as const;

export const POLICY_STATUS_OPTIONS = [
  "Active (premiums paid up to date)",
  "Active via employer group cover",
  "Lapsed / in grace period",
  "Paid-up / maturing soon",
  "Unknown / need to check policy document",
] as const;

export function parseNonNegativeInr(raw: string): number | null {
  const cleaned = raw.replace(/[₹,\s]/g, "").trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num);
}

export const financialResponsibilitiesFormSchema = z
  .object({
    incomeMode: z.enum(["known", "zero", "unknown"]),
    monthlyIncomeInput: z.string().trim(),
    incomeFrequency: z.enum(["monthly", "annual", "irregular"]),
    expensesMode: z.enum(["known", "zero", "unknown"]),
    monthlyExpensesInput: z.string().trim(),
    loanStatus: z.enum(["yes", "no", "unknown"]),
    loanType: z.string().trim().max(100),
    outstandingBalanceMode: z.enum(["known", "unknown"]),
    outstandingBalanceInput: z.string().trim(),
    emiMode: z.enum(["known", "unknown"]),
    monthlyEmiInput: z.string().trim(),
    futureGoalsMode: z.enum(["known", "none", "unknown"]),
    futureResponsibilitiesSummary: z.string().trim().max(240),
    horizonMode: z.enum(["known", "unknown", "not_applicable"]),
    futureGoalHorizonInput: z.string().trim(),
  })
  .superRefine((data, ctx) => {
    if (data.incomeMode === "known") {
      const inc = parseNonNegativeInr(data.monthlyIncomeInput);
      if (inc === null || inc <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["monthlyIncomeInput"],
          message:
            "Enter a positive approximate monthly income in INR (or select Explicit ₹0 / Unknown).",
        });
      } else if (inc > 50_000_000) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["monthlyIncomeInput"],
          message: "Please verify monthly income amount (exceeds ₹5,00,00,000/month cap).",
        });
      }
    }

    if (data.expensesMode === "known") {
      const exp = parseNonNegativeInr(data.monthlyExpensesInput);
      if (exp === null || exp <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["monthlyExpensesInput"],
          message:
            "Enter approximate monthly household expenses in INR (or select Explicit ₹0 / Unknown).",
        });
      } else if (exp > 50_000_000) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["monthlyExpensesInput"],
          message: "Please verify monthly expense amount (exceeds ₹5,00,00,000 cap).",
        });
      }
    }

    if (data.loanStatus === "yes") {
      if (data.loanType.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["loanType"],
          message: "Specify your primary or combined loan type (e.g., Home loan).",
        });
      }

      if (data.outstandingBalanceMode === "known") {
        const bal = parseNonNegativeInr(data.outstandingBalanceInput);
        if (bal === null || bal <= 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["outstandingBalanceInput"],
            message:
              "Enter approximate outstanding loan balance in INR, or mark Unknown if unsure.",
          });
        } else if (bal > 500_000_000) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["outstandingBalanceInput"],
            message: "Please verify outstanding loan balance (exceeds ₹50,00,00,000 cap).",
          });
        }
      }

      if (data.emiMode === "known") {
        const emi = parseNonNegativeInr(data.monthlyEmiInput);
        if (emi === null || emi <= 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["monthlyEmiInput"],
            message: "Enter approximate monthly EMI in INR, or select Unknown.",
          });
        } else if (emi > 20_000_000) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["monthlyEmiInput"],
            message: "Please verify monthly EMI amount.",
          });
        }
      }
    }

    if (data.futureGoalsMode === "known") {
      if (data.futureResponsibilitiesSummary.length < 3) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["futureResponsibilitiesSummary"],
          message:
            "Describe upcoming responsibilities/goals (e.g., Child higher education, retirement corpus) or choose None / Unknown.",
        });
      }
      if (data.horizonMode === "known") {
        const yrs = Number(data.futureGoalHorizonInput);
        if (!data.futureGoalHorizonInput || !Number.isInteger(yrs) || yrs < 1 || yrs > 50) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["futureGoalHorizonInput"],
            message: "Enter a time horizon between 1 and 50 years, or mark Unknown.",
          });
        }
      }
    }
  });

export type FinancialResponsibilitiesFormValues = z.infer<
  typeof financialResponsibilitiesFormSchema
>;

export const existingProtectionFormSchema = z
  .object({
    individualCoverStatus: z.enum(["yes", "no", "unknown"]),
    employerCoverStatus: z.enum(["yes", "no", "unknown"]),
    coverageAmountMode: z.enum(["known", "zero", "unknown"]),
    approximateCoverageInput: z.string().trim(),
    policyStatusMode: z.enum(["known", "unknown", "not_applicable"]),
    policyStatus: z.string().trim().max(160),
  })
  .superRefine((data, ctx) => {
    if (data.coverageAmountMode === "known") {
      const cov = parseNonNegativeInr(data.approximateCoverageInput);
      if (cov === null || cov <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["approximateCoverageInput"],
          message:
            "Enter approximate total life insurance cover in INR, or choose Explicitly Zero (₹0) / Unknown.",
        });
      } else if (cov > 1_000_000_000) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["approximateCoverageInput"],
          message: "Please verify coverage amount (exceeds ₹100,00,00,000 cap).",
        });
      }
    }

    if (
      (data.individualCoverStatus === "yes" || data.employerCoverStatus === "yes") &&
      data.coverageAmountMode === "zero"
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["coverageAmountMode"],
        message:
          "Since you indicated active life cover (individual or employer), select Known or Unknown (Never ₹0) for coverage amount.",
      });
    }

    if (data.policyStatusMode === "known" && data.policyStatus.length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["policyStatus"],
        message: "Select or describe policy status, or choose Unknown / Not Applicable.",
      });
    }
  });

export type ExistingProtectionFormValues = z.infer<typeof existingProtectionFormSchema>;
