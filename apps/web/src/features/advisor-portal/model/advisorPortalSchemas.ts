import { z } from "zod";
import { SUPPORTED_LOCALES } from "@navisure/shared-config";
import type { AvailabilitySlot } from "@navisure/shared-types";

export const ADVISOR_SPECIALIZATION_OPTIONS = [
  "Term Protection",
  "Family Needs",
  "Loan Cover",
  "Policy Review",
  "NRI & Multi-Goal Planning",
  "Whole Life & Legacy",
] as const;

export const ADVISOR_OUTCOME_OPTIONS = [
  "guidance_completed",
  "follow_up_needed",
  "refer_to_needs_recheck",
  "policy_review_pending",
] as const;

export const advisorOnboardingSchema = z.object({
  fullName: z.string().trim().min(3, "Enter full professional name (at least 3 characters)").max(120),
  contactEmail: z.string().trim().email("Enter a valid professional email address"),
  cityRegion: z.string().trim().min(2, "Enter primary city or service region").max(80),
  yearsExperience: z
    .number({ error: "Enter years of experience as a number" })
    .int("Whole years only")
    .min(0, "Minimum 0 years")
    .max(60, "Maximum 60 years"),
  credentialReference: z
    .string()
    .trim()
    .min(4, "Enter a demonstration registration/reference code")
    .max(64),
  credentialDisclaimerAcknowledged: z.literal(true, {
    error: "Acknowledge that real credential verification requires Admin approval",
  }),
  specializations: z
    .array(z.string().min(2))
    .min(1, "Select at least one insurance specialization")
    .max(6),
  languages: z
    .array(z.enum(SUPPORTED_LOCALES))
    .min(1, "Select at least one spoken consultation language"),
  professionalBio: z
    .string()
    .trim()
    .min(20, "Provide a concise professional bio (at least 20 characters)")
    .max(600),
  guidanceApproach: z
    .string()
    .trim()
    .min(15, "Describe your customer-first advisory approach (at least 15 characters)")
    .max(400),
});

export type AdvisorOnboardingInput = z.infer<typeof advisorOnboardingSchema>;

export const advisorProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(3).max(120),
  contactEmail: z.string().trim().email(),
  cityRegion: z.string().trim().min(2).max(80),
  yearsExperience: z.number().int().min(0).max(60),
  specializations: z.array(z.string().min(2)).min(1).max(6),
  languages: z.array(z.enum(SUPPORTED_LOCALES)).min(1),
  syntheticBio: z.string().trim().min(20).max(600),
  guidanceApproach: z.string().trim().min(15).max(400),
  availabilitySummaryNote: z.string().trim().min(5).max(200),
});

export type AdvisorProfileUpdateInput = z.infer<typeof advisorProfileUpdateSchema>;

export const availabilitySlotInputSchema = z
  .object({
    dateIst: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid YYYY-MM-DD date"),
    startTimeIst: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM 24-hour IST format"),
    durationMinutes: z.union([z.literal(30), z.literal(45), z.literal(60)]),
  })
  .superRefine((val, ctx) => {
    const startIso = `${val.dateIst}T${val.startTimeIst}:00+05:30`;
    const startMs = Date.parse(startIso);
    if (!Number.isFinite(startMs)) {
      ctx.addIssue({
        code: "custom",
        path: ["startTimeIst"],
        message: "Invalid IST date/time combination",
      });
      return;
    }
    const [hh, mm] = val.startTimeIst.split(":").map((n) => Number.parseInt(n, 10));
    const endMinutesTotal = (hh ?? 0) * 60 + (mm ?? 0) + val.durationMinutes;
    if (endMinutesTotal > 22 * 60 || (hh ?? 0) < 7) {
      ctx.addIssue({
        code: "custom",
        path: ["startTimeIst"],
        message: "Schedule consultation hours between 07:00 and 22:00 IST",
      });
    }
  });

export type AvailabilitySlotInput = z.infer<typeof availabilitySlotInputSchema>;

export function buildIstSlotTimestamps(input: AvailabilitySlotInput): {
  startsAt: string;
  endsAt: string;
} {
  const [hh, mm] = input.startTimeIst.split(":").map((n) => Number.parseInt(n, 10));
  const startTotal = (hh ?? 9) * 60 + (mm ?? 0);
  const endTotal = startTotal + input.durationMinutes;
  const endH = String(Math.floor(endTotal / 60)).padStart(2, "0");
  const endM = String(endTotal % 60).padStart(2, "0");
  return {
    startsAt: `${input.dateIst}T${input.startTimeIst}:00+05:30`,
    endsAt: `${input.dateIst}T${endH}:${endM}:00+05:30`,
  };
}

/**
 * Deterministic interval overlap detector (`[startsAt, endsAt)`).
 * Rejects intersecting availability slots before API/store commit.
 */
export function hasSlotOverlap(
  existingSlots: ReadonlyArray<Pick<AvailabilitySlot, "slotId" | "startsAt" | "endsAt">>,
  candidate: { startsAt: string; endsAt: string; ignoreSlotId?: string },
): AvailabilitySlot | null {
  const candStart = Date.parse(candidate.startsAt);
  const candEnd = Date.parse(candidate.endsAt);
  if (!Number.isFinite(candStart) || !Number.isFinite(candEnd) || candEnd <= candStart) {
    return null;
  }

  for (const slot of existingSlots) {
    if (candidate.ignoreSlotId && slot.slotId === candidate.ignoreSlotId) continue;
    const exStart = Date.parse(slot.startsAt);
    const exEnd = Date.parse(slot.endsAt);
    if (candStart < exEnd && candEnd > exStart) {
      return slot as AvailabilitySlot;
    }
  }

  return null;
}

export const advisorFollowUpNoteSchema = z.object({
  appointmentId: z.string().min(1),
  dueDateIst: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid due date"),
  priority: z.enum(["high", "medium", "low"]),
  consultationOutcome: z.enum(ADVISOR_OUTCOME_OPTIONS),
  summaryText: z
    .string()
    .trim()
    .min(15, "Provide a clear consultation summary (at least 15 characters)")
    .max(1200, "Summary must stay within 1200 characters"),
  recommendedCustomerAction: z
    .string()
    .trim()
    .min(5, "Specify a clear next step for the customer")
    .max(240),
  privateInternalNote: z.string().trim().max(600),
  customerVisibleDraft: z.string().trim().max(600),
  shareFollowUpWithCustomer: z.boolean(),
});

export type AdvisorFollowUpNoteInput = z.infer<typeof advisorFollowUpNoteSchema>;

export const advisorDeclineActionSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, "Provide a clear reason for declining or unavailability (at least 10 characters)")
    .max(400),
});

export const advisorCommunicationDraftSchema = z.object({
  appointmentId: z.string().min(1),
  channel: z.enum(["in_app_note", "email", "sms", "whatsapp"]),
  subject: z.string().trim().min(4, "Subject required (min 4 characters)").max(140),
  bodyPreview: z.string().trim().min(10, "Message draft required (min 10 characters)").max(1000),
});
