import { create } from "zustand";
import { ApiConflictError, apiFetchJson } from "@navisure/api-client";
import type { AuthSession, AvailabilitySlot } from "@navisure/shared-types";
import type { CustomerAppointmentItem } from "@/features/advisor-connection/model/advisorConnectionTypes";
import { generateInitialSyntheticSlots } from "@/features/advisor-connection/services/advisorConnectionAdapter";
import { getLiveApiBaseUrl } from "@/services/live-adapter";
import { getServiceMode } from "@/services/service-provider";
import type {
  AdvisorAiMessage,
  AdvisorApplicationAssistanceItem,
  AdvisorAppointmentViewItem,
  AdvisorCommunicationEntry,
  AdvisorFollowUpRecord,
  AdvisorNotificationItem,
  AdvisorOnboardingDraft,
  AdvisorPersonaPreviewMode,
  AdvisorPortalProfile,
  AdvisorVoiceSessionLog,
} from "../model/advisorPortalTypes";
import {
  buildIstSlotTimestamps,
  hasSlotOverlap,
  type AdvisorFollowUpNoteInput,
  type AdvisorOnboardingInput,
  type AdvisorProfileUpdateInput,
  type AvailabilitySlotInput,
} from "../model/advisorPortalSchemas";
import {
  assertLiveModeBlockedOrThrow,
  buildInitialAdvisorAppointments,
  buildInitialAdvisorProfiles,
  buildInitialOnboardingDrafts,
  generateAdvisorAiReply,
  mergeAdvisorAppointments,
  projectBriefForAdvisorAppointment,
  SYNTHETIC_ADVISOR_COMMUNICATIONS,
  SYNTHETIC_ADVISOR_FOLLOW_UPS,
  SYNTHETIC_ADVISOR_NOTIFICATIONS,
  SYNTHETIC_APPLICATION_ASSISTANCE,
  toSlotsSorted,
  VERIFIED_DEMO_ADVISOR_ID,
} from "../services/advisorPortalAdapter";

interface AdvisorPortalState {
  personaMode: AdvisorPersonaPreviewMode;
  liveSessionRole: "customer" | "advisor" | "admin" | null;
  liveAdvisorId: string | null;
  activeAdvisorId: string;
  advisorProfilesById: Record<string, AdvisorPortalProfile>;
  onboardingDraftsById: Record<string, AdvisorOnboardingDraft>;
  slotsByAdvisor: Record<string, AvailabilitySlot[]>;
  appointments: AdvisorAppointmentViewItem[];
  followUps: AdvisorFollowUpRecord[];
  communications: AdvisorCommunicationEntry[];
  assistanceItems: AdvisorApplicationAssistanceItem[];
  notifications: AdvisorNotificationItem[];
  selectedCustomerBriefApptId: string | null;
  aiMessages: AdvisorAiMessage[];
  voiceLogs: AdvisorVoiceSessionLog[];
  simulateNext409Conflict: boolean;
  lastError: string | null;
  lastActionNotice: string | null;

  // Settings preferences persisted for Advisor workspace
  defaultDurationMinutes: 30 | 45 | 60;
  defaultMeetingMode: "video_preview" | "phone_preview" | "in_person_preview";
  notifyEmailEnquiry: boolean;
  notifyInAppReminder: boolean;
  notifyWhatsappReminder: boolean;

  setPersonaMode: (mode: AdvisorPersonaPreviewMode) => void;
  setLiveSession: (session: AuthSession | null) => void;
  hydrateLiveAdvisorData: () => Promise<void>;
  setSelectedCustomerBriefApptId: (apptId: string | null) => void;
  setSimulateNext409Conflict: (enabled: boolean) => void;
  clearFeedback: () => void;

  syncCustomerBookingSnapshot: (customerAppointments: CustomerAppointmentItem[]) => void;

  saveOnboardingDraft: (input: AdvisorOnboardingInput) => { ok: boolean; error?: string };
  submitOnboardingForVerification: (
    input: AdvisorOnboardingInput,
  ) => { ok: boolean; error?: string };

  updateAdvisorProfile: (input: AdvisorProfileUpdateInput) => { ok: boolean; error?: string };

  createAvailabilitySlot: (input: AvailabilitySlotInput) => {
    ok: boolean;
    slot?: AvailabilitySlot;
    error?: string;
    conflictStatus?: 409;
  };
  updateAvailabilitySlot: (
    slotId: string,
    input: AvailabilitySlotInput,
  ) => { ok: boolean; error?: string };
  deleteAvailabilitySlot: (slotId: string) => { ok: boolean; error?: string };

  acceptAppointment: (appointmentId: string) => {
    ok: boolean;
    error?: string;
    conflictStatus?: 409;
  };
  declineAppointment: (appointmentId: string, reason: string) => { ok: boolean; error?: string };
  suggestAlternativeSlot: (
    appointmentId: string,
    slotId: string,
  ) => { ok: boolean; error?: string };
  requestClarification: (
    appointmentId: string,
    promptText: string,
  ) => { ok: boolean; error?: string };
  rescheduleAppointment: (
    appointmentId: string,
    newSlotId: string,
  ) => { ok: boolean; error?: string; conflictStatus?: 409 };
  cancelAppointment: (appointmentId: string, reason: string) => { ok: boolean; error?: string };
  completeAppointment: (appointmentId: string) => { ok: boolean; error?: string };

  addOrUpdateFollowUp: (input: AdvisorFollowUpNoteInput) => { ok: boolean; error?: string };
  toggleFollowUpStatus: (followUpId: string) => void;

  logCommunicationDraft: (params: {
    appointmentId: string;
    channel: "in_app_note" | "email" | "sms" | "whatsapp";
    subject: string;
    bodyPreview: string;
  }) => { ok: boolean; error?: string };

  updateAssistanceStage: (
    assistanceId: string,
    nextStage: AdvisorApplicationAssistanceItem["stageLabel"],
  ) => void;

  markNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: () => void;

  sendAdvisorAiMessage: (prompt: string, inputMode?: "text" | "voice") => {
    ok: boolean;
    error?: string;
  };
  appendLiveAdvisorAiTurn: (params: {
    prompt: string;
    assistantReply: string;
    inputMode: "text" | "voice";
    scopedAppointmentId: string | null;
    providerUsed?: string | null;
  }) => void;
  recordVoiceSession: (params: {
    transcript: string;
    assistantSummary: string;
    scopedCustomerLabel: string | null;
    mode: "browser_web_speech_preview" | "text_fallback_preview";
  }) => void;

  updateAdvisorSettings: (params: {
    defaultDurationMinutes: 30 | 45 | 60;
    defaultMeetingMode: "video_preview" | "phone_preview" | "in_person_preview";
    notifyEmailEnquiry: boolean;
    notifyInAppReminder: boolean;
  }) => void;

  resetPortalPreviewState: () => void;
}

function getPersonaAdvisorId(mode: AdvisorPersonaPreviewMode): string {
  return mode === "pending_advisor" ? "syn-adv-14" : VERIFIED_DEMO_ADVISOR_ID;
}

function assertAuthorizedAdvisorOrMock(
  state: Pick<AdvisorPortalState, "liveSessionRole">,
  actionLabel: string,
): void {
  if (getServiceMode() === "live") {
    if (state.liveSessionRole !== "advisor" && state.liveSessionRole !== "admin") {
      assertLiveModeBlockedOrThrow("live", actionLabel);
    }
  }
}

const isLiveAdvisorInit = getServiceMode() === "live";

export const useAdvisorPortalStore = create<AdvisorPortalState>((set, get) => ({
  personaMode: "verified_advisor",
  liveSessionRole: null,
  liveAdvisorId: null,
  activeAdvisorId: isLiveAdvisorInit ? "" : VERIFIED_DEMO_ADVISOR_ID,
  advisorProfilesById: isLiveAdvisorInit ? {} : buildInitialAdvisorProfiles(),
  onboardingDraftsById: isLiveAdvisorInit ? {} : buildInitialOnboardingDrafts(),
  slotsByAdvisor: isLiveAdvisorInit ? {} : generateInitialSyntheticSlots(),
  appointments: isLiveAdvisorInit
    ? []
    : buildInitialAdvisorAppointments([], VERIFIED_DEMO_ADVISOR_ID),
  followUps: isLiveAdvisorInit ? [] : [...SYNTHETIC_ADVISOR_FOLLOW_UPS],
  communications: isLiveAdvisorInit ? [] : [...SYNTHETIC_ADVISOR_COMMUNICATIONS],
  assistanceItems: isLiveAdvisorInit ? [] : [...SYNTHETIC_APPLICATION_ASSISTANCE],
  notifications: isLiveAdvisorInit ? [] : [...SYNTHETIC_ADVISOR_NOTIFICATIONS],
  selectedCustomerBriefApptId: isLiveAdvisorInit ? null : "syn-adv-appt-101",
  aiMessages: isLiveAdvisorInit
    ? []
    : [
        {
          messageId: "syn-ai-welcome",
          role: "assistant",
          content:
            "Simulated Advisor AI (Local Preview): Select any consented appointment to review shared protection context, prepare structured consultation questions, and enforce PolicyLens/financial boundaries.",
          scopedAppointmentId: "syn-adv-appt-101",
          createdAt: "2026-12-13T09:00:00+05:30",
          inputMode: "text",
          dataOrigin: "simulated_local_preview",
        },
      ],
  voiceLogs: isLiveAdvisorInit
    ? []
    : [
        {
          sessionId: "syn-voice-log-01",
          transcript: "Prepare non-sales consultation points for Aarav pure term tenure walkthrough.",
          assistantSummary:
            "Prepared neutral 25 vs 30 year term comparison talking points grounded strictly in consented brief.",
          scopedCustomerLabel: "Aarav S. (Synthetic Customer Fixture)",
          startedAt: "2026-12-13T09:40:00+05:30",
          mode: "text_fallback_preview",
        },
      ],
  simulateNext409Conflict: false,
  lastError: null,
  lastActionNotice: null,
  defaultDurationMinutes: 30,
  defaultMeetingMode: "video_preview",
  notifyEmailEnquiry: true,
  notifyInAppReminder: true,
  notifyWhatsappReminder: false,

  setPersonaMode: (mode) => {
    const serviceMode = getServiceMode();
    if (serviceMode === "live") {
      set({
        lastError:
          "Persona preview switching is disabled in live mode; real server session controls role access.",
      });
      return;
    }
    const nextAdvisorId = getPersonaAdvisorId(mode);
    set({
      personaMode: mode,
      activeAdvisorId: nextAdvisorId,
      lastError: null,
      lastActionNotice:
        mode === "unauthorized_customer"
          ? "Previewing HTTP 403 unauthorized customer boundary."
          : mode === "pending_advisor"
            ? "Previewing Pending Verification Advisor (syn-adv-14)."
            : "Previewing Verified Advisor (syn-adv-01).",
    });
  },

  setSelectedCustomerBriefApptId: (apptId) =>
    set({ selectedCustomerBriefApptId: apptId, lastError: null }),

  setSimulateNext409Conflict: (enabled) =>
    set({ simulateNext409Conflict: enabled, lastError: null }),

  clearFeedback: () => set({ lastError: null, lastActionNotice: null }),

  syncCustomerBookingSnapshot: (customerAppointments) => {
    const advisorId = get().activeAdvisorId;
    const merged = mergeAdvisorAppointments(get().appointments, customerAppointments, advisorId);
    set({
      appointments: merged,
    });
  },

  saveOnboardingDraft: (input) => {
    try {
      assertAuthorizedAdvisorOrMock(get(), "Onboarding draft save");
      const advisorId = get().activeAdvisorId;
      const existing = get().onboardingDraftsById[advisorId];
      const nextStage = existing?.verificationStage ?? "draft";

      set((state) => ({
        onboardingDraftsById: {
          ...state.onboardingDraftsById,
          [advisorId]: {
            ...input,
            verificationStage: nextStage,
            submittedAt: existing?.submittedAt ?? null,
          },
        },
        lastError: null,
        lastActionNotice:
          "Advisor onboarding draft saved locally (Local Preview; real credentials verified in Stage 2/6 Admin workflow).",
      }));
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save draft.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
  },

  submitOnboardingForVerification: (input) => {
    try {
      assertAuthorizedAdvisorOrMock(get(), "Verification submission");
      const advisorId = get().activeAdvisorId;
      const submittedAt = "2026-12-13T11:00:00+05:30";

      set((state) => {
        const profile = state.advisorProfilesById[advisorId];
        return {
          onboardingDraftsById: {
            ...state.onboardingDraftsById,
            [advisorId]: {
              ...input,
              verificationStage: "pending_admin_review",
              submittedAt,
            },
          },
          advisorProfilesById: profile
            ? {
                ...state.advisorProfilesById,
                [advisorId]: {
                  ...profile,
                  fullName: input.fullName,
                  contactEmail: input.contactEmail,
                  cityRegion: input.cityRegion,
                  yearsExperience: input.yearsExperience,
                  credentialReference: input.credentialReference,
                  specializations: [...input.specializations],
                  languages: [...input.languages],
                  syntheticBio: input.professionalBio,
                  guidanceApproach: input.guidanceApproach,
                  verificationStatus: "pending_verification",
                  verificationStage: "pending_admin_review",
                },
              }
            : state.advisorProfilesById,
          lastError: null,
          lastActionNotice:
            "Application submitted to Pending Admin Review (OPS-002). Verified status cannot be self-approved.",
        };
      });
      if (getServiceMode() === "live") {
        void apiFetchJson({ baseUrl: getLiveApiBaseUrl() }, "/api/v1/advisor/onboarding", {
          method: "POST",
          body: JSON.stringify({
            full_name: input.fullName,
            city_region: input.cityRegion,
            credential_reference: input.credentialReference,
            specializations: input.specializations,
            languages: input.languages,
            years_experience: input.yearsExperience,
            guidance_approach: input.guidanceApproach,
            kyc_document_name: `${input.credentialReference || "credential"}.pdf`,
          }),
        }).catch((err) => {
          set({ lastError: err instanceof Error ? err.message : "Live onboarding API failed." });
        });
      }
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to submit onboarding.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
  },

  updateAdvisorProfile: (input) => {
    try {
      assertAuthorizedAdvisorOrMock(get(), "Profile update");
      const advisorId = get().activeAdvisorId;
      const current = get().advisorProfilesById[advisorId];
      if (!current) {
        return { ok: false, error: "Advisor profile record not found." };
      }

      set((state) => ({
        advisorProfilesById: {
          ...state.advisorProfilesById,
          [advisorId]: {
            ...current,
            ...input,
            specializations: [...input.specializations],
            languages: [...input.languages],
          },
        },
        lastError: null,
        lastActionNotice:
          "Public directory preview updated (Verification status remains server/Admin controlled).",
      }));
      if (getServiceMode() === "live") {
        void apiFetchJson({ baseUrl: getLiveApiBaseUrl() }, "/api/v1/advisor/profile", {
          method: "PUT",
          body: JSON.stringify({
            city_region: input.cityRegion,
            years_experience: input.yearsExperience,
            guidance_approach: input.guidanceApproach,
            languages: input.languages,
          }),
        })
          .then(() => void get().hydrateLiveAdvisorData())
          .catch((err) => {
            set({ lastError: err instanceof Error ? err.message : "Advisor profile API update failed." });
          });
      }
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Profile update failed.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
  },

  createAvailabilitySlot: (input) => {
    try {
      assertAuthorizedAdvisorOrMock(get(), "Availability slot creation");
      const { activeAdvisorId, advisorProfilesById, slotsByAdvisor, simulateNext409Conflict } =
        get();
      const profile = advisorProfilesById[activeAdvisorId];
      if (!profile || profile.verificationStatus !== "verified") {
        const msg =
          "Pending verification advisors cannot publish open customer slots until Admin OPS-002 approval.";
        set({ lastError: msg });
        return { ok: false, error: msg };
      }

      if (simulateNext409Conflict) {
        const latestSlot: AvailabilitySlot = {
          slotId: `syn-slot-conflict-${Date.now()}`,
          advisorId: activeAdvisorId,
          ...buildIstSlotTimestamps(input),
          isBooked: true,
        };
        set((state) => ({
          simulateNext409Conflict: false,
          slotsByAdvisor: {
            ...state.slotsByAdvisor,
            [activeAdvisorId]: toSlotsSorted([
              ...(state.slotsByAdvisor[activeAdvisorId] ?? []),
              latestSlot,
            ]),
          },
          lastError:
            "HTTP 409 Conflict: Another session locked this IST time window. Latest availability snapshot has been refreshed.",
        }));
        return {
          ok: false,
          conflictStatus: 409,
          error:
            "HTTP 409 Conflict: Another session locked this IST time window. Latest availability snapshot has been refreshed.",
        };
      }

      const { startsAt, endsAt } = buildIstSlotTimestamps(input);
      const existing = slotsByAdvisor[activeAdvisorId] ?? [];
      const conflict = hasSlotOverlap(existing, { startsAt, endsAt });
      if (conflict) {
        const msg = `Overlapping IST window rejected: conflicts with existing slot (${conflict.startsAt} – ${conflict.endsAt}).`;
        set({ lastError: msg });
        return { ok: false, error: msg, conflictStatus: 409 };
      }

      const newSlot: AvailabilitySlot = {
        slotId: `syn-slot-${Date.now()}-${existing.length + 1}`,
        advisorId: activeAdvisorId,
        startsAt,
        endsAt,
        isBooked: false,
      };

      set((state) => {
        const updatedSlots = toSlotsSorted([
          ...(state.slotsByAdvisor[activeAdvisorId] ?? []),
          newSlot,
        ]);
        const openCount = updatedSlots.filter((s) => !s.isBooked).length;
        const currProfile = state.advisorProfilesById[activeAdvisorId];
        return {
          slotsByAdvisor: {
            ...state.slotsByAdvisor,
            [activeAdvisorId]: updatedSlots,
          },
          advisorProfilesById: currProfile
            ? {
                ...state.advisorProfilesById,
                [activeAdvisorId]: {
                  ...currProfile,
                  availableSlotCount: openCount,
                },
              }
            : state.advisorProfilesById,
          lastError: null,
          lastActionNotice: `Added IST availability slot (${startsAt}).`,
        };
      });
      if (getServiceMode() === "live") {
        void apiFetchJson({ baseUrl: getLiveApiBaseUrl() }, "/api/v1/advisor/slots", {
          method: "POST",
          body: JSON.stringify({ starts_at: startsAt, ends_at: endsAt }),
        }).catch((err) => {
          set({ lastError: err instanceof Error ? err.message : "Live slot publish failed." });
        });
      }
      return { ok: true, slot: newSlot };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Slot creation failed.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
  },

  updateAvailabilitySlot: (slotId, input) => {
    const { activeAdvisorId, slotsByAdvisor } = get();
    const existing = slotsByAdvisor[activeAdvisorId] ?? [];
    const target = existing.find((s) => s.slotId === slotId);
    if (!target) {
      const msg = "Availability slot not found.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    if (target.isBooked) {
      const msg =
        "Booked slot is locked: reschedule or cancel the linked consultation before editing its time.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }

    const { startsAt, endsAt } = buildIstSlotTimestamps(input);
    const conflict = hasSlotOverlap(existing, { startsAt, endsAt, ignoreSlotId: slotId });
    if (conflict) {
      const msg = `Updated time overlaps another IST slot (${conflict.startsAt}).`;
      set({ lastError: msg });
      return { ok: false, error: msg };
    }

    set((state) => ({
      slotsByAdvisor: {
        ...state.slotsByAdvisor,
        [activeAdvisorId]: toSlotsSorted(
          (state.slotsByAdvisor[activeAdvisorId] ?? []).map((s) =>
            s.slotId === slotId ? { ...s, startsAt, endsAt } : s,
          ),
        ),
      },
      lastError: null,
      lastActionNotice: `Updated open IST slot (${startsAt}).`,
    }));
    return { ok: true };
  },

  deleteAvailabilitySlot: (slotId) => {
    const { activeAdvisorId, slotsByAdvisor } = get();
    const existing = slotsByAdvisor[activeAdvisorId] ?? [];
    const target = existing.find((s) => s.slotId === slotId);
    if (!target) {
      const msg = "Availability slot not found.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    if (target.isBooked) {
      const msg =
        "Booked slot cannot be deleted directly. Reschedule or cancel the linked appointment first.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }

    set((state) => {
      const updatedSlots = (state.slotsByAdvisor[activeAdvisorId] ?? []).filter(
        (s) => s.slotId !== slotId,
      );
      const currProfile = state.advisorProfilesById[activeAdvisorId];
      return {
        slotsByAdvisor: {
          ...state.slotsByAdvisor,
          [activeAdvisorId]: updatedSlots,
        },
        advisorProfilesById: currProfile
          ? {
              ...state.advisorProfilesById,
              [activeAdvisorId]: {
                ...currProfile,
                availableSlotCount: updatedSlots.filter((s) => !s.isBooked).length,
              },
            }
          : state.advisorProfilesById,
        lastError: null,
        lastActionNotice: "Open availability slot removed.",
      };
    });
    return { ok: true };
  },

  acceptAppointment: (appointmentId) => {
    try {
      assertAuthorizedAdvisorOrMock(get(), "Appointment acceptance");
      const { activeAdvisorId, advisorProfilesById, appointments, simulateNext409Conflict } = get();
      const profile = advisorProfilesById[activeAdvisorId];
      if (!profile || profile.verificationStatus !== "verified") {
        const msg =
          "Blocked: Only Admin-verified advisors may confirm public customer bookings (verification_status === 'verified').";
        set({ lastError: msg });
        return { ok: false, error: msg };
      }

      const target = appointments.find(
        (a) => a.appointmentId === appointmentId && a.advisorId === activeAdvisorId,
      );
      if (!target) {
        const msg = "Appointment record not owned by active advisor.";
        set({ lastError: msg });
        return { ok: false, error: msg };
      }

      if (simulateNext409Conflict) {
        set({
          simulateNext409Conflict: false,
          lastError:
            "HTTP 409 Conflict: Slot booking lock contention detected while confirming. Refreshed slot state — propose an alternative open slot.",
        });
        return {
          ok: false,
          conflictStatus: 409,
          error:
            "HTTP 409 Conflict: Slot booking lock contention detected while confirming. Refreshed slot state — propose an alternative open slot.",
        };
      }

      set((state) => ({
        appointments: state.appointments.map((a) =>
          a.appointmentId === appointmentId
            ? {
                ...a,
                status: "confirmed",
                connectionStatus: "connection_confirmed",
                relationshipStage: "active_relationship",
                lastEventSummary: "Accepted and confirmed by advisor (Local Preview)",
              }
            : a,
        ),
        slotsByAdvisor: {
          ...state.slotsByAdvisor,
          [activeAdvisorId]: (state.slotsByAdvisor[activeAdvisorId] ?? []).map((s) =>
            s.slotId === target.slotId ? { ...s, isBooked: true } : s,
          ),
        },
        lastError: null,
        lastActionNotice: `Confirmed consultation with ${target.customerDisplayName}.`,
      }));
      if (getServiceMode() === "live") {
        void apiFetchJson(
          { baseUrl: getLiveApiBaseUrl() },
          `/api/v1/advisor/appointments/${encodeURIComponent(appointmentId)}/decision`,
          {
            method: "POST",
            body: JSON.stringify({ decision: "confirm", note: "Confirmed via Advisor Portal" }),
          },
        ).catch((err) => {
          set({ lastError: err instanceof Error ? err.message : "Live confirmation failed." });
        });
      }
      return { ok: true };
    } catch (err) {
      if (err instanceof ApiConflictError) {
        set({ lastError: err.message });
        return { ok: false, error: err.message, conflictStatus: 409 };
      }
      const msg = err instanceof Error ? err.message : "Failed to accept appointment.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
  },

  declineAppointment: (appointmentId, reason) => {
    const trimmed = reason.trim();
    if (trimmed.length < 10) {
      const msg = "Declining a customer request requires a clear reason (min 10 characters).";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }

    const { activeAdvisorId, appointments } = get();
    const target = appointments.find(
      (a) => a.appointmentId === appointmentId && a.advisorId === activeAdvisorId,
    );
    if (!target) {
      const msg = "Appointment not found for active advisor.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }

    set((state) => ({
      appointments: state.appointments.map((a) =>
        a.appointmentId === appointmentId
          ? {
              ...a,
              status: "cancelled",
              connectionStatus: "advisor_declined",
              relationshipStage: "closed_declined",
              declineOrCancelReason: trimmed,
              lastEventSummary: `Declined by advisor: ${trimmed}`,
            }
          : a,
      ),
      slotsByAdvisor: {
        ...state.slotsByAdvisor,
        [activeAdvisorId]: (state.slotsByAdvisor[activeAdvisorId] ?? []).map((s) =>
          s.slotId === target.slotId ? { ...s, isBooked: false } : s,
        ),
      },
      lastError: null,
      lastActionNotice: "Enquiry declined with recorded reason; linked slot released.",
    }));
    if (getServiceMode() === "live") {
      void apiFetchJson(
        { baseUrl: getLiveApiBaseUrl() },
        `/api/v1/advisor/appointments/${encodeURIComponent(appointmentId)}/decision`,
        { method: "POST", body: JSON.stringify({ decision: "decline", note: trimmed }) },
      )
        .then(() => void get().hydrateLiveAdvisorData())
        .catch((err) => {
          set({ lastError: err instanceof Error ? err.message : "Failed to decline appointment." });
        });
    }
    return { ok: true };
  },

  suggestAlternativeSlot: (appointmentId, slotId) => {
    const { activeAdvisorId, advisorProfilesById, slotsByAdvisor, appointments } = get();
    const profile = advisorProfilesById[activeAdvisorId];
    if (!profile || profile.verificationStatus !== "verified") {
      const msg = "Pending verification advisors cannot propose public consultation slots.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    const slot = (slotsByAdvisor[activeAdvisorId] ?? []).find(
      (s) => s.slotId === slotId && !s.isBooked,
    );
    if (!slot) {
      const msg = "Selected alternative IST slot is no longer open.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    const target = appointments.find(
      (a) => a.appointmentId === appointmentId && a.advisorId === activeAdvisorId,
    );
    if (!target) {
      const msg = "Appointment record not found.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }

    const altLabel = `${slot.startsAt} – ${slot.endsAt}`;
    set((state) => ({
      appointments: state.appointments.map((a) =>
        a.appointmentId === appointmentId
          ? {
              ...a,
              status: "requested",
              connectionStatus: "alternative_suggested",
              relationshipStage: "awaiting_advisor_review",
              suggestedAlternativeSlotId: slot.slotId,
              suggestedAlternativeLabel: altLabel,
              lastEventSummary: `Advisor suggested alternative slot (${altLabel})`,
            }
          : a,
      ),
      lastError: null,
      lastActionNotice: "Suggested alternative IST time slot.",
    }));
    return { ok: true };
  },

  requestClarification: (appointmentId, promptText) => {
    const trimmed = promptText.trim();
    if (trimmed.length < 10) {
      const msg = "Provide a specific pre-call clarification question (min 10 characters).";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    set((state) => ({
      appointments: state.appointments.map((a) =>
        a.appointmentId === appointmentId && a.advisorId === state.activeAdvisorId
          ? {
              ...a,
              connectionStatus: "awaiting_advisor_response",
              relationshipStage: "awaiting_advisor_review",
              clarificationPrompt: trimmed,
              lastEventSummary: `Requested pre-call clarification: ${trimmed}`,
            }
          : a,
      ),
      lastError: null,
      lastActionNotice: "Logged pre-call clarification request (Local Preview).",
    }));
    return { ok: true };
  },

  rescheduleAppointment: (appointmentId, newSlotId) => {
    const { activeAdvisorId, slotsByAdvisor, appointments, simulateNext409Conflict } = get();
    const target = appointments.find(
      (a) => a.appointmentId === appointmentId && a.advisorId === activeAdvisorId,
    );
    if (!target) {
      return { ok: false, error: "Appointment not found for active advisor." };
    }
    if (simulateNext409Conflict) {
      const conflictMsg =
        "HTTP 409 Conflict: Target slot was reserved concurrently. Refreshed available IST slots.";
      set({
        simulateNext409Conflict: false,
        lastError: conflictMsg,
      });
      return { ok: false, conflictStatus: 409, error: conflictMsg };
    }

    const nextSlot = (slotsByAdvisor[activeAdvisorId] ?? []).find(
      (s) => s.slotId === newSlotId && !s.isBooked,
    );
    if (!nextSlot) {
      const msg = "Selected target IST slot is unavailable or already booked.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }

    set((state) => ({
      slotsByAdvisor: {
        ...state.slotsByAdvisor,
        [activeAdvisorId]: (state.slotsByAdvisor[activeAdvisorId] ?? []).map((s) => {
          if (s.slotId === target.slotId) return { ...s, isBooked: false };
          if (s.slotId === nextSlot.slotId) return { ...s, isBooked: true };
          return s;
        }),
      },
      appointments: state.appointments.map((a) =>
        a.appointmentId === appointmentId
          ? {
              ...a,
              slotId: nextSlot.slotId,
              startsAt: nextSlot.startsAt,
              endsAt: nextSlot.endsAt,
              status: "rescheduled",
              connectionStatus: "connection_confirmed",
              relationshipStage: "active_relationship",
              lastEventSummary: `Rescheduled to ${nextSlot.startsAt} IST`,
            }
          : a,
      ),
      lastError: null,
      lastActionNotice: `Rescheduled consultation to ${nextSlot.startsAt}.`,
    }));
    return { ok: true };
  },

  cancelAppointment: (appointmentId, reason) => {
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      const msg = "Provide a brief reason for cancelling the appointment.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
    const { activeAdvisorId, appointments } = get();
    const target = appointments.find(
      (a) => a.appointmentId === appointmentId && a.advisorId === activeAdvisorId,
    );
    if (!target) {
      return { ok: false, error: "Appointment not found." };
    }

    set((state) => ({
      slotsByAdvisor: {
        ...state.slotsByAdvisor,
        [activeAdvisorId]: (state.slotsByAdvisor[activeAdvisorId] ?? []).map((s) =>
          s.slotId === target.slotId ? { ...s, isBooked: false } : s,
        ),
      },
      appointments: state.appointments.map((a) =>
        a.appointmentId === appointmentId
          ? {
              ...a,
              status: "cancelled",
              connectionStatus: "advisor_declined",
              relationshipStage: "closed_declined",
              declineOrCancelReason: trimmed,
              lastEventSummary: `Cancelled by advisor: ${trimmed}`,
            }
          : a,
      ),
      lastError: null,
      lastActionNotice: "Consultation cancelled and IST slot released.",
    }));
    if (getServiceMode() === "live") {
      void apiFetchJson(
        { baseUrl: getLiveApiBaseUrl() },
        `/api/v1/appointments/${encodeURIComponent(appointmentId)}/cancel`,
        { method: "POST", body: JSON.stringify({ reason: trimmed }) },
      )
        .then(() => void get().hydrateLiveAdvisorData())
        .catch((err) => {
          set({ lastError: err instanceof Error ? err.message : "Failed to cancel appointment." });
        });
    }
    return { ok: true };
  },

  completeAppointment: (appointmentId) => {
    const { activeAdvisorId, appointments } = get();
    const target = appointments.find(
      (a) => a.appointmentId === appointmentId && a.advisorId === activeAdvisorId,
    );
    if (!target) {
      return { ok: false, error: "Appointment not found." };
    }

    set((state) => ({
      appointments: state.appointments.map((a) =>
        a.appointmentId === appointmentId
          ? {
              ...a,
              status: "completed",
              connectionStatus: "completed",
              relationshipStage: "completed_relationship",
              lastEventSummary: "Consultation marked Completed; record follow-up next step",
            }
          : a,
      ),
      lastError: null,
      lastActionNotice: `Marked consultation with ${target.customerDisplayName} as Completed.`,
    }));
    if (getServiceMode() === "live") {
      void apiFetchJson(
        { baseUrl: getLiveApiBaseUrl() },
        `/api/v1/advisor/appointments/${encodeURIComponent(appointmentId)}/decision`,
        { method: "POST", body: JSON.stringify({ decision: "complete", note: "Consultation marked completed" }) },
      )
        .then(() => void get().hydrateLiveAdvisorData())
        .catch((err) => {
          set({ lastError: err instanceof Error ? err.message : "Failed to mark appointment completed." });
        });
    }
    return { ok: true };
  },

  addOrUpdateFollowUp: (input) => {
    const { activeAdvisorId, appointments } = get();
    const appt = appointments.find(
      (a) => a.appointmentId === input.appointmentId && a.advisorId === activeAdvisorId,
    );
    if (!appt) {
      const msg = "Linked appointment not found for active advisor.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }

    const record: AdvisorFollowUpRecord = {
      followUpId: `syn-fu-${Date.now()}`,
      appointmentId: appt.appointmentId,
      customerId: appt.customerId,
      customerDisplayName: appt.customerDisplayName,
      advisorId: activeAdvisorId,
      dueAt: `${input.dueDateIst}T18:00:00+05:30`,
      priority: input.priority,
      status: "open",
      consultationOutcome: input.consultationOutcome,
      summaryText: input.summaryText,
      recommendedCustomerAction: input.recommendedCustomerAction,
      privateInternalNote: input.privateInternalNote,
      customerVisibleDraft: input.shareFollowUpWithCustomer ? input.customerVisibleDraft : "",
      shareFollowUpWithCustomer: input.shareFollowUpWithCustomer,
      deliveryStatus: input.shareFollowUpWithCustomer
        ? "draft_not_sent_local_preview"
        : "private_note_only",
      createdAt: "2026-12-13T12:00:00+05:30",
      updatedAt: "2026-12-13T12:00:00+05:30",
    };

      set((state) => ({
        followUps: [record, ...state.followUps],
        appointments: state.appointments.map((a) =>
          a.appointmentId === appt.appointmentId
            ? { ...a, followUpNote: input.summaryText }
            : a,
        ),
        lastError: null,
        lastActionNotice: "Follow-up summary saved.",
      }));
      if (getServiceMode() === "live") {
        void apiFetchJson(
          { baseUrl: getLiveApiBaseUrl() },
          "/api/v1/advisor/follow-ups",
          {
            method: "POST",
            body: JSON.stringify({
              appointment_id: appt.appointmentId,
              summary_note: input.summaryText,
              next_steps: input.recommendedCustomerAction ? [input.recommendedCustomerAction] : [],
              share_follow_up_with_customer: input.shareFollowUpWithCustomer,
            }),
          },
        )
          .then(() => void get().hydrateLiveAdvisorData())
          .catch((err) => {
            set({ lastError: err instanceof Error ? err.message : "Failed to save follow-up." });
          });
      }
      return { ok: true };
  },

  toggleFollowUpStatus: (followUpId) =>
    set((state) => ({
      followUps: state.followUps.map((f) =>
        f.followUpId === followUpId && f.advisorId === state.activeAdvisorId
          ? { ...f, status: f.status === "open" ? "completed" : "open" }
          : f,
      ),
      lastError: null,
      lastActionNotice: "Updated follow-up reminder status.",
    })),

  logCommunicationDraft: ({ appointmentId, channel, subject, bodyPreview }) => {
    const { activeAdvisorId, appointments } = get();
    const appt = appointments.find(
      (a) => a.appointmentId === appointmentId && a.advisorId === activeAdvisorId,
    );
    if (!appt) {
      const msg = "Select a valid appointment owned by the active advisor.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }

    const entry: AdvisorCommunicationEntry = {
      communicationId: `syn-comm-${Date.now()}`,
      appointmentId: appt.appointmentId,
      customerId: appt.customerId,
      customerDisplayName: appt.customerDisplayName,
      advisorId: activeAdvisorId,
      channel,
      direction: "advisor_to_customer",
      subject,
      bodyPreview,
      deliveryState:
        channel === "whatsapp" || channel === "sms"
          ? "provider_unavailable_pending_stage_9"
          : "local_preview_draft_only",
      createdAt: "2026-12-13T12:15:00+05:30",
    };

    set((state) => ({
      communications: [entry, ...state.communications],
      lastError: null,
      lastActionNotice:
        channel === "whatsapp" || channel === "sms"
          ? "Draft logged locally; external WhatsApp/SMS delivery awaits Stage 9 n8n & provider verification."
          : "Draft logged in session history (not transmitted externally in Local Preview).",
    }));
    return { ok: true };
  },

  updateAssistanceStage: (assistanceId, nextStage) =>
    set((state) => ({
      assistanceItems: state.assistanceItems.map((item) =>
        item.assistanceId === assistanceId && item.advisorId === state.activeAdvisorId
          ? { ...item, stageLabel: nextStage, updatedAt: "2026-12-13T12:20:00+05:30" }
          : item,
      ),
      lastError: null,
      lastActionNotice: `Updated guidance checkpoint to "${nextStage}" (Local Preview).`,
    })),

  markNotificationRead: (notificationId) =>
    set((state) => ({
      notifications: state.notifications.map((n) =>
        n.notificationId === notificationId ? { ...n, read: true } : n,
      ),
    })),

  markAllNotificationsRead: () =>
    set((state) => ({
      notifications: state.notifications.map((n) =>
        n.advisorId === state.activeAdvisorId ? { ...n, read: true } : n,
      ),
      lastActionNotice: "All advisor notifications marked read.",
    })),

  sendAdvisorAiMessage: (prompt, inputMode = "text") => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      return { ok: false, error: "Enter a consultation preparation question." };
    }
    try {
      const { activeAdvisorId, appointments, selectedCustomerBriefApptId, followUps } = get();
      const targetAppt =
        appointments.find(
          (a) => a.appointmentId === selectedCustomerBriefApptId && a.advisorId === activeAdvisorId,
        ) ?? null;
      const brief = targetAppt
        ? projectBriefForAdvisorAppointment(targetAppt, activeAdvisorId)
        : null;
      const relatedFollowUps = targetAppt
        ? followUps.filter((f) => f.appointmentId === targetAppt.appointmentId).length
        : 0;

      const userMsg: AdvisorAiMessage = {
        messageId: `syn-user-${Date.now()}`,
        role: "user",
        content: trimmed,
        scopedAppointmentId: targetAppt?.appointmentId ?? null,
        createdAt: new Date().toISOString(),
        inputMode,
        dataOrigin: "simulated_local_preview",
      };

      const reply = generateAdvisorAiReply({
        prompt: trimmed,
        brief,
        followUpsCount: relatedFollowUps,
        serviceMode: getServiceMode(),
      });

      set((state) => ({
        aiMessages: [...state.aiMessages, userMsg, reply],
        lastError: null,
      }));
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Advisor AI failed.";
      set({ lastError: msg });
      return { ok: false, error: msg };
    }
  },

  appendLiveAdvisorAiTurn: (params) =>
    set((state) => {
      const rawProv = String(params.providerUsed ?? "").trim().toLowerCase();
      let resolvedOrigin: AdvisorAiMessage["dataOrigin"] = "unknown_provider";
      if (rawProv.startsWith("gemini:")) {
        resolvedOrigin = "live_verified_llm";
      } else if (rawProv === "guardrail" || rawProv.includes("injection_guard")) {
        resolvedOrigin = "guardrail";
      } else if (
        rawProv.includes("deterministic") ||
        rawProv.includes("fallback") ||
        rawProv === "multilingual_language_resolver"
      ) {
        resolvedOrigin = "deterministic_grounded_fallback";
      }
      const userMsg: AdvisorAiMessage = {
        messageId: `live-adv-u-${Date.now()}`,
        role: "user",
        content: params.prompt.trim(),
        scopedAppointmentId: params.scopedAppointmentId,
        createdAt: new Date().toISOString(),
        inputMode: params.inputMode,
        dataOrigin: resolvedOrigin,
      };
      const assistantMsg: AdvisorAiMessage = {
        messageId: `live-adv-a-${Date.now() + 1}`,
        role: "assistant",
        content: params.assistantReply,
        scopedAppointmentId: params.scopedAppointmentId,
        createdAt: new Date().toISOString(),
        inputMode: params.inputMode,
        dataOrigin: resolvedOrigin,
      };
      return {
        aiMessages: [...state.aiMessages, userMsg, assistantMsg],
        lastError: null,
      };
    }),

  recordVoiceSession: (params) =>
    set((state) => ({
      voiceLogs: [
        {
          sessionId: `syn-voice-${Date.now()}`,
          transcript: params.transcript,
          assistantSummary: params.assistantSummary,
          scopedCustomerLabel: params.scopedCustomerLabel,
          startedAt: new Date().toISOString(),
          mode: params.mode,
        },
        ...state.voiceLogs,
      ],
      lastActionNotice: "Advisor voice briefing logged to isolated session log.",
    })),

  updateAdvisorSettings: (params) =>
    set({
      defaultDurationMinutes: params.defaultDurationMinutes,
      defaultMeetingMode: params.defaultMeetingMode,
      notifyEmailEnquiry: params.notifyEmailEnquiry,
      notifyInAppReminder: params.notifyInAppReminder,
      notifyWhatsappReminder: false, // Locked in Local Preview pending Stage 9 provider verification
      lastError: null,
      lastActionNotice: "Advisor workspace preferences saved for this session.",
    }),

  setLiveSession: (session) => {
    set({
      liveSessionRole: session?.role === "ops" ? null : (session?.role ?? null),
      liveAdvisorId: session?.userId ?? null,
    });
    if (session && (session.role === "advisor" || session.role === "admin")) {
      void get().hydrateLiveAdvisorData();
    }
  },

  hydrateLiveAdvisorData: async () => {
    if (getServiceMode() !== "live") return;
    try {
      const baseUrl = getLiveApiBaseUrl();
      const [meData, rows, liveNotifs] = await Promise.all([
        apiFetchJson<{
          profile?: Record<string, unknown> | null;
          slots?: Array<Record<string, unknown>>;
          appointments?: Array<Record<string, unknown>>;
          follow_ups?: Array<Record<string, unknown>>;
        }>({ baseUrl }, "/api/v1/advisor/me", { method: "GET" }).catch(() => null),
        apiFetchJson<Array<Record<string, unknown>>>(
          { baseUrl },
          "/api/v1/advisor/appointments",
          { method: "GET" },
        ).catch(() => null),
        apiFetchJson<Array<Record<string, unknown>>>({ baseUrl }, "/api/v1/notifications", {
          method: "GET",
        }).catch(() => null),
      ]);

      const sourceAppts = meData?.appointments ?? rows ?? [];
      set((state) => {
        const liveProfile = meData?.profile;
        const resolvedAdvId = liveProfile
          ? String(liveProfile.id ?? liveProfile.advisor_code ?? state.liveAdvisorId ?? state.activeAdvisorId)
          : (state.liveAdvisorId ?? state.activeAdvisorId);

        const nextProfiles = { ...state.advisorProfilesById };
        if (liveProfile) {
          const openSlotsCount = (meData?.slots ?? []).filter((s) => !s.is_booked).length;
          nextProfiles[resolvedAdvId] = {
            advisorId: resolvedAdvId,
            fullName: String(liveProfile.full_name ?? "Verified NaviSuRe Advisor"),
            verificationStatus:
              liveProfile.verification_stage === "verified" ? "verified" : "pending_verification",
            specializations: Array.isArray(liveProfile.specializations)
              ? (liveProfile.specializations as AdvisorPortalProfile["specializations"])
              : ["pure_term"],
            languages: Array.isArray(liveProfile.languages)
              ? (liveProfile.languages as AdvisorPortalProfile["languages"])
              : ["en"],
            yearsExperience: Number(liveProfile.years_experience ?? 0),
            isSyntheticFixture: Boolean(liveProfile.is_synthetic_fixture),
            dataOrigin: liveProfile.is_synthetic_fixture ? "synthetic_demo" : "live_verified",
            cityRegion: String(liveProfile.city_region ?? "India"),
            guidanceApproach: String(liveProfile.guidance_approach ?? ""),
            syntheticBio: "",
            verificationStage: String(
              liveProfile.verification_stage ?? "pending_admin_review",
            ) as AdvisorPortalProfile["verificationStage"],
            credentialReference: String(liveProfile.credential_reference ?? ""),
            contactEmail: String(liveProfile.contact_email ?? ""),
            availabilitySummaryNote: `${openSlotsCount} open IST slot(s) configured`,
          };
        }

        const nextSlots = { ...state.slotsByAdvisor };
        if (meData && Array.isArray(meData.slots)) {
          nextSlots[resolvedAdvId] = meData.slots.map((s) => ({
            slotId: String(s.id ?? s.slot_code ?? ""),
            advisorId: resolvedAdvId,
            startsAt: String(s.starts_at ?? ""),
            endsAt: String(s.ends_at ?? ""),
            isBooked: Boolean(s.is_booked ?? false),
          }));
        }

        const mappedAppointments: AdvisorAppointmentViewItem[] = sourceAppts.map((r) => {
          const rawStatus = String(r.status ?? "requested");
          return {
            appointmentId: String(r.id ?? r.appointment_id ?? ""),
            customerId: String(r.customer_user_id ?? "live-cust"),
            customerDisplayName: String(r.customer_alias ?? "Authenticated Customer"),
            advisorId: resolvedAdvId,
            advisorName: liveProfile
              ? String(liveProfile.full_name ?? "Verified Advisor")
              : "Verified NaviSuRe Advisor",
            slotId: String(r.slot_id ?? ""),
            startsAt: String(r.starts_at ?? r.scheduled_start_at ?? new Date().toISOString()),
            endsAt: String(r.ends_at ?? r.scheduled_end_at ?? new Date().toISOString()),
            topic: String(r.topic ?? "Live Consultation Request"),
            meetingMode: String(r.meeting_mode ?? "video_preview") as AdvisorAppointmentViewItem["meetingMode"],
            preferredLanguage: String(r.preferred_language ?? "en"),
            sharedContextSummary: "Verified consent scope stored in PostgreSQL.",
            reminderEnabled: true,
            status: (["requested", "confirmed", "rescheduled", "cancelled", "completed"].includes(
              rawStatus,
            )
              ? rawStatus
              : "requested") as AdvisorAppointmentViewItem["status"],
            connectionStatus:
              rawStatus === "confirmed" ? "connection_confirmed" : "request_submitted",
            relationshipStage:
              rawStatus === "confirmed" ? "active_relationship" : "awaiting_advisor_review",
            customerNotes: "",
            lastEventSummary: `Synchronized from FastAPI (${rawStatus}).`,
            fromCustomerSession: false,
            sharingPreferences: {
              shareFinancialGapSummary: Boolean(r.share_financial_gap_summary ?? r.share_gap ?? false),
              sharePreferredHorizonAndDependents: Boolean(
                r.share_horizon_and_dependents ?? r.share_horizon ?? false,
              ),
              shareShortlistedPlans: Boolean(r.share_shortlisted_plans ?? r.share_shortlist ?? false),
            },
            dataOrigin: "live_verified",
          };
        });

        const mappedFollowUps: AdvisorFollowUpRecord[] =
          meData && Array.isArray(meData.follow_ups)
            ? meData.follow_ups.map((f) => ({
                followUpId: String(f.id ?? f.follow_up_code ?? ""),
                appointmentId: String(f.appointment_id ?? ""),
                customerId: "live-cust",
                customerDisplayName: "Authenticated Customer",
                advisorId: resolvedAdvId,
                dueAt: String(f.due_at ?? new Date().toISOString()),
                priority: "medium",
                status:
                  String(f.delivery_status ?? "") === "completed" ? "completed" : "open",
                consultationOutcome: String(
                  f.consultation_outcome ?? "guidance_completed",
                ) as AdvisorFollowUpRecord["consultationOutcome"],
                summaryText: String(f.summary_text ?? ""),
                recommendedCustomerAction: String(f.recommended_customer_action ?? ""),
                privateInternalNote: "",
                customerVisibleDraft: String(f.summary_text ?? ""),
                shareFollowUpWithCustomer: Boolean(f.share_follow_up_with_customer),
                deliveryStatus: (String(
                  f.delivery_status ?? "private_note_only",
                ) === "queued_live_outbox"
                  ? "draft_not_sent_local_preview"
                  : "private_note_only") as AdvisorFollowUpRecord["deliveryStatus"],
                createdAt: String(f.created_at ?? new Date().toISOString()),
                updatedAt: String(f.created_at ?? new Date().toISOString()),
              }))
            : state.followUps;

        const mappedNotifs: AdvisorNotificationItem[] =
          liveNotifs !== null
            ? liveNotifs.map((n) => ({
                notificationId: String(n.id ?? ""),
                advisorId: resolvedAdvId,
                title: String(n.title ?? "Platform Notification"),
                detail: String(n.summary ?? n.body ?? ""),
                createdAt: String(n.created_at ?? new Date().toISOString()),
                read: Boolean(n.is_read ?? false),
                category: "appointment" as const,
                deepLinkHref: "/advisor/appointments",
              }))
            : state.notifications;

        const missingFeeds = [
          meData === null ? "advisor_profile" : null,
          rows === null ? "appointments" : null,
          liveNotifs === null ? "notifications" : null,
        ].filter((v): v is string => v !== null);
        const allFailed = missingFeeds.length === 3;
        return {
          activeAdvisorId: resolvedAdvId,
          advisorProfilesById: nextProfiles,
          slotsByAdvisor: nextSlots,
          appointments: mappedAppointments,
          followUps: mappedFollowUps,
          notifications: mappedNotifs,
          lastError: allFailed
            ? "Unable to synchronize live advisor workspace from FastAPI (all feeds failed)."
            : null,
          lastActionNotice: allFailed
            ? null
            : missingFeeds.length > 0
              ? `Partially synchronized live advisor workspace (unavailable: ${missingFeeds.join(", ")}).`
              : "Synchronized live advisor workspace from FastAPI.",
        };
      });
    } catch {
      set({
        lastError: "Unable to synchronize live advisor workspace from FastAPI. Showing no synthetic fallback data.",
        lastActionNotice: null,
      });
    }
  },

  resetPortalPreviewState: () => {
    const live = getServiceMode() === "live";
    set({
      personaMode: "verified_advisor",
      activeAdvisorId: live ? "" : VERIFIED_DEMO_ADVISOR_ID,
      advisorProfilesById: live ? {} : buildInitialAdvisorProfiles(),
      onboardingDraftsById: live ? {} : buildInitialOnboardingDrafts(),
      slotsByAdvisor: live ? {} : generateInitialSyntheticSlots(),
      appointments: live ? [] : buildInitialAdvisorAppointments([], VERIFIED_DEMO_ADVISOR_ID),
      followUps: live ? [] : [...SYNTHETIC_ADVISOR_FOLLOW_UPS],
      communications: live ? [] : [...SYNTHETIC_ADVISOR_COMMUNICATIONS],
      assistanceItems: live ? [] : [...SYNTHETIC_APPLICATION_ASSISTANCE],
      notifications: live ? [] : [...SYNTHETIC_ADVISOR_NOTIFICATIONS],
      selectedCustomerBriefApptId: live ? null : "syn-adv-appt-101",
      simulateNext409Conflict: false,
      lastError: null,
      lastActionNotice: null,
    });
  },
}));
