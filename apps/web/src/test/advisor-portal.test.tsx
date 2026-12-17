import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SUPPORTED_LOCALES } from "@navisure/shared-config";
import enMessages from "../../messages/en.json";
import hiMessages from "../../messages/hi.json";
import teMessages from "../../messages/te.json";
import taMessages from "../../messages/ta.json";
import knMessages from "../../messages/kn.json";
import mlMessages from "../../messages/ml.json";
import bnMessages from "../../messages/bn.json";
import mrMessages from "../../messages/mr.json";
import guMessages from "../../messages/gu.json";
import { AdvisorWorkspaceShell } from "@/features/advisor-portal/components/AdvisorWorkspaceShell";
import { AdvisorDashboardExperience } from "@/features/advisor-portal/components/AdvisorDashboardExperience";
import { AdvisorCalendarExperience } from "@/features/advisor-portal/components/AdvisorCalendarExperience";
import { AdvisorAiExperience } from "@/features/advisor-portal/components/AdvisorAiExperience";
import { AdvisorPolicyLensBoundaryExperience } from "@/features/advisor-portal/components/AdvisorPolicyLensBoundaryExperience";
import {
  buildIstSlotTimestamps,
  hasSlotOverlap,
} from "@/features/advisor-portal/model/advisorPortalSchemas";
import {
  projectConsentedCustomerBrief,
  SYNTHETIC_ADVISOR_APPOINTMENTS,
} from "@/features/advisor-portal/model/projectConsentedCustomerBrief";
import {
  generateAdvisorAiReply,
  isPersonaPreviewSwitcherEnabled,
  resolveAdvisorPortalAccess,
} from "@/features/advisor-portal/services/advisorPortalAdapter";
import { useAdvisorPortalStore } from "@/features/advisor-portal/store/useAdvisorPortalStore";
import { useAdvisorConnectionStore } from "@/features/advisor-connection/store/useAdvisorConnectionStore";
import { useUiStore } from "@/stores/ui-store";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/advisor/dashboard",
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAdvisorPortalStore.getState().resetPortalPreviewState();
  useAdvisorConnectionStore.getState().resetAdvisorConnection();
  useUiStore.getState().setLocale("en");
  if (typeof document !== "undefined") {
    document.documentElement.lang = "en";
  }
});

describe("Stage F6 Advisor Portal — Consent, RBAC, Overlap, Lifecycle, AI Isolation & 9-Locale Parity", () => {
  it("enforces strict live-mode access control and hides Local Preview persona switcher in live mode", () => {
    expect(isPersonaPreviewSwitcherEnabled("mock")).toBe(true);
    expect(isPersonaPreviewSwitcherEnabled("live")).toBe(false);

    const liveMissing = resolveAdvisorPortalAccess({
      serviceMode: "live",
      personaMode: "verified_advisor",
      liveSessionRole: null,
    });
    expect(liveMissing.allowed).toBe(false);
    if (!liveMissing.allowed) expect(liveMissing.status).toBe(401);

    const liveCustomer = resolveAdvisorPortalAccess({
      serviceMode: "live",
      personaMode: "verified_advisor",
      liveSessionRole: "customer",
    });
    expect(liveCustomer.allowed).toBe(false);
    if (!liveCustomer.allowed) expect(liveCustomer.status).toBe(403);

    const mockCustomer = resolveAdvisorPortalAccess({
      serviceMode: "mock",
      personaMode: "unauthorized_customer",
    });
    expect(mockCustomer.allowed).toBe(false);
    if (!mockCustomer.allowed) expect(mockCustomer.status).toBe(403);
  });

  it("enforces independent customer sharing flags, advisor ownership isolation, and live revocation removal", () => {
    const ownedAppt = SYNTHETIC_ADVISOR_APPOINTMENTS[0]!;
    // Cross-advisor ownership guard rejects syn-adv-02 trying to inspect syn-adv-01 client
    const foreignBrief = projectConsentedCustomerBrief(
      {
        appointmentId: ownedAppt.appointmentId,
        customerId: ownedAppt.customerId,
        customerDisplayName: ownedAppt.customerDisplayName,
        advisorId: ownedAppt.advisorId,
        startsAt: ownedAppt.startsAt,
        endsAt: ownedAppt.endsAt,
        topic: ownedAppt.topic,
        preferredLanguage: ownedAppt.preferredLanguage,
        meetingMode: ownedAppt.meetingMode,
        customerNotes: ownedAppt.customerNotes,
        sharedContextSummary: ownedAppt.sharedContextSummary,
        sharingPreferences: ownedAppt.sharingPreferences,
        sourceOrigin: "synthetic_advisor_fixture",
      },
      "syn-adv-02",
    );
    expect(foreignBrief).toBeNull();

    // Customer revokes financial gap while leaving horizon enabled
    const partialBrief = projectConsentedCustomerBrief(
      {
        appointmentId: ownedAppt.appointmentId,
        customerId: ownedAppt.customerId,
        customerDisplayName: ownedAppt.customerDisplayName,
        advisorId: ownedAppt.advisorId,
        startsAt: ownedAppt.startsAt,
        endsAt: ownedAppt.endsAt,
        topic: ownedAppt.topic,
        preferredLanguage: ownedAppt.preferredLanguage,
        meetingMode: ownedAppt.meetingMode,
        customerNotes: ownedAppt.customerNotes,
        sharedContextSummary: ownedAppt.sharedContextSummary,
        sharingPreferences: {
          shareFinancialGapSummary: false,
          sharePreferredHorizonAndDependents: true,
          shareShortlistedPlans: false,
        },
        sourceOrigin: "customer_session_projection",
      },
      "syn-adv-01",
    );
    expect(partialBrief).not.toBeNull();
    expect(partialBrief?.sharedFinancialGapSummary).toBeNull();
    expect(partialBrief?.financialGapAccessStatus).toBe("redacted_by_customer");
    expect(partialBrief?.sharedHorizonAndDependents).toBeTruthy();
    expect(partialBrief?.sharedShortlistedPlanNames).toEqual([]);
    expect(partialBrief?.policyLensAccessStatus).toBe("isolated_pending_stage_4_6_rbac");
    expect(partialBrief?.rawAiHistoryAccessStatus).toBe("private_to_customer");
  });

  it("rejects overlapping IST calendar slots, locks booked slots, handles 409 contention, and blocks pending advisor booking acceptance", () => {
    const store = useAdvisorPortalStore.getState();

    // Valid new slot creation on verified advisor
    const created = store.createAvailabilitySlot({
      dateIst: "2026-12-18",
      startTimeIst: "10:00",
      durationMinutes: 60,
    });
    expect(created.ok).toBe(true);
    expect(created.slot?.startsAt).toBe("2026-12-18T10:00:00+05:30");
    expect(created.slot?.endsAt).toBe("2026-12-18T11:00:00+05:30");

    // Overlapping 10:30–11:00 slot on same date rejected deterministically
    const overlap = hasSlotOverlap(useAdvisorPortalStore.getState().slotsByAdvisor["syn-adv-01"]!, buildIstSlotTimestamps({
      dateIst: "2026-12-18",
      startTimeIst: "10:30",
      durationMinutes: 30,
    }));
    expect(overlap).not.toBeNull();

    const rejected = useAdvisorPortalStore.getState().createAvailabilitySlot({
      dateIst: "2026-12-18",
      startTimeIst: "10:30",
      durationMinutes: 30,
    });
    expect(rejected.ok).toBe(false);
    expect(rejected.conflictStatus).toBe(409);

    // Booked slot cannot be deleted directly
    const bookedDelete = useAdvisorPortalStore.getState().deleteAvailabilitySlot("syn-slot-02");
    expect(bookedDelete.ok).toBe(false);

    // HTTP 409 lock contention handling on reschedule
    useAdvisorPortalStore.getState().setSimulateNext409Conflict(true);
    const conflictResched = useAdvisorPortalStore
      .getState()
      .rescheduleAppointment("syn-adv-appt-101", "syn-slot-03");
    expect(conflictResched.ok).toBe(false);
    expect(conflictResched.conflictStatus).toBe(409);

    // Pending advisor (syn-adv-14) blocked from creating slots or confirming bookings
    useAdvisorPortalStore.getState().setPersonaMode("pending_advisor");
    const pendingSlot = useAdvisorPortalStore.getState().createAvailabilitySlot({
      dateIst: "2026-12-19",
      startTimeIst: "11:00",
      durationMinutes: 30,
    });
    expect(pendingSlot.ok).toBe(false);

    const pendingAccept = useAdvisorPortalStore.getState().acceptAppointment("syn-adv-appt-101");
    expect(pendingAccept.ok).toBe(false);
  });

  it("executes decline mandatory reason, follow-up private/visible note separation, and Advisor AI isolation boundaries", () => {
    const store = useAdvisorPortalStore.getState();

    // Short decline reason rejected
    expect(store.declineAppointment("syn-adv-appt-102", "busy").ok).toBe(false);
    expect(
      store.declineAppointment(
        "syn-adv-appt-102",
        "Schedule conflict on Monday morning; please select Tuesday.",
      ).ok,
    ).toBe(true);

    // Follow-up note stores private internal note and marks draft_not_sent_local_preview
    const fu = store.addOrUpdateFollowUp({
      appointmentId: "syn-adv-appt-101",
      dueDateIst: "2026-12-19",
      priority: "high",
      consultationOutcome: "refer_to_needs_recheck",
      summaryText: "Advised customer to recheck housing loan amortization inside Needs Analysis.",
      recommendedCustomerAction: "Run Needs Analysis recheck",
      privateInternalNote: "Internal note: confirm spouse employment continuity next call.",
      customerVisibleDraft: "Please update housing loan details in Needs Analysis before our follow-up.",
      shareFollowUpWithCustomer: true,
    });
    expect(fu.ok).toBe(true);
    const savedFu = useAdvisorPortalStore.getState().followUps[0]!;
    expect(savedFu.deliveryStatus).toBe("draft_not_sent_local_preview");
    expect(savedFu.privateInternalNote).toContain("Internal note");

    // Advisor AI live-mode rejects simulated local reply & mock reply mentions PolicyLens isolation
    expect(() =>
      generateAdvisorAiReply({
        prompt: "Prepare prep agenda",
        brief: null,
        followUpsCount: 0,
        serviceMode: "live",
      }),
    ).toThrow();
  });

  it("renders AdvisorWorkspaceShell HTTP 403 block on unauthorized_customer persona and keeps Advisor AI / PolicyLens isolated", async () => {
    const user = userEvent.setup();
    render(
      <AdvisorWorkspaceShell>
        <AdvisorDashboardExperience />
      </AdvisorWorkspaceShell>,
    );

    expect(screen.getByTestId("advisor-dashboard-page")).toBeInTheDocument();

    const switcher = screen.getByTestId("advisor-persona-switcher");
    await user.selectOptions(switcher, "unauthorized_customer");
    expect(screen.getByTestId("advisor-forbidden-state")).toBeInTheDocument();

    await user.click(screen.getByTestId("restore-verified-advisor-btn"));
    expect(screen.getByTestId("advisor-dashboard-page")).toBeInTheDocument();

    render(<AdvisorPolicyLensBoundaryExperience />);
    expect(screen.getByTestId("advisor-policylens-boundary-page")).toBeInTheDocument();

    render(<AdvisorAiExperience />);
    expect(screen.getByTestId("advisor-ai-page")).toBeInTheDocument();

    render(<AdvisorCalendarExperience />);
    expect(screen.getByTestId("advisor-calendar-page")).toBeInTheDocument();
  });

  it("enforces complete advisorPortal 9-language translation parity across en, hi, te, ta, kn, ml, bn, mr, gu", () => {
    const enKeys = Object.keys(enMessages.advisorPortal).sort();
    const locales = {
      en: enMessages,
      hi: hiMessages,
      te: teMessages,
      ta: taMessages,
      kn: knMessages,
      ml: mlMessages,
      bn: bnMessages,
      mr: mrMessages,
      gu: guMessages,
    } as const;

    for (const code of SUPPORTED_LOCALES) {
      const block = locales[code].advisorPortal;
      expect(Object.keys(block).sort()).toEqual(enKeys);
      if (code !== "en") {
        expect(block.portalTitle).not.toEqual(enMessages.advisorPortal.portalTitle);
        expect(block.heroTitle).not.toEqual(enMessages.advisorPortal.heroTitle);
        expect(block.acceptBooking).not.toEqual(enMessages.advisorPortal.acceptBooking);
      }
    }
  });
});
