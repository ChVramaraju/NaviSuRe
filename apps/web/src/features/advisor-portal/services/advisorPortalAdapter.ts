import { ApiConflictError, ApiForbiddenError } from "@navisure/api-client";
import type { AvailabilitySlot } from "@navisure/shared-types";
import type {
  AdvisorConnectionStatus,
  CustomerAppointmentItem,
} from "@/features/advisor-connection/model/advisorConnectionTypes";
import {
  buildEnrichedSyntheticAdvisors,
  generateInitialSyntheticSlots,
} from "@/features/advisor-connection/services/advisorConnectionAdapter";
import type {
  AdvisorAiMessage,
  AdvisorApplicationAssistanceItem,
  AdvisorAppointmentViewItem,
  AdvisorCommunicationEntry,
  AdvisorConsentedCustomerBrief,
  AdvisorFollowUpRecord,
  AdvisorNotificationItem,
  AdvisorOnboardingDraft,
  AdvisorPersonaPreviewMode,
  AdvisorPortalAccessDecision,
  AdvisorPortalProfile,
  AdvisorVerificationStage,
} from "../model/advisorPortalTypes";
import {
  projectConsentedCustomerBrief,
  SYNTHETIC_ADVISOR_APPOINTMENTS,
} from "../model/projectConsentedCustomerBrief";

export const VERIFIED_DEMO_ADVISOR_ID = "syn-adv-01";
export const PENDING_DEMO_ADVISOR_ID = "syn-adv-14";

export function isPersonaPreviewSwitcherEnabled(serviceMode: "mock" | "live"): boolean {
  return serviceMode !== "live";
}

export function resolveAdvisorPortalAccess(options: {
  serviceMode: "mock" | "live";
  personaMode: AdvisorPersonaPreviewMode;
  liveSessionRole?: "customer" | "advisor" | "admin" | null;
  liveAdvisorId?: string | null;
}): AdvisorPortalAccessDecision {
  if (options.serviceMode === "live") {
    if (!options.liveSessionRole) {
      return {
        allowed: false,
        status: 401,
        reason:
          "Live authentication session not established. Sign in with a verified advisor or admin credential via Stage 2 FastAPI/Supabase auth.",
      };
    }
    if (options.liveSessionRole !== "advisor" && options.liveSessionRole !== "admin") {
      return {
        allowed: false,
        status: 403,
        reason:
          "Forbidden (403): Customer accounts cannot access Advisor Portal routes or protected client consultation records.",
      };
    }
    return {
      allowed: true,
      mode: "live",
      advisorId: options.liveAdvisorId ?? "",
      role: options.liveSessionRole,
    };
  }

  if (options.personaMode === "unauthorized_customer") {
    return {
      allowed: false,
      status: 403,
      reason:
        "HTTP 403 Forbidden — Customer role detected in Local Preview security boundary test. Advisor Portal requires advisor or admin role.",
    };
  }

  if (options.personaMode === "pending_advisor") {
    return {
      allowed: true,
      mode: "mock",
      advisorId: PENDING_DEMO_ADVISOR_ID,
      role: "advisor",
    };
  }

  return {
    allowed: true,
    mode: "mock",
    advisorId: VERIFIED_DEMO_ADVISOR_ID,
    role: "advisor",
  };
}

export function formatIstSlotWindow(startsAt: string, endsAt: string): string {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startsAt} – ${endsAt}`;
  }

  const datePart = new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(start);

  const startTime = new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(start);

  const endTime = new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(end);

  return `${datePart} · ${startTime} – ${endTime} IST`;
}

export function buildInitialAdvisorProfiles(): Record<string, AdvisorPortalProfile> {
  const initialSlots = generateInitialSyntheticSlots();
  const enriched = buildEnrichedSyntheticAdvisors(initialSlots);
  const result: Record<string, AdvisorPortalProfile> = {};

  for (const adv of enriched) {
    const verificationStage: AdvisorVerificationStage =
      adv.verificationStatus === "verified" ? "verified" : "pending_admin_review";
    result[adv.advisorId] = {
      ...adv,
      contactEmail: `${adv.advisorId}@synthetic-demo.navisure.local`,
      cityRegion: adv.cityRegion,
      guidanceApproach: adv.guidanceApproach,
      syntheticBio: adv.syntheticBio,
      credentialReference:
        adv.verificationStatus === "verified"
          ? `DEMO-REF-${adv.advisorId.toUpperCase()}`
          : `DEMO-PEND-${adv.advisorId.toUpperCase()}`,
      verificationStage,
      availabilitySummaryNote:
        adv.verificationStatus === "verified"
          ? "Mon–Sat · 09:30 AM – 06:30 PM IST (Local Preview schedule)"
          : "Availability hidden from public directory until Admin OPS-002 approval.",
    };
  }

  return result;
}

export function buildInitialOnboardingDrafts(): Record<string, AdvisorOnboardingDraft> {
  return {
    [VERIFIED_DEMO_ADVISOR_ID]: {
      fullName: "Synthetic Advisor 1 (Demo)",
      contactEmail: "syn-adv-01@synthetic-demo.navisure.local",
      cityRegion: "Bengaluru",
      yearsExperience: 6,
      credentialReference: "DEMO-REF-SYN-ADV-01",
      credentialDisclaimerAcknowledged: true,
      specializations: ["Term Protection", "Family Needs"],
      languages: ["en", "hi"],
      professionalBio:
        "Synthetic Hackathon Advisor Fixture demonstrating transparent Needs Approach life-protection guidance and suitability review.",
      guidanceApproach:
        "Prioritizes transparent Needs Approach sizing before discussing rider or tenure structure.",
      verificationStage: "verified",
      submittedAt: "2026-12-09T11:30:00+05:30",
    },
    [PENDING_DEMO_ADVISOR_ID]: {
      fullName: "Synthetic Advisor 14 (Demo)",
      contactEmail: "syn-adv-14@synthetic-demo.navisure.local",
      cityRegion: "Mumbai",
      yearsExperience: 7,
      credentialReference: "DEMO-PEND-SYN-ADV-14",
      credentialDisclaimerAcknowledged: true,
      specializations: ["Family Needs", "Loan Cover"],
      languages: ["en", "mr"],
      professionalBio:
        "Pending verification synthetic advisor profile demonstrating locked public booking acceptance prior to Admin approval.",
      guidanceApproach:
        "Reviews existing loans, employer group portability gaps, and PolicyLens disclosures methodically.",
      verificationStage: "pending_admin_review",
      submittedAt: "2026-12-12T15:10:00+05:30",
    },
  };
}

export const SYNTHETIC_ADVISOR_FOLLOW_UPS: AdvisorFollowUpRecord[] = [
  {
    followUpId: "syn-fu-201",
    appointmentId: "syn-adv-appt-104",
    customerId: "syn-profile-088",
    customerDisplayName: "Priya D. (Synthetic Customer Fixture)",
    advisorId: VERIFIED_DEMO_ADVISOR_ID,
    dueAt: "2026-12-16T18:00:00+05:30",
    priority: "medium",
    status: "open",
    consultationOutcome: "guidance_completed",
    summaryText:
      "Walked through pure term vs TROP premium trade-off and waiting-period disclosures without altering official deterministic outputs.",
    recommendedCustomerAction: "Review side-by-side plan comparison and confirm preferred tenure",
    privateInternalNote: "Internal prep note: check spouse nomination clarity on next session.",
    customerVisibleDraft:
      "Thank you for reviewing pure term vs TROP options together. When ready, compare the 25-year and 30-year pure term plans in NaviSuRe.",
    shareFollowUpWithCustomer: true,
    deliveryStatus: "draft_not_sent_local_preview",
    createdAt: "2026-12-11T16:40:00+05:30",
    updatedAt: "2026-12-11T16:40:00+05:30",
  },
  {
    followUpId: "syn-fu-202",
    appointmentId: "syn-adv-appt-101",
    customerId: "syn-profile-001",
    customerDisplayName: "Aarav S. (Synthetic Customer Fixture)",
    advisorId: VERIFIED_DEMO_ADVISOR_ID,
    dueAt: "2026-12-14T19:00:00+05:30",
    priority: "high",
    status: "open",
    consultationOutcome: "refer_to_needs_recheck",
    summaryText:
      "Customer expects housing loan amortization update; recommend running Needs Analysis recheck before locking cover tier.",
    recommendedCustomerAction: "Recheck financial gap in Needs Analysis with updated loan EMI",
    privateInternalNote: "Wait for customer confirmation on home-loan principal before suggesting rider.",
    customerVisibleDraft: "",
    shareFollowUpWithCustomer: false,
    deliveryStatus: "private_note_only",
    createdAt: "2026-12-13T09:15:00+05:30",
    updatedAt: "2026-12-13T09:15:00+05:30",
  },
];

export const SYNTHETIC_ADVISOR_COMMUNICATIONS: AdvisorCommunicationEntry[] = [
  {
    communicationId: "syn-comm-301",
    appointmentId: "syn-adv-appt-101",
    customerId: "syn-profile-001",
    customerDisplayName: "Aarav S. (Synthetic Customer Fixture)",
    advisorId: VERIFIED_DEMO_ADVISOR_ID,
    channel: "in_app_note",
    direction: "advisor_to_customer",
    subject: "Consultation Agenda — 25 vs 30 Year Pure Term Comparison",
    bodyPreview:
      "Prepared non-sales walkthrough covering term horizon vs household obligations. Zero external message dispatched in Local Preview.",
    deliveryState: "logged_session_note",
    createdAt: "2026-12-13T09:30:00+05:30",
  },
  {
    communicationId: "syn-comm-302",
    appointmentId: "syn-adv-appt-102",
    customerId: "syn-profile-014",
    customerDisplayName: "Meera N. (Synthetic Customer Fixture)",
    advisorId: VERIFIED_DEMO_ADVISOR_ID,
    channel: "whatsapp",
    direction: "system_notice",
    subject: "WhatsApp Reminder Deferred (Stage 9 Provider Pending)",
    bodyPreview:
      "Meta WhatsApp Business API and n8n webhook credentials are not active in Local Preview. Switch to in-app review or manual call prep.",
    deliveryState: "provider_unavailable_pending_stage_9",
    createdAt: "2026-12-13T10:15:00+05:30",
  },
];

export const SYNTHETIC_APPLICATION_ASSISTANCE: AdvisorApplicationAssistanceItem[] = [
  {
    assistanceId: "syn-assist-401",
    customerDisplayName: "Aarav S. (Synthetic Customer Fixture)",
    advisorId: VERIFIED_DEMO_ADVISOR_ID,
    productName: "Suraksha Horizon Pure Term",
    insurerName: "Synthetic Assurance Ltd. (Demo)",
    stageLabel: "Product Trade-Off Walkthrough",
    nextStep: "Compare annual vs monthly premium mode and confirm Needs Analysis horizon",
    pendingInformation: "Updated housing loan EMI confirmation from customer",
    updatedAt: "2026-12-13T09:45:00+05:30",
    dataOrigin: "synthetic_demo",
  },
  {
    assistanceId: "syn-assist-402",
    customerDisplayName: "Meera N. (Synthetic Customer Fixture)",
    advisorId: VERIFIED_DEMO_ADVISOR_ID,
    productName: "Raksha Shield Core Term",
    insurerName: "Bharosa Life Assurance (Demo)",
    stageLabel: "Needs Recheck Suggested",
    nextStep: "Discuss employer cover portability gap prior to shortlist commitment",
    pendingInformation: "Customer opted not to share financial gap summary yet",
    updatedAt: "2026-12-13T10:20:00+05:30",
    dataOrigin: "synthetic_demo",
  },
  {
    assistanceId: "syn-assist-403",
    customerDisplayName: "Priya D. (Synthetic Customer Fixture)",
    advisorId: VERIFIED_DEMO_ADVISOR_ID,
    productName: "Parivar Term Max",
    insurerName: "Aarogya Shield Life (Demo)",
    stageLabel: "Insurer Form Checklist Pending",
    nextStep: "Verify medical disclosure checklist clarity once customer confirms selection",
    pendingInformation: "Real insurer underwriting portal out of Local Preview scope",
    updatedAt: "2026-12-11T17:10:00+05:30",
    dataOrigin: "synthetic_demo",
  },
];

export const SYNTHETIC_ADVISOR_NOTIFICATIONS: AdvisorNotificationItem[] = [
  {
    notificationId: "syn-adv-notif-01",
    advisorId: VERIFIED_DEMO_ADVISOR_ID,
    category: "enquiry",
    title: "New Consented Enquiry: Meera N.",
    detail:
      "Requested an IST phone consultation on employer group portability. Financial gap numbers remain redacted per customer preference.",
    deepLinkHref: "/advisor/enquiries",
    read: false,
    createdAt: "2026-12-13T10:05:00+05:30",
  },
  {
    notificationId: "syn-adv-notif-02",
    advisorId: VERIFIED_DEMO_ADVISOR_ID,
    category: "follow_up",
    title: "High-Priority Follow-Up Due: Aarav S.",
    detail:
      "Confirm whether customer completed Needs Analysis loan EMI recheck prior to pure term comparison call.",
    deepLinkHref: "/advisor/follow-ups",
    read: false,
    createdAt: "2026-12-13T09:20:00+05:30",
  },
  {
    notificationId: "syn-adv-notif-03",
    advisorId: PENDING_DEMO_ADVISOR_ID,
    category: "verification",
    title: "Pending Verification Status Notice",
    detail:
      "Public booking acceptance and open directory slots remain locked until Admin verification review completes (OPS-002).",
    deepLinkHref: "/advisor/onboarding",
    read: false,
    createdAt: "2026-12-12T15:15:00+05:30",
  },
];

function mapConnectionToRelationshipStage(
  status: AdvisorConnectionStatus,
  apptStatus: CustomerAppointmentItem["status"],
): AdvisorAppointmentViewItem["relationshipStage"] {
  if (apptStatus === "completed" || status === "completed") return "completed_relationship";
  if (apptStatus === "cancelled" || status === "advisor_declined" || status === "customer_cancelled")
    return "closed_declined";
  if (apptStatus === "confirmed" || status === "connection_confirmed") return "active_relationship";
  if (status === "alternative_suggested") return "awaiting_advisor_review";
  return "new_enquiry";
}

export function mapCustomerAppointmentsToAdvisorView(
  customerAppointments: CustomerAppointmentItem[],
  advisorId: string,
): AdvisorAppointmentViewItem[] {
  const projected: AdvisorAppointmentViewItem[] = [];

  for (const appt of customerAppointments) {
    if (appt.advisorId !== advisorId) continue;
    projected.push({
      ...appt,
      customerDisplayName: "Session Customer (Consented Snapshot)",
      relationshipStage: mapConnectionToRelationshipStage(appt.connectionStatus, appt.status),
      lastEventSummary: `Projected from customer booking session (${appt.connectionStatus.replace(/_/g, " ")})`,
      fromCustomerSession: true,
    });
  }

  return projected;
}

export function mergeAdvisorAppointments(
  existing: AdvisorAppointmentViewItem[],
  customerAppointments: CustomerAppointmentItem[],
  advisorId: string,
): AdvisorAppointmentViewItem[] {
  const projectedFromCustomer = mapCustomerAppointmentsToAdvisorView(customerAppointments, advisorId);
  const byId = new Map<string, AdvisorAppointmentViewItem>();

  for (const item of existing) {
    if (!item.fromCustomerSession) {
      byId.set(item.appointmentId, item);
    }
  }

  for (const custItem of projectedFromCustomer) {
    const prev = byId.get(custItem.appointmentId);
    byId.set(custItem.appointmentId, {
      ...custItem,
      // Always re-apply latest customer sharingPreferences so revocation takes effect immediately
      sharingPreferences: { ...custItem.sharingPreferences },
      sharedContextSummary: custItem.sharedContextSummary,
      status: prev?.status ?? custItem.status,
      connectionStatus: prev?.connectionStatus ?? custItem.connectionStatus,
      relationshipStage: prev?.relationshipStage ?? custItem.relationshipStage,
      suggestedAlternativeSlotId: prev?.suggestedAlternativeSlotId,
      suggestedAlternativeLabel: prev?.suggestedAlternativeLabel,
      declineOrCancelReason: prev?.declineOrCancelReason,
      clarificationPrompt: prev?.clarificationPrompt,
      followUpNote: prev?.followUpNote ?? custItem.followUpNote,
    });
  }

  return Array.from(byId.values()).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

export function buildInitialAdvisorAppointments(
  customerAppointments: CustomerAppointmentItem[] = [],
  advisorId: string = VERIFIED_DEMO_ADVISOR_ID,
): AdvisorAppointmentViewItem[] {
  return mergeAdvisorAppointments(SYNTHETIC_ADVISOR_APPOINTMENTS, customerAppointments, advisorId);
}

export function projectBriefForAdvisorAppointment(
  appt: AdvisorAppointmentViewItem,
  requestingAdvisorId: string,
): AdvisorConsentedCustomerBrief | null {
  return projectConsentedCustomerBrief(
    {
      appointmentId: appt.appointmentId,
      customerId: appt.customerId,
      customerDisplayName: appt.customerDisplayName,
      advisorId: appt.advisorId,
      startsAt: appt.startsAt,
      endsAt: appt.endsAt,
      topic: appt.topic,
      preferredLanguage: appt.preferredLanguage,
      meetingMode: appt.meetingMode,
      customerNotes: appt.customerNotes,
      sharedContextSummary: appt.sharedContextSummary,
      sharingPreferences: appt.sharingPreferences,
      sourceOrigin: appt.fromCustomerSession
        ? "customer_session_projection"
        : "synthetic_advisor_fixture",
    },
    requestingAdvisorId,
  );
}

export interface AdvisorVoiceCapabilities {
  speechRecognitionSupported: boolean;
  speechSynthesisSupported: boolean;
  mode: "browser_web_speech_preview" | "text_fallback_preview";
}

export function detectAdvisorVoiceCapabilities(): AdvisorVoiceCapabilities {
  if (typeof window === "undefined") {
    return {
      speechRecognitionSupported: false,
      speechSynthesisSupported: false,
      mode: "text_fallback_preview",
    };
  }
  const win = window as unknown as Record<string, unknown>;
  const speechRecognitionSupported =
    typeof win.SpeechRecognition === "function" ||
    typeof win.webkitSpeechRecognition === "function";
  const speechSynthesisSupported =
    "speechSynthesis" in window && typeof window.speechSynthesis?.speak === "function";
  return {
    speechRecognitionSupported,
    speechSynthesisSupported,
    mode: speechRecognitionSupported ? "browser_web_speech_preview" : "text_fallback_preview",
  };
}

export function generateAdvisorAiReply(params: {
  prompt: string;
  brief: AdvisorConsentedCustomerBrief | null;
  followUpsCount: number;
  serviceMode: "mock" | "live";
}): AdvisorAiMessage {
  if (params.serviceMode === "live") {
    throw new ApiForbiddenError(
      "Live Advisor AI LangGraph endpoint (Stage 7) is required in live mode; Local Preview rules are disabled.",
    );
  }

  const normalized = params.prompt.trim();
  const brief = params.brief;

  if (!brief) {
    return {
      messageId: `syn-ai-${Date.now()}`,
      role: "assistant",
      content:
        "Simulated Advisor AI (Local Preview · Non-Authoritative): Select a consented customer enquiry or confirmed appointment first so guidance stays grounded in shared appointment scope. Customer PolicyLens uploads and private Unified AI chat logs remain isolated.",
      scopedAppointmentId: null,
      createdAt: new Date().toISOString(),
      inputMode: "text",
      dataOrigin: "simulated_local_preview",
    };
  }

  const gapText = brief.sharedFinancialGapSummary
    ? `Shared Gap Context: ${brief.sharedFinancialGapSummary}.`
    : "Financial Gap Summary is REDACTED by customer preference — ask gently or suggest Needs Analysis recheck without inventing numbers.";

  const horizonText = brief.sharedHorizonAndDependents
    ? `Shared Horizon/Dependents: ${brief.sharedHorizonAndDependents}.`
    : "Horizon & dependent notes are REDACTED by customer preference — confirm household horizon verbally during consultation.";

  const shortlistText =
    brief.sharedShortlistedPlanNames.length > 0
      ? `Shortlisted Plans: ${brief.sharedShortlistedPlanNames.join(", ")}.`
      : "Shortlisted plans are not shared — focus on eligibility criteria first before discussing plans.";

  const checklistFocus = /summary|prep|question|agenda/i.test(normalized)
    ? "Suggested Prep Agenda:\n1) Confirm customer comfort on disclosed items only.\n2) Clarify tenure trade-offs & underwriting disclosure responsibilities.\n3) Log structured follow-up without running ad-hoc financial math."
    : /gap|hlv|number|calc/i.test(normalized)
      ? "Deterministic Financial Boundary:\nAdvisor AI does NOT compute HLV or Needs Approach figures. Refer the customer to NaviSuRe Needs Analysis if inputs changed."
      : "Consultation Guidance:\nKeep the discussion grounded in suitability & transparent product trade-offs, never commission-driven pitches.";

  return {
    messageId: `syn-ai-${Date.now()}`,
    role: "assistant",
    content: [
      `[Simulated Advisor AI · Local Preview — Scoped to ${brief.customerDisplayName}]`,
      `Topic: ${brief.topic} (${brief.meetingMode.replace(/_/g, " ")})`,
      gapText,
      horizonText,
      shortlistText,
      checklistFocus,
      `Active follow-ups for this customer: ${params.followUpsCount}. Privacy Lock: PolicyLens PDFs/OCRs & customer AI history are never exposed here.`,
    ].join("\n\n"),
    scopedAppointmentId: brief.appointmentId,
    createdAt: new Date().toISOString(),
    inputMode: "text",
    dataOrigin: "simulated_local_preview",
  };
}

export function assertLiveModeBlockedOrThrow(serviceMode: "mock" | "live", actionLabel: string): void {
  if (serviceMode === "live") {
    throw new ApiConflictError(
      `${actionLabel} cannot execute against synthetic fallback in live mode; Stage 2/6 FastAPI endpoint is pending.`,
    );
  }
}

export function toSlotsSorted(slots: AvailabilitySlot[]): AvailabilitySlot[] {
  return [...slots].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}
