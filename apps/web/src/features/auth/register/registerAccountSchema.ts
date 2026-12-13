import { registerSchema } from "@navisure/shared-schemas";
import { z } from "zod";

export const registerFullNameSchema = registerSchema.shape.fullName;
export const registerEmailSchema = registerSchema.shape.email;
export const registerPasswordSchema = registerSchema.shape.password;

export function normalizeMobileNumber(raw: string): string {
  return raw.replace(/[\s()-]+/g, "").trim();
}

export const registerMobileSchema = z
  .string()
  .trim()
  .min(1, "Enter your mobile number")
  .refine(
    (value) => {
      const normalized = normalizeMobileNumber(value);
      return /^\+?[1-9]\d{7,14}$/.test(normalized);
    },
    {
      message: "Enter a valid mobile number with country code (e.g. +91 98765 43210)",
    },
  );

export const registerAccountStepSchema = z
  .object({
    fullName: registerFullNameSchema,
    contactChannel: z.enum(["email", "mobile"]),
    email: z.string(),
    mobile: z.string(),
    password: registerPasswordSchema,
  })
  .superRefine((values, ctx) => {
    if (values.contactChannel === "email") {
      const parsed = registerEmailSchema.safeParse(values.email.trim());
      if (!parsed.success) {
        ctx.addIssue({
          code: "custom",
          path: ["email"],
          message: parsed.error.issues[0]?.message ?? "Enter a valid email address",
        });
      }
    } else {
      const parsed = registerMobileSchema.safeParse(values.mobile);
      if (!parsed.success) {
        ctx.addIssue({
          code: "custom",
          path: ["mobile"],
          message: parsed.error.issues[0]?.message ?? "Enter a valid mobile number",
        });
      }
    }
  });

export type RegisterAccountStepValues = z.infer<typeof registerAccountStepSchema>;

export interface PasswordRequirementStatus {
  minLength: boolean;
  hasLetterAndNumber: boolean;
}

export function evaluatePasswordRequirements(password: string): PasswordRequirementStatus {
  return {
    minLength: password.length >= 8,
    hasLetterAndNumber: /[A-Za-z]/.test(password) && /\d/.test(password),
  };
}
