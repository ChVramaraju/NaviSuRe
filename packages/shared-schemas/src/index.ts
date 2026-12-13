import { z } from "zod";
import { SUPPORTED_LOCALES } from "@navisure/shared-config";

export const localeSchema = z.enum(SUPPORTED_LOCALES);

export const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export const registerSchema = loginSchema.extend({
  fullName: z.string().min(2, "Enter your full name").max(120),
  acceptedPrivacyNotice: z.literal(true, {
    error: "You must acknowledge the privacy notice to register",
  }),
});

export const otpVerifySchema = z.object({
  channel: z.enum(["email_otp", "mobile_otp", "whatsapp_otp"]),
  destination: z.string().min(3),
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit verification code"),
});

export const discoveryProfileInputSchema = z.object({
  ageYears: z.number().int().min(18, "Minimum age is 18").max(85, "Maximum age is 85"),
  occupation: z.string().min(2, "Occupation is required").max(120),
  employmentStatus: z.enum(["salaried", "self_employed", "business", "homemaker", "retired", "other"]),
  annualIncomeInr: z.number().min(0, "Income cannot be negative"),
  monthlyHouseholdExpensesInr: z.number().min(0),
  monthlyPersonalExpensesInr: z.number().min(0),
  retirementAge: z.number().int().min(40).max(85),
  preferredPolicyDurationYears: z.number().int().min(5).max(50),
  annualPremiumBudgetInr: z.number().min(0),
  tobaccoUse: z.boolean(),
});

export const futureShieldInputSchema = z.object({
  incomeShockPercent: z.number().min(0).max(90),
  expenseIncreasePercent: z.number().min(0).max(150),
  tenureYears: z.number().int().min(5).max(50),
  proposedCoverInr: z.number().min(100_000).max(500_000_000),
});

export const ALLOWED_POLICY_MIME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

export const MAX_POLICY_FILE_BYTES = 15 * 1024 * 1024;

export const policyUploadMetadataSchema = z.object({
  fileName: z.string().min(1).max(255),
  mimeType: z.enum(ALLOWED_POLICY_MIME_TYPES, {
    error: "Only PDF and DOCX policy documents are supported",
  }),
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(MAX_POLICY_FILE_BYTES, "Document size must be 15 MB or less"),
});

export const bookingRequestSchema = z.object({
  advisorId: z.string().min(1),
  slotId: z.string().min(1),
  notes: z.string().max(500).optional(),
});

export const notificationPreferencesSchema = z.object({
  emailEnabled: z.boolean(),
  inAppEnabled: z.boolean(),
  smsFallbackEnabled: z.boolean(),
  whatsappEnabled: z.boolean(),
  quietHoursStart: z.string().regex(/^\d{2}:\d{2}$/),
  quietHoursEnd: z.string().regex(/^\d{2}:\d{2}$/),
  maxPerWeek: z.number().int().min(0).max(21),
  optedOutAll: z.boolean(),
});
