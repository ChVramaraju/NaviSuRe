"use client";

import { ApiConflictError, apiFetchJson } from "@navisure/api-client";
import { create } from "zustand";
import type { AvailabilitySlot } from "@navisure/shared-types";
import { useNotificationStore } from "@/features/notifications/store/useNotificationStore";
import { getLiveApiBaseUrl } from "@/services/live-adapter";
import { getServiceMode } from "@/services/service-provider";
import type {
  AdvisorConnectionStatus,
  AdvisorDirectoryFilterState,
  AdvisorSharingPreference,
  AppointmentMeetingMode,
  CustomerAppointmentItem,
  EnrichedAdvisorProfile,
} from "../model/advisorConnectionTypes";
import {
  advisorConnectionService,
  buildEnrichedSyntheticAdvisors,
  generateInitialSyntheticSlots,
  type AdvisorAdapterOptions,
} from "../services/advisorConnectionAdapter";

interface AdvisorConnectionState {
  slotsByAdvisor: Record<string, AvailabilitySlot[]>;
  advisors: EnrichedAdvisorProfile[];
  filters: AdvisorDirectoryFilterState;
  appointments: CustomerAppointmentItem[];
  loading: boolean;
  bookingBusy: boolean;
  conflictAlert: string | null;
  lastError: string | null;
  lastBookingNotice: string | null;

  setFilters: (patch: Partial<AdvisorDirectoryFilterState>) => void;
  resetFilters: () => void;
  hydrateLiveAdvisorConnection: () => Promise<void>;
  refreshSlotsForAdvisor: (advisorId: string) => void;
  clearAlerts: () => void;

  bookAppointment: (params: {
    advisorId: string;
    slotId: string;
    topic: string;
    preferredLanguage: string;
    meetingMode: AppointmentMeetingMode;
    customerNotes: string;
    sharingPreferences: AdvisorSharingPreference;
    sharedContextSummary: string;
    requestModeOnly?: boolean;
    simulateConflict409?: boolean;
    options: AdvisorAdapterOptions;
  }) => Promise<CustomerAppointmentItem | null>;

  rescheduleAppointment: (params: {
    appointmentId: string;
    newSlotId: string;
    simulateConflict409?: boolean;
    options: AdvisorAdapterOptions;
  }) => Promise<boolean>;

  cancelAppointment: (params: {
    appointmentId: string;
    reason: string;
  }) => void;

  updateAppointmentFollowUp: (params: {
    appointmentId: string;
    followUpNote?: string;
    reminderEnabled?: boolean;
    simulateConnectionStatus?: AdvisorConnectionStatus;
  }) => void;

  resetAdvisorConnection: () => void;
}

const DEFAULT_FILTERS: AdvisorDirectoryFilterState = {
  query: "",
  specialization: "",
  language: "",
  verifiedOnly: false,
  availableOnly: false,
};

const isInitialLive = getServiceMode() === "live";
const initialSlots = isInitialLive ? {} : generateInitialSyntheticSlots();
const initialAdvisors = isInitialLive ? [] : buildEnrichedSyntheticAdvisors(initialSlots);

export const useAdvisorConnectionStore = create<AdvisorConnectionState>((set, get) => ({
  slotsByAdvisor: initialSlots,
  advisors: initialAdvisors,
  filters: { ...DEFAULT_FILTERS },
  appointments: [],
  loading: false,
  bookingBusy: false,
  conflictAlert: null,
  lastError: null,
  lastBookingNotice: null,

  setFilters: (patch) =>
    set((state) => ({ filters: { ...state.filters, ...patch } })),

  resetFilters: () => set({ filters: { ...DEFAULT_FILTERS } }),

  hydrateLiveAdvisorConnection: async () => {
    if (getServiceMode() !== "live") return;
    const baseUrl = getLiveApiBaseUrl();
    set({ loading: true, lastError: null });
    try {
      const [rawAdvisors, rawAppointments] = await Promise.all([
        apiFetchJson<Array<Record<string, unknown>>>({ baseUrl }, "/api/v1/advisors", {
          method: "GET",
        }).catch(() => []),
        apiFetchJson<Array<Record<string, unknown>>>({ baseUrl }, "/api/v1/appointments", {
          method: "GET",
        }).catch(() => []),
      ]);

      const slotsEntries = await Promise.all(
        rawAdvisors
          .filter((a) => String(a.verification_stage ?? "") === "verified")
          .slice(0, 20)
          .map(async (a) => {
            const aid = String(a.id ?? a.advisor_code ?? "");
            const rawSlots = await apiFetchJson<Array<Record<string, unknown>>>(
              { baseUrl },
              `/api/v1/advisors/${encodeURIComponent(aid)}/slots`,
              { method: "GET" },
            ).catch(() => []);
            const mappedSlots: AvailabilitySlot[] = rawSlots.map((s) => ({
              slotId: String(s.id ?? s.slot_code ?? ""),
              advisorId: aid,
              startsAt: String(s.starts_at ?? ""),
              endsAt: String(s.ends_at ?? ""),
              isBooked: Boolean(s.is_booked ?? false),
            }));
            return [aid, mappedSlots] as const;
          }),
      );
      const nextSlotsMap: Record<string, AvailabilitySlot[]> = Object.fromEntries(slotsEntries);

      const mappedAdvisors: EnrichedAdvisorProfile[] = rawAdvisors.map((a) => {
        const aid = String(a.id ?? a.advisor_code ?? "");
        const stage = String(a.verification_stage ?? "pending_verification");
        const slots = nextSlotsMap[aid] ?? [];
        const openCount = slots.filter((s) => !s.isBooked).length;
        return {
          advisorId: aid,
          fullName: String(a.full_name ?? "Advisor"),
          verificationStatus:
            stage === "verified"
              ? "verified"
              : stage === "suspended" || stage === "rejected"
                ? "suspended"
                : "pending_verification",
          specializations: Array.isArray(a.specializations)
            ? (a.specializations as EnrichedAdvisorProfile["specializations"])
            : ["pure_term"],
          languages: Array.isArray(a.languages)
            ? (a.languages as EnrichedAdvisorProfile["languages"])
            : ["en"],
          yearsExperience: Number(a.years_experience ?? 0),
          isSyntheticFixture: Boolean(a.is_synthetic_fixture),
          dataOrigin: a.is_synthetic_fixture ? "synthetic_demo" : "live_verified",
          cityRegion: String(a.city_region ?? "India"),
          availableSlotCount: stage === "verified" ? openCount : 0,
          guidanceApproach: String(a.guidance_approach ?? ""),
          syntheticBio: String(a.synthetic_bio ?? ""),
        };
      });

      const mappedAppointments: CustomerAppointmentItem[] = rawAppointments.map((r) => {
        const rawStatus = String(r.status ?? "requested");
        const status: CustomerAppointmentItem["status"] =
          rawStatus === "confirmed" ||
          rawStatus === "rescheduled" ||
          rawStatus === "cancelled" ||
          rawStatus === "completed"
            ? rawStatus
            : "requested";
        return {
          appointmentId: String(r.id ?? r.appointment_code ?? ""),
          customerId: String(r.customer_user_id ?? "live-customer"),
          advisorId: String(r.advisor_id ?? ""),
          advisorName: String(r.advisor_name ?? "Verified Advisor"),
          slotId: String(r.slot_id ?? ""),
          startsAt: String(r.starts_at ?? new Date().toISOString()),
          endsAt: String(r.ends_at ?? new Date().toISOString()),
          status,
          topic: String(r.topic ?? "Life protection planning session"),
          preferredLanguage: String(r.preferred_language ?? "en"),
          meetingMode: (String(r.meeting_mode ?? "video_preview") as AppointmentMeetingMode),
          customerNotes: String(r.customer_notes ?? ""),
          sharingPreferences: {
            shareFinancialGapSummary: Boolean(r.share_financial_gap_summary),
            sharePreferredHorizonAndDependents: Boolean(r.share_horizon_and_dependents),
            shareShortlistedPlans: Boolean(r.share_shortlisted_plans),
          },
          sharedContextSummary: "Verified consent scope stored in PostgreSQL.",
          connectionStatus: String(
            r.connection_status ?? "request_submitted",
          ) as AdvisorConnectionStatus,
          cancellationReason: r.cancellation_reason ? String(r.cancellation_reason) : undefined,
          reminderEnabled: true,
          dataOrigin: "live_verified",
        };
      });

      set({
        advisors: mappedAdvisors,
        slotsByAdvisor: nextSlotsMap,
        appointments: mappedAppointments,
        loading: false,
      });
    } catch (err) {
      set({
        loading: false,
        lastError: err instanceof Error ? err.message : "Failed to load live advisor directory.",
      });
    }
  },

  clearAlerts: () => set({ conflictAlert: null, lastError: null, lastBookingNotice: null }),

  refreshSlotsForAdvisor: (advisorId) =>
    set((state) => {
      const existing = state.slotsByAdvisor[advisorId] ?? [];
      const fallbackFresh: AvailabilitySlot = {
        slotId: `${advisorId}-refreshed-${Date.now()}`,
        advisorId,
        startsAt: "2026-12-17T14:00:00+05:30",
        endsAt: "2026-12-17T14:30:00+05:30",
        isBooked: false,
      };
      const nextSlots = [...existing.map((s) => ({ ...s })), fallbackFresh];
      const nextMap = { ...state.slotsByAdvisor, [advisorId]: nextSlots };
      return {
        slotsByAdvisor: nextMap,
        advisors: buildEnrichedSyntheticAdvisors(nextMap),
      };
    }),

  bookAppointment: async (params) => {
    set({ bookingBusy: true, conflictAlert: null, lastError: null, lastBookingNotice: null });

    const advisor = get().advisors.find((a) => a.advisorId === params.advisorId);
    if (!advisor || advisor.verificationStatus !== "verified") {
      set({
        bookingBusy: false,
        lastError: "Only verified advisors can accept appointment slots.",
      });
      return null;
    }

    const advisorSlots = get().slotsByAdvisor[params.advisorId] ?? [];
    const targetSlot = advisorSlots.find((s) => s.slotId === params.slotId);

    try {
      const res = await advisorConnectionService.requestBookingSlot({
        advisorId: params.advisorId,
        slotId: params.slotId,
        notes: params.customerNotes,
        slotRecord: targetSlot,
        simulateConflict409: params.simulateConflict409,
        options: params.options,
      });

      const created: CustomerAppointmentItem = {
        appointmentId: `loc-appt-${Date.now()}`,
        customerId: "syn-profile-001",
        advisorId: advisor.advisorId,
        advisorName: advisor.fullName,
        slotId: targetSlot!.slotId,
        startsAt: targetSlot!.startsAt,
        endsAt: targetSlot!.endsAt,
        status: params.requestModeOnly ? "requested" : "confirmed",
        connectionStatus: params.requestModeOnly ? "awaiting_advisor_response" : "connection_confirmed",
        topic: params.topic,
        preferredLanguage: params.preferredLanguage,
        meetingMode: params.meetingMode,
        customerNotes: params.customerNotes.trim(),
        sharedContextSummary: params.sharedContextSummary,
        sharingPreferences: params.sharingPreferences,
        reminderEnabled: true,
        dataOrigin: res.dataOrigin,
      };

      const nextAdvisorSlots = advisorSlots.map((s) =>
        s.slotId === params.slotId ? { ...s, isBooked: true } : s,
      );
      const nextMap = { ...get().slotsByAdvisor, [advisor.advisorId]: nextAdvisorSlots };

      set((state) => ({
        appointments: [created, ...state.appointments],
        slotsByAdvisor: nextMap,
        advisors: buildEnrichedSyntheticAdvisors(nextMap),
        bookingBusy: false,
        lastBookingNotice: params.requestModeOnly
          ? `Advisor connection request submitted cleanly for ${advisor.fullName} (Local Preview).`
          : `Appointment confirmed in Local Preview with ${advisor.fullName}.`,
      }));

      useNotificationStore.getState().pushNotification({
        category: "appointment",
        title: params.requestModeOnly
          ? `Advisor Request Sent: ${advisor.fullName}`
          : `Appointment Confirmed: ${advisor.fullName}`,
        summary: `${params.topic} · ${new Date(targetSlot!.startsAt).toLocaleString("en-IN")} IST (Local Preview).`,
        deepLinkHref: "/appointments",
        deepLinkLabel: "View Appointment",
      });

      return created;
    } catch (err) {
      if (err instanceof ApiConflictError) {
        // Mark the contested slot unavailable & auto-refresh open slot list
        const updatedSlots = advisorSlots.map((s) =>
          s.slotId === params.slotId ? { ...s, isBooked: true } : s,
        );
        const freshSlot: AvailabilitySlot = {
          slotId: `${advisor.advisorId}-alt-${Date.now().toString().slice(-4)}`,
          advisorId: advisor.advisorId,
          startsAt: "2026-12-18T11:00:00+05:30",
          endsAt: "2026-12-18T11:30:00+05:30",
          isBooked: false,
        };
        const nextMap = {
          ...get().slotsByAdvisor,
          [advisor.advisorId]: [...updatedSlots, freshSlot],
        };
        set({
          slotsByAdvisor: nextMap,
          advisors: buildEnrichedSyntheticAdvisors(nextMap),
          bookingBusy: false,
          conflictAlert: err.message,
        });
        useNotificationStore.getState().pushNotification({
          category: "appointment",
          title: "Slot Unavailable (409 Conflict Resolved)",
          summary: `Refreshed open IST slots for ${advisor.fullName} after a slot conflict.`,
          deepLinkHref: "/advisors",
          deepLinkLabel: "Select Updated Slot",
          isCriticalSecurityOrConsent: true,
        });
        return null;
      }

      set({
        bookingBusy: false,
        lastError: err instanceof Error ? err.message : "Booking failed.",
      });
      return null;
    }
  },

  rescheduleAppointment: async (params) => {
    set({ bookingBusy: true, conflictAlert: null, lastError: null, lastBookingNotice: null });
    const existing = get().appointments.find((a) => a.appointmentId === params.appointmentId);
    if (!existing) {
      set({ bookingBusy: false, lastError: "Appointment record not found." });
      return false;
    }

    const advisorSlots = get().slotsByAdvisor[existing.advisorId] ?? [];
    const targetSlot = advisorSlots.find((s) => s.slotId === params.newSlotId);

    try {
      await advisorConnectionService.rescheduleSlot({
        appointmentId: params.appointmentId,
        newSlotId: params.newSlotId,
        options: params.options,
      });
      if (params.options.serviceMode === "live") {
        await get().hydrateLiveAdvisorConnection();
        set({
          bookingBusy: false,
          lastBookingNotice: "Appointment rescheduled in PostgreSQL.",
        });
        return true;
      }

      const nextSlots = advisorSlots.map((s) => {
        if (s.slotId === existing.slotId) return { ...s, isBooked: false };
        if (s.slotId === params.newSlotId) return { ...s, isBooked: true };
        return s;
      });
      const nextMap = { ...get().slotsByAdvisor, [existing.advisorId]: nextSlots };

      set((state) => ({
        appointments: state.appointments.map((appt) =>
          appt.appointmentId === existing.appointmentId
            ? {
                ...appt,
                slotId: targetSlot!.slotId,
                startsAt: targetSlot!.startsAt,
                endsAt: targetSlot!.endsAt,
                status: "rescheduled",
                connectionStatus: "connection_confirmed",
              }
            : appt,
        ),
        slotsByAdvisor: nextMap,
        advisors: buildEnrichedSyntheticAdvisors(nextMap),
        bookingBusy: false,
        lastBookingNotice: `Appointment rescheduled to ${new Date(targetSlot!.startsAt).toLocaleString("en-IN")} IST (Local Preview).`,
      }));

      useNotificationStore.getState().pushNotification({
        category: "appointment",
        title: `Appointment Rescheduled: ${existing.advisorName}`,
        summary: `Updated IST slot: ${new Date(targetSlot!.startsAt).toLocaleString("en-IN")}.`,
        deepLinkHref: "/appointments",
        deepLinkLabel: "View Appointment",
      });
      return true;
    } catch (err) {
      if (err instanceof ApiConflictError) {
        const refreshed = advisorSlots.map((s) =>
          s.slotId === params.newSlotId ? { ...s, isBooked: true } : s,
        );
        const freshAlt: AvailabilitySlot = {
          slotId: `${existing.advisorId}-resched-${Date.now().toString().slice(-4)}`,
          advisorId: existing.advisorId,
          startsAt: "2026-12-18T16:30:00+05:30",
          endsAt: "2026-12-18T17:00:00+05:30",
          isBooked: false,
        };
        const nextMap = { ...get().slotsByAdvisor, [existing.advisorId]: [...refreshed, freshAlt] };
        set({
          slotsByAdvisor: nextMap,
          advisors: buildEnrichedSyntheticAdvisors(nextMap),
          bookingBusy: false,
          conflictAlert: err.message,
        });
        return false;
      }

      set({
        bookingBusy: false,
        lastError: err instanceof Error ? err.message : "Reschedule failed.",
      });
      return false;
    }
  },

  cancelAppointment: ({ appointmentId, reason }) => {
    const target = get().appointments.find((a) => a.appointmentId === appointmentId);
    if (!target) return;

    const serviceMode = getServiceMode();
    if (serviceMode === "live") {
      void advisorConnectionService
        .cancelBooking({
          appointmentId,
          reason,
          options: { serviceMode: "live", liveApiBaseUrl: getLiveApiBaseUrl() },
        })
        .then(async () => {
          await get().hydrateLiveAdvisorConnection();
          set({ lastBookingNotice: `Cancelled appointment with ${target.advisorName}; slot released.` });
        })
        .catch((err) => {
          set({ lastError: err instanceof Error ? err.message : "Cancellation failed." });
        });
      return;
    }

    const advisorSlots = get().slotsByAdvisor[target.advisorId] ?? [];
    const nextSlots = advisorSlots.map((s) =>
      s.slotId === target.slotId ? { ...s, isBooked: false } : s,
    );
    const nextMap = { ...get().slotsByAdvisor, [target.advisorId]: nextSlots };

    set((state) => ({
      appointments: state.appointments.map((appt) =>
        appt.appointmentId === appointmentId
          ? {
              ...appt,
              status: "cancelled",
              connectionStatus: "customer_cancelled",
              cancellationReason: reason.trim() || "Cancelled by customer in Local Preview",
            }
          : appt,
      ),
      slotsByAdvisor: nextMap,
      advisors: buildEnrichedSyntheticAdvisors(nextMap),
      lastBookingNotice: `Cancelled appointment with ${target.advisorName}; slot released.`,
    }));

    useNotificationStore.getState().pushNotification({
      category: "appointment",
      title: `Appointment Cancelled: ${target.advisorName}`,
      summary: `Reason logged: ${reason.trim() || "Customer cancelled"}. Slot released in preview.`,
      deepLinkHref: "/appointments",
      deepLinkLabel: "View History",
    });
  },

  updateAppointmentFollowUp: ({
    appointmentId,
    followUpNote,
    reminderEnabled,
    simulateConnectionStatus,
  }) =>
    set((state) => ({
      appointments: state.appointments.map((appt) => {
        if (appt.appointmentId !== appointmentId) return appt;
        const nextStatus =
          simulateConnectionStatus === "completed"
            ? "completed"
            : simulateConnectionStatus === "advisor_declined" ||
                simulateConnectionStatus === "customer_cancelled"
              ? "cancelled"
              : appt.status;
        return {
          ...appt,
          status: nextStatus,
          followUpNote: typeof followUpNote === "string" ? followUpNote : appt.followUpNote,
          reminderEnabled:
            typeof reminderEnabled === "boolean" ? reminderEnabled : appt.reminderEnabled,
          connectionStatus: simulateConnectionStatus ?? appt.connectionStatus,
        };
      }),
    })),

  resetAdvisorConnection: () => {
    const freshSlots = generateInitialSyntheticSlots();
    set({
      slotsByAdvisor: freshSlots,
      advisors: buildEnrichedSyntheticAdvisors(freshSlots),
      filters: { ...DEFAULT_FILTERS },
      appointments: [],
      loading: false,
      bookingBusy: false,
      conflictAlert: null,
      lastError: null,
      lastBookingNotice: null,
    });
  },
}));
