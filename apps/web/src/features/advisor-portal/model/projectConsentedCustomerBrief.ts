import type {
  CustomerAppointmentItem,
  AdvisorSharingPreference,
} from "@/features/advisor-connection/model/advisorConnectionTypes";
import type { AdvisorConsentedCustomerBrief, AdvisorAppointmentViewItem } from "./advisorPortalTypes";

export interface ConsentedBriefProjectionSource {
  appointmentId: string;
  customerId: string;
  customerDisplayName: string;
  advisorId: string;
  startsAt: string;
  endsAt: string;
  topic: string;
  preferredLanguage: string;
  meetingMode: CustomerAppointmentItem["meetingMode"];
  customerNotes: string;
  sharedContextSummary: string;
  sharingPreferences: AdvisorSharingPreference;
  sourceOrigin: AdvisorConsentedCustomerBrief["sourceOrigin"];
}

/**
 * Projects a strictly consent-filtered customer brief for the assigned advisor.
 * - Never includes raw onboarding Categories A-D, bank/PF records, PolicyLens PDFs,
 *   or private Unified AI conversations.
 * - Honors each boolean flag in `sharingPreferences` independently so customer
 *   revocation immediately removes previously visible summary fields.
 */
export function projectConsentedCustomerBrief(
  source: ConsentedBriefProjectionSource,
  requestingAdvisorId: string,
): AdvisorConsentedCustomerBrief | null {
  if (source.advisorId !== requestingAdvisorId) {
    // Hard advisor-to-customer ownership isolation: never project another advisor's client.
    return null;
  }

  const prefs = source.sharingPreferences;

  const sharedFinancialGapSummary = prefs.shareFinancialGapSummary
    ? extractFinancialSegment(source.sharedContextSummary)
    : null;

  const sharedHorizonAndDependents = prefs.sharePreferredHorizonAndDependents
    ? extractHorizonSegment(source.sharedContextSummary)
    : null;

  const sharedShortlistedPlanNames = prefs.shareShortlistedPlans
    ? extractShortlistSegment(source.sharedContextSummary)
    : [];

  return {
    appointmentId: source.appointmentId,
    customerId: source.customerId,
    customerDisplayName: source.customerDisplayName,
    advisorId: source.advisorId,
    scheduledStartsAt: source.startsAt,
    scheduledEndsAt: source.endsAt,
    topic: source.topic,
    preferredLanguage: source.preferredLanguage,
    meetingMode: source.meetingMode,
    customerNotes:
      source.customerNotes.trim().length > 0
        ? source.customerNotes
        : "No additional scheduling note provided by customer.",
    sharingPreferences: { ...prefs },
    sharedFinancialGapSummary,
    financialGapAccessStatus: prefs.shareFinancialGapSummary ? "shared" : "redacted_by_customer",
    sharedHorizonAndDependents,
    horizonAccessStatus: prefs.sharePreferredHorizonAndDependents
      ? "shared"
      : "redacted_by_customer",
    sharedShortlistedPlanNames,
    shortlistAccessStatus: prefs.shareShortlistedPlans ? "shared" : "redacted_by_customer",
    policyLensAccessStatus: "isolated_pending_stage_4_6_rbac",
    rawAiHistoryAccessStatus: "private_to_customer",
    projectedAt: "2026-12-13T10:00:00+05:30",
    sourceOrigin: source.sourceOrigin,
  };
}

function extractFinancialSegment(summary: string): string {
  const parts = summary
    .split("·")
    .map((s) => s.trim())
    .filter(Boolean);
  const gapPart = parts.find((p) => /gap|₹|hlv|needs/i.test(p));
  return gapPart ?? "Indicative protection gap summary shared (synthetic consultation context).";
}

function extractHorizonSegment(summary: string): string {
  const parts = summary
    .split("·")
    .map((s) => s.trim())
    .filter(Boolean);
  const horizonPart = parts.find((p) => /horizon|yr|year|dependent|family|goal/i.test(p));
  return horizonPart ?? "Preferred term horizon & household dependency priority shared.";
}

function extractShortlistSegment(summary: string): string[] {
  const parts = summary
    .split("·")
    .map((s) => s.trim())
    .filter(Boolean);
  const planPart = parts.find((p) => /shortlist|plan|shield|term|horizon|secure|cover/i.test(p));
  if (!planPart) return [];
  return planPart
    .replace(/^Shortlisted:\s*/i, "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Curated synthetic customer enquiries & consultations assigned strictly to
 * `syn-adv-01` demonstrating mixed independent consent flags in Local Preview.
 */
export const SYNTHETIC_ADVISOR_APPOINTMENTS: AdvisorAppointmentViewItem[] = [
  {
    appointmentId: "syn-adv-appt-101",
    customerId: "syn-profile-001",
    customerDisplayName: "Aarav S. (Synthetic Customer Fixture)",
    advisorId: "syn-adv-01",
    advisorName: "Synthetic Advisor 1 (Demo)",
    slotId: "syn-slot-02",
    startsAt: "2026-12-13T17:00:00+05:30",
    endsAt: "2026-12-13T17:30:00+05:30",
    status: "confirmed",
    dataOrigin: "synthetic_demo",
    topic: "Pure Term Protection & Gap Review",
    preferredLanguage: "hi",
    meetingMode: "video_preview",
    customerNotes:
      "Would like a walkthrough comparing a 25-year vs 30-year pure term tenure without savings riders.",
    sharedContextSummary:
      "Indicative Gap ₹1.83 Cr (Synthetic Baseline) · 25-year horizon (dependents) · Shortlisted: Suraksha Horizon Pure Term, Raksha Shield Core Term",
    sharingPreferences: {
      shareFinancialGapSummary: true,
      sharePreferredHorizonAndDependents: true,
      shareShortlistedPlans: true,
    },
    connectionStatus: "connection_confirmed",
    relationshipStage: "active_relationship",
    reminderEnabled: true,
    lastEventSummary: "Confirmed for IST consultation slot (Local Preview)",
    fromCustomerSession: false,
  },
  {
    appointmentId: "syn-adv-appt-102",
    customerId: "syn-profile-014",
    customerDisplayName: "Meera N. (Synthetic Customer Fixture)",
    advisorId: "syn-adv-01",
    advisorName: "Synthetic Advisor 1 (Demo)",
    slotId: "syn-slot-01",
    startsAt: "2026-12-14T10:30:00+05:30",
    endsAt: "2026-12-14T11:00:00+05:30",
    status: "requested",
    dataOrigin: "synthetic_demo",
    topic: "Existing Employer Group Cover & PolicyLens Clarification",
    preferredLanguage: "en",
    meetingMode: "phone_preview",
    customerNotes:
      "Holding employer cover right now; prefers discussing portability options first without sharing income numbers yet.",
    sharedContextSummary:
      "20-year family horizon & spouse dependent context · Minimal financial numbers withheld by customer",
    sharingPreferences: {
      shareFinancialGapSummary: false,
      sharePreferredHorizonAndDependents: true,
      shareShortlistedPlans: false,
    },
    connectionStatus: "awaiting_advisor_response",
    relationshipStage: "new_enquiry",
    reminderEnabled: true,
    lastEventSummary: "New customer consultation request awaiting advisor decision",
    fromCustomerSession: false,
  },
  {
    appointmentId: "syn-adv-appt-103",
    customerId: "syn-profile-042",
    customerDisplayName: "Karthik R. (Synthetic Customer Fixture)",
    advisorId: "syn-adv-01",
    advisorName: "Synthetic Advisor 1 (Demo)",
    slotId: "syn-slot-03",
    startsAt: "2026-12-15T15:00:00+05:30",
    endsAt: "2026-12-15T15:30:00+05:30",
    status: "requested",
    dataOrigin: "synthetic_demo",
    topic: "Family Goals, Loans & Affordability Check",
    preferredLanguage: "te",
    meetingMode: "video_preview",
    customerNotes: "Needs evening IST availability if Tuesday afternoon cannot work.",
    sharedContextSummary:
      "Estimated Protection Gap ₹1.25 Cr (Synthetic Demo) · Shortlisted: Parivar Term Max",
    sharingPreferences: {
      shareFinancialGapSummary: true,
      sharePreferredHorizonAndDependents: false,
      shareShortlistedPlans: true,
    },
    connectionStatus: "alternative_suggested",
    relationshipStage: "awaiting_advisor_review",
    suggestedAlternativeSlotId: "syn-adv-01-alt-1800",
    suggestedAlternativeLabel: "16 Dec 2026 · 06:00 PM – 06:30 PM IST",
    reminderEnabled: true,
    lastEventSummary: "Advisor proposed evening alternative slot; awaiting customer selection",
    fromCustomerSession: false,
  },
  {
    appointmentId: "syn-adv-appt-104",
    customerId: "syn-profile-088",
    customerDisplayName: "Priya D. (Synthetic Customer Fixture)",
    advisorId: "syn-adv-01",
    advisorName: "Synthetic Advisor 1 (Demo)",
    slotId: "syn-slot-past-01",
    startsAt: "2026-12-11T16:00:00+05:30",
    endsAt: "2026-12-11T16:30:00+05:30",
    status: "completed",
    dataOrigin: "synthetic_demo",
    topic: "Plan Comparison Walkthrough",
    preferredLanguage: "en",
    meetingMode: "in_person_preview",
    customerNotes: "Completed pure term vs TROP premium trade-off walkthrough.",
    sharedContextSummary: "Minimal Contact Scope Only",
    sharingPreferences: {
      shareFinancialGapSummary: false,
      sharePreferredHorizonAndDependents: false,
      shareShortlistedPlans: false,
    },
    connectionStatus: "completed",
    relationshipStage: "completed_relationship",
    followUpNote: "Walked through pure term vs TROP exclusions transparently; awaiting customer decision.",
    reminderEnabled: false,
    lastEventSummary: "Completed consultation; follow-up summary logged",
    fromCustomerSession: false,
  },
];
