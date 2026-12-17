import { ApiConflictError, apiFetchJson } from "@navisure/api-client";
import { bookingRequestSchema } from "@navisure/shared-schemas";
import type { AvailabilitySlot } from "@navisure/shared-types";
import { resolveConfiguredLiveApiBaseUrl } from "@/services/live-adapter";
import { MOCK_ADVISOR_SLOTS, SYNTHETIC_ADVISORS } from "@/services/mock-data";
import type {
  AdvisorMatchReason,
  EnrichedAdvisorProfile,
} from "../model/advisorConnectionTypes";

const SYNTHETIC_CITIES = [
  "Bengaluru",
  "Mumbai",
  "Hyderabad",
  "Chennai",
  "Pune",
  "Delhi NCR",
] as const;

export const CONSULTATION_TOPICS = [
  "Pure Term Protection & Gap Review",
  "Family Goals, Loans & Affordability Check",
  "Existing Employer Group Cover & PolicyLens Clarification",
  "Plan Comparison Walkthrough",
] as const;

export interface AdvisorAdapterOptions {
  serviceMode: "mock" | "live";
  liveApiBaseUrl?: string;
}

export function buildEnrichedSyntheticAdvisors(
  slotsByAdvisor: Record<string, AvailabilitySlot[]>,
): EnrichedAdvisorProfile[] {
  return SYNTHETIC_ADVISORS.map((adv, idx) => {
    const cityRegion = SYNTHETIC_CITIES[idx % SYNTHETIC_CITIES.length]!;
    const slots = slotsByAdvisor[adv.advisorId] ?? [];
    const openCount = slots.filter((s) => !s.isBooked).length;

    return {
      ...adv,
      cityRegion,
      availableSlotCount: adv.verificationStatus === "verified" ? openCount : 0,
      guidanceApproach:
        idx % 2 === 0
          ? "Prioritizes transparent Needs Approach sizing before discussing rider or tenure structure."
          : "Reviews existing loans, employer group portability gaps, and PolicyLens disclosures methodically.",
      syntheticBio: `Synthetic Hackathon Advisor Fixture (${cityRegion}). Demonstrates human-in-the-loop consultation scheduling with ${adv.yearsExperience} simulated years across ${adv.specializations.join(" & ")}. Never a real licensed advisor.`,
    };
  });
}

export function generateInitialSyntheticSlots(): Record<string, AvailabilitySlot[]> {
  const map: Record<string, AvailabilitySlot[]> = {};
  const dates = ["2026-12-14", "2026-12-15", "2026-12-16"];

  for (const adv of SYNTHETIC_ADVISORS) {
    if (adv.advisorId === "syn-adv-01") {
      // Preserve existing MOCK_ADVISOR_SLOTS (syn-slot-01 open, syn-slot-02 booked!) + 1 extra IST slot
      map[adv.advisorId] = [
        ...MOCK_ADVISOR_SLOTS.map((s) => ({ ...s })),
        {
          slotId: "syn-slot-03",
          advisorId: adv.advisorId,
          startsAt: "2026-12-15T15:00:00+05:30",
          endsAt: "2026-12-15T15:30:00+05:30",
          isBooked: false,
        },
      ];
      continue;
    }

    if (adv.verificationStatus !== "verified") {
      map[adv.advisorId] = [];
      continue;
    }

    const idx = Number.parseInt(adv.advisorId.replace("syn-adv-", ""), 10) || 1;
    const dayA = dates[idx % dates.length]!;
    const dayB = dates[(idx + 1) % dates.length]!;

    map[adv.advisorId] = [
      {
        slotId: `${adv.advisorId}-slot-1`,
        advisorId: adv.advisorId,
        startsAt: `${dayA}T10:30:00+05:30`,
        endsAt: `${dayA}T11:00:00+05:30`,
        isBooked: false,
      },
      {
        slotId: `${adv.advisorId}-slot-2`,
        advisorId: adv.advisorId,
        startsAt: `${dayA}T16:00:00+05:30`,
        endsAt: `${dayA}T16:30:00+05:30`,
        isBooked: idx % 3 === 0,
      },
      {
        slotId: `${adv.advisorId}-slot-3`,
        advisorId: adv.advisorId,
        startsAt: `${dayB}T11:30:00+05:30`,
        endsAt: `${dayB}T12:00:00+05:30`,
        isBooked: false,
      },
    ];
  }

  return map;
}

export function computeDeterministicAdvisorMatch(params: {
  advisor: EnrichedAdvisorProfile;
  preferredLanguage: string;
  desiredSpecialization: string;
}): AdvisorMatchReason {
  const reasons: string[] = [];
  let score = 55;

  if (params.advisor.verificationStatus === "verified") {
    score += 20;
    reasons.push("Verified synthetic advisor status");
  } else {
    score -= 30;
    reasons.push("Pending verification (booking disabled until verified)");
  }

  if (
    params.preferredLanguage &&
    params.advisor.languages.includes(params.preferredLanguage as never)
  ) {
    score += 15;
    reasons.push(`Speaks requested language (${params.preferredLanguage.toUpperCase()})`);
  }

  if (
    params.desiredSpecialization &&
    params.advisor.specializations.some((s) =>
      s.toLowerCase().includes(params.desiredSpecialization.toLowerCase()),
    )
  ) {
    score += 10;
    reasons.push(`Covers specialization: ${params.desiredSpecialization}`);
  }

  if (params.advisor.availableSlotCount > 0) {
    reasons.push(`${params.advisor.availableSlotCount} open IST slot(s) currently listed`);
  }

  return {
    score: Math.max(10, Math.min(100, score)),
    reasons,
    isDeterministicLocalMatch: true,
  };
}

export const advisorConnectionService = {
  async requestBookingSlot(params: {
    advisorId: string;
    slotId: string;
    notes?: string;
    slotRecord?: AvailabilitySlot;
    simulateConflict409?: boolean;
    options: AdvisorAdapterOptions;
  }): Promise<{ ok: true; dataOrigin: "mock_adapter" | "live_verified" }> {
    const parsed = bookingRequestSchema.safeParse({
      advisorId: params.advisorId,
      slotId: params.slotId,
      notes: params.notes,
    });
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message ?? "Invalid appointment booking parameters.");
    }

    if (params.options.serviceMode === "live") {
      const baseUrl = resolveConfiguredLiveApiBaseUrl(params.options.liveApiBaseUrl);
      if (!baseUrl) {
        throw new Error(
          "Live Advisor Booking API is not configured. Local simulation is disabled in live mode.",
        );
      }
      await apiFetchJson<{ status?: string }>({ baseUrl }, "/api/v1/appointments", {
        method: "POST",
        body: JSON.stringify(parsed.data),
      });
      return { ok: true, dataOrigin: "live_verified" };
    }

    if (params.simulateConflict409 || !params.slotRecord || params.slotRecord.isBooked) {
      throw new ApiConflictError(
        "HTTP 409 Conflict: Selected slot is no longer available. Open slots have been refreshed automatically.",
      );
    }

    return { ok: true, dataOrigin: "mock_adapter" };
  },

  async rescheduleSlot(params: {
    appointmentId: string;
    newSlotId: string;
    options: AdvisorAdapterOptions;
  }): Promise<{ ok: true; dataOrigin: "mock_adapter" | "live_verified" }> {
    if (params.options.serviceMode === "live") {
      const baseUrl = resolveConfiguredLiveApiBaseUrl(params.options.liveApiBaseUrl);
      await apiFetchJson(
        { baseUrl },
        `/api/v1/appointments/${encodeURIComponent(params.appointmentId)}/reschedule`,
        {
          method: "PATCH",
          body: JSON.stringify({ new_slot_id: params.newSlotId }),
        },
      );
      return { ok: true, dataOrigin: "live_verified" };
    }
    return { ok: true, dataOrigin: "mock_adapter" };
  },

  async cancelBooking(params: {
    appointmentId: string;
    reason?: string;
    options: AdvisorAdapterOptions;
  }): Promise<{ ok: true; dataOrigin: "mock_adapter" | "live_verified" }> {
    if (params.options.serviceMode === "live") {
      const baseUrl = resolveConfiguredLiveApiBaseUrl(params.options.liveApiBaseUrl);
      await apiFetchJson(
        { baseUrl },
        `/api/v1/appointments/${encodeURIComponent(params.appointmentId)}/cancel`,
        {
          method: "POST",
          body: JSON.stringify({ reason: params.reason ?? "Cancelled by customer" }),
        },
      );
      return { ok: true, dataOrigin: "live_verified" };
    }
    return { ok: true, dataOrigin: "mock_adapter" };
  },
};
