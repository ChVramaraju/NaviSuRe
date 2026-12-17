import { z } from "zod";
import type {
  EmploymentType,
  MaritalStatus,
  OnboardingFieldStatus,
  SupportLevel,
} from "./onboardingState";

export const EMPLOYMENT_TYPE_OPTIONS: Array<{ value: EmploymentType; label: string }> = [
  { value: "salaried", label: "Salaried Employee" },
  { value: "self_employed", label: "Self-Employed / Professional" },
  { value: "business", label: "Business Owner" },
  { value: "homemaker", label: "Homemaker" },
  { value: "retired", label: "Retired" },
  { value: "other", label: "Other" },
];

export const MARITAL_STATUS_OPTIONS: Array<{ value: MaritalStatus; label: string }> = [
  { value: "single", label: "Single / Unmarried" },
  { value: "married", label: "Married" },
  { value: "widowed", label: "Widowed" },
  { value: "separated", label: "Separated / Divorced" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
];

export const SUPPORT_LEVEL_OPTIONS: Array<{ value: SupportLevel; label: string }> = [
  { value: "primary", label: "Primary supporter (main household earner for them)" },
  { value: "partial", label: "Partial supporter (shared or supplemental support)" },
  { value: "none", label: "Not financially supporting right now" },
];

export function computeAgeFromDob(dobIso: string, referenceDate = new Date()): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dobIso)) return null;
  const [yStr, mStr, dStr] = dobIso.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;

  const birth = new Date(y, m - 1, d);
  if (
    birth.getFullYear() !== y ||
    birth.getMonth() !== m - 1 ||
    birth.getDate() !== d
  ) {
    return null;
  }

  let age = referenceDate.getFullYear() - y;
  const monthDiff = referenceDate.getMonth() - (m - 1);
  if (monthDiff < 0 || (monthDiff === 0 && referenceDate.getDate() < d)) {
    age -= 1;
  }
  return age;
}

export const personalProfileFormSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Enter your full name (at least 2 characters).")
      .max(120, "Full name must be 120 characters or fewer."),
    dateOfBirthKnown: z.boolean(),
    dateOfBirth: z.string().trim(),
    cityAndLocation: z
      .string()
      .trim()
      .min(2, "Enter your city or town (e.g., Bengaluru, Pune, Jaipur).")
      .max(120),
    occupation: z
      .string()
      .trim()
      .min(2, "Enter your occupation (e.g., Software Engineer, Teacher, Shop Owner).")
      .max(120),
    employmentType: z.enum(["salaried", "self_employed", "business", "homemaker", "retired", "other"]),
    incomeSourceStatus: z.enum(["known", "unknown", "not_applicable"]),
    incomeSource: z.string().trim().max(160),
  })
  .superRefine((data, ctx) => {
    if (data.dateOfBirthKnown) {
      if (!data.dateOfBirth) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["dateOfBirth"],
          message: "Select your date of birth, or mark it as Unknown if you are unsure.",
        });
        return;
      }
      const age = computeAgeFromDob(data.dateOfBirth);
      if (age === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["dateOfBirth"],
          message: "Enter a valid calendar date in YYYY-MM-DD format.",
        });
        return;
      }
      if (age < 18) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["dateOfBirth"],
          message: "Applicant must be at least 18 years old.",
        });
      } else if (age > 85) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["dateOfBirth"],
          message: "Please verify date of birth (maximum supported age is 85).",
        });
      }
    }

    if (data.incomeSourceStatus === "known" && data.incomeSource.length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["incomeSource"],
        message: "Describe your primary income source, or choose Unknown / Not Applicable.",
      });
    }
  });

export type PersonalProfileFormValues = z.infer<typeof personalProfileFormSchema>;

export const familyDependentsFormSchema = z
  .object({
    maritalStatus: z.enum(["single", "married", "widowed", "separated", "prefer_not_to_say"]),
    dependentCountMode: z.enum(["known", "zero", "unknown"]),
    dependentCountInput: z.string().trim(),
    dependentRelationships: z.string().trim().max(180),
    dependentAgeSummaryStatus: z.enum(["known", "unknown", "not_applicable"]),
    dependentAgeSummary: z.string().trim().max(120),
    financiallySupportsDependents: z.enum(["yes", "no", "unknown", "not_applicable"]),
    financialSupportLevel: z.enum(["primary", "partial", "none", "not_applicable"]),
  })
  .superRefine((data, ctx) => {
    if (data.dependentCountMode === "known") {
      const parsedCount = Number(data.dependentCountInput);
      if (
        !data.dependentCountInput ||
        !Number.isInteger(parsedCount) ||
        parsedCount < 1 ||
        parsedCount > 15
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["dependentCountInput"],
          message:
            "Enter a whole number between 1 and 15, or choose Explicit Zero (0) / Unknown.",
        });
      }

      if (data.dependentRelationships.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["dependentRelationships"],
          message:
            "List dependent relationships (e.g., Spouse and parents) without personal IDs or full names.",
        });
      }

      if (
        data.dependentAgeSummaryStatus === "known" &&
        data.dependentAgeSummary.length < 2
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["dependentAgeSummary"],
          message:
            "Enter approximate ages or age ranges (e.g., Spouse ~32, Child 5), or mark Unknown.",
        });
      }

      if (data.financiallySupportsDependents === "yes" && data.financialSupportLevel === "none") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["financialSupportLevel"],
          message: "Select whether financial support is Primary or Partial.",
        });
      }
    }
  });

export type FamilyDependentsFormValues = z.infer<typeof familyDependentsFormSchema>;

export function statusFromTriState(mode: "known" | "zero" | "unknown"): OnboardingFieldStatus {
  return mode;
}
