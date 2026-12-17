import { z } from "zod";
import type {
  ConsentPurpose,
  ConsentRecord,
  NotificationPreferences,
  VoiceProviderStatus,
} from "@navisure/shared-types";

export const EMPLOYMENT_STATUS_VALUES = [
  "salaried",
  "self_employed",
  "business",
  "homemaker",
  "retired",
  "other",
] as const;

export const customerAccountProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name must be 120 characters or fewer."),
  cityAndLocation: z
    .string()
    .trim()
    .min(2, "Enter your city or region.")
    .max(120, "City must be 120 characters or fewer."),
  occupation: z
    .string()
    .trim()
    .min(2, "Occupation is required.")
    .max(120, "Occupation must be 120 characters or fewer."),
  employmentStatus: z.enum(EMPLOYMENT_STATUS_VALUES),
  retirementAge: z
    .number({ error: "Enter a valid retirement age." })
    .int()
    .min(40, "Retirement age must be between 40 and 85.")
    .max(85, "Retirement age must be between 40 and 85."),
  preferredPolicyDurationYears: z
    .number({ error: "Enter a valid duration in years." })
    .int()
    .min(5, "Preferred policy duration must be between 5 and 50 years.")
    .max(50, "Preferred policy duration must be between 5 and 50 years."),
});

export type CustomerAccountProfileInput = z.infer<typeof customerAccountProfileSchema>;

export type ConsentTier =
  | "necessary_processing"
  | "optional_feature"
  | "capability_gated";

export interface ConsentMetadataDescriptor {
  purpose: ConsentPurpose;
  title: string;
  tier: ConsentTier;
  enablesSummary: string;
  decliningConsequence: string;
}

export const CONSENT_PLATFORM_BASELINES: Array<{
  id: "terms_privacy_ack" | "session_draft_notice";
  title: string;
  tierLabel: "Required Acknowledgment" | "Necessary Service Processing";
  summary: string;
}> = [
  {
    id: "terms_privacy_ack",
    title: "Platform Terms, Synthetic Notice & Privacy Boundary",
    tierLabel: "Required Acknowledgment",
    summary:
      "Confirms you understand synthetic demonstration boundaries, non-guaranteed FutureShield sensitivity models, and that life insurance does not replace health or job-loss cover.",
  },
  {
    id: "session_draft_notice",
    title: "Necessary Service Processing (Core Session & Authorization Scope)",
    tierLabel: "Necessary Service Processing",
    summary:
      "Minimum processing needed to display your own customer session, preserve reviewed onboarding inputs, and enforce user-scoped access control once backend RLS connects.",
  },
];

export const CONSENT_CATALOG_ITEMS: ConsentMetadataDescriptor[] = [
  {
    purpose: "financial_analysis",
    title: "Deterministic Financial Needs Analysis",
    tier: "optional_feature",
    enablesSummary:
      "Allows running deterministic Human Life Value (HLV), Needs Approach, and protection-gap breakdowns on your confirmed inputs.",
    decliningConsequence:
      "You can still edit your profile and browse general educational material, but personalized needs calculations will remain paused.",
  },
  {
    purpose: "ai_advisory",
    title: "Unified Conversational AI & Browser Voice Explanations",
    tier: "optional_feature",
    enablesSummary:
      "Allows NaviSuRe's unified advisor and in-browser Multilingual Voice AI (Sarvam AI + Gemini Fallback across 9 Indian languages — Ready) to summarize deterministic needs, explain recommendation trade-offs, answer per-recommendation customer Q&A, and cite policy evidence.",
    decliningConsequence:
      "Automated AI explanations, browser speech/voice assistant interactions, and conversational Q&A stay turned off; deterministic breakdowns and manual review remain available.",
  },
  {
    purpose: "insurance_suitability_matching",
    title: "Personalized Insurance Eligibility & Suitability Matching",
    tier: "optional_feature",
    enablesSummary:
      "Allows NaviSuRe to evaluate your profile and deterministic needs outputs against documented insurer eligibility and suitability criteria to personalize plan discovery and recommendations.",
    decliningConsequence:
      "Personalized eligibility filtering and product ranking stay paused; you can still browse the anonymous public catalog without customer profile matching.",
  },
  {
    purpose: "policy_document_intelligence",
    title: "PolicyLens Document Ingestion & Analysis",
    tier: "optional_feature",
    enablesSummary:
      "Allows PolicyLens to ingest your uploaded PDF/DOCX policy documents, extract clauses with provenance, run claim verification checks, and generate evidence-grounded explanations.",
    decliningConsequence:
      "Document uploads, clause extraction, and uploaded-policy claim checks stay paused; existing uploaded analyses in session remain cleared until re-consented.",
  },
  {
    purpose: "voice_calling",
    title: "PSTN Telephone Calling & Outbound Voice Calls",
    tier: "capability_gated",
    enablesSummary:
      "Permits future PSTN telephone calling and human advisor phone bridge calls once telephony provider capability and applicable Indian telecom compliance checks are satisfied. (Separate from Browser Multilingual Voice AI, which runs under ai_advisory.)",
    decliningConsequence:
      "PSTN telephone calling remains inactive and locked pending telephony compliance verification. In-browser Multilingual Voice AI in NaviSuRe assistants remains available whenever ai_advisory is granted.",
  },
  {
    purpose: "email_notifications",
    title: "Email Summaries & Reminders",
    tier: "optional_feature",
    enablesSummary:
      "Allows sending appointment confirmations, snapshot reminders, and review summaries to your verified email.",
    decliningConsequence:
      "No promotional or reminder emails are sent; in-workspace notices remain visible when you visit.",
  },
  {
    purpose: "sms_notifications",
    title: "SMS Fallback Alerts",
    tier: "optional_feature",
    enablesSummary:
      "Provides SMS fallback reminders only for important appointment or security updates when email delivery is unavailable.",
    decliningConsequence:
      "SMS fallback stays disabled; no SMS reminders will be queued.",
  },
  {
    purpose: "whatsapp_notifications",
    title: "WhatsApp Updates",
    tier: "capability_gated",
    enablesSummary:
      "Allows opt-in WhatsApp appointment reminders once approved messaging templates and provider support are active.",
    decliningConsequence:
      "WhatsApp messaging stays inactive. This control remains disabled until provider capability is verified.",
  },
];

export const consentSubmissionSchema = z.object({
  platformAcknowledged: z.literal(true, {
    error: "Please confirm the required platform terms & privacy acknowledgment before saving.",
  }),
});

export const DELETION_REASON_OPTIONS = [
  "No longer exploring life insurance options",
  "Switching to another advisory platform",
  "Privacy preference / minimizing stored profile details",
  "Preview test cleanup",
] as const;

export const accountDeletionRequestSchema = z.object({
  confirmationPhrase: z
    .string()
    .trim()
    .refine((val) => val === "DELETE MY ACCOUNT", {
      error: 'Type "DELETE MY ACCOUNT" exactly to confirm this deletion request.',
    }),
  reason: z.string().trim().min(3, "Select or describe a brief reason for your request."),
  acknowledgedConsequences: z.literal(true, {
    error: "Acknowledge the account deletion consequences before submitting.",
  }),
});

export type AccountDeletionRequestInput = z.infer<typeof accountDeletionRequestSchema>;

/**
 * Checks whether a specific consent purpose may currently be enabled given
 * real provider capability flags (never faking unavailable Voice or WhatsApp channels).
 */
export function isConsentPurposeEnabledByCapability(
  purpose: ConsentPurpose,
  capabilities: {
    voiceStatus: VoiceProviderStatus;
    notificationPreferences: NotificationPreferences;
  },
): { allowed: boolean; reason?: string } {
  if (purpose === "voice_calling") {
    const ready =
      capabilities.voiceStatus.providerConfigured && capabilities.voiceStatus.complianceVerified;
    return ready
      ? { allowed: true }
      : { allowed: false, reason: capabilities.voiceStatus.statusMessage };
  }

  if (purpose === "whatsapp_notifications") {
    const ready = capabilities.notificationPreferences.whatsappProviderSupported;
    return ready
      ? { allowed: true }
      : {
          allowed: false,
          reason:
            "WhatsApp provider templates and verification are not enabled in this environment yet.",
        };
  }

  return { allowed: true };
}

/**
 * Reconciles a consent array against canonical defaults so newly introduced purposes
 * (such as INS-F4-A suitability matching & policy intelligence) always default to granted: false
 * rather than missing or silently inheriting an existing AI grant.
 */
export function reconcileConsentRecords(
  consents: ConsentRecord[],
  defaults: ConsentRecord[],
): ConsentRecord[] {
  const byPurpose = new Map<ConsentPurpose, ConsentRecord>();
  for (const record of consents) {
    byPurpose.set(record.purpose, record);
  }
  return defaults.map((template) => {
    const existing = byPurpose.get(template.purpose);
    if (!existing) {
      return { ...template, granted: false };
    }
    return { ...existing };
  });
}

/**
 * Enforces capability locks across consent records so disabled providers are never saved as granted.
 */
export function sanitizeConsentsForCapabilities(
  consents: ConsentRecord[],
  capabilities: {
    voiceStatus: VoiceProviderStatus;
    notificationPreferences: NotificationPreferences;
  },
): ConsentRecord[] {
  return consents.map((record) => {
    const cap = isConsentPurposeEnabledByCapability(record.purpose, capabilities);
    if (!cap.allowed && record.granted) {
      return { ...record, granted: false };
    }
    return record;
  });
}
