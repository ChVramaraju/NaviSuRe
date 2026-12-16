"use client";

import Link from "next/link";
import { CalendarClock, CheckCircle2, Lock, MessageSquareWarning, XCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { apiFetchJson } from "@navisure/api-client";
import { cn } from "@/lib/cn";
import {
  ensureBrowserAuthTokenProviderRegistered,
  getLiveApiBaseUrl,
} from "@/services/live-adapter";
import { getServiceMode } from "@/services/service-provider";
import type { AdvisorConsentedCustomerBrief } from "../model/advisorPortalTypes";
import {
  formatIstSlotWindow,
  projectBriefForAdvisorAppointment,
} from "../services/advisorPortalAdapter";
import { useAdvisorPortalStore } from "../store/useAdvisorPortalStore";
import { CustomerContextSummaryDrawer } from "./CustomerContextSummaryDrawer";

type AppointmentTab = "all" | "requested" | "confirmed" | "rescheduled" | "completed" | "cancelled";

export function AdvisorAppointmentsExperience() {
  const [tab, setTab] = useState<AppointmentTab>("all");
  const [actionPanel, setActionPanel] = useState<{
    appointmentId: string;
    mode: "decline" | "alternative" | "reschedule" | "cancel" | "clarify";
  } | null>(null);
  const [textInput, setTextInput] = useState("");
  const [selectedSlotId, setSelectedSlotId] = useState("");
  const [liveBriefByApptId, setLiveBriefByApptId] = useState<
    Record<string, AdvisorConsentedCustomerBrief>
  >({});

  const activeAdvisorId = useAdvisorPortalStore((s) => s.activeAdvisorId);
  const advisorProfilesById = useAdvisorPortalStore((s) => s.advisorProfilesById);
  const appointments = useAdvisorPortalStore((s) => s.appointments);
  const slotsByAdvisor = useAdvisorPortalStore((s) => s.slotsByAdvisor);
  const selectedCustomerBriefApptId = useAdvisorPortalStore(
    (s) => s.selectedCustomerBriefApptId,
  );
  const setSelectedCustomerBriefApptId = useAdvisorPortalStore(
    (s) => s.setSelectedCustomerBriefApptId,
  );
  const acceptAppointment = useAdvisorPortalStore((s) => s.acceptAppointment);
  const declineAppointment = useAdvisorPortalStore((s) => s.declineAppointment);
  const suggestAlternativeSlot = useAdvisorPortalStore((s) => s.suggestAlternativeSlot);
  const requestClarification = useAdvisorPortalStore((s) => s.requestClarification);
  const rescheduleAppointment = useAdvisorPortalStore((s) => s.rescheduleAppointment);
  const cancelAppointment = useAdvisorPortalStore((s) => s.cancelAppointment);
  const completeAppointment = useAdvisorPortalStore((s) => s.completeAppointment);

  const profile = advisorProfilesById[activeAdvisorId];
  const isVerified = profile?.verificationStatus === "verified";
  const openSlots = (slotsByAdvisor[activeAdvisorId] ?? []).filter((s) => !s.isBooked);

  const myAppointments = useMemo(
    () =>
      appointments.filter(
        (a) => a.advisorId === activeAdvisorId && (tab === "all" || a.status === tab),
      ),
    [appointments, activeAdvisorId, tab],
  );

  const selectedAppt =
    myAppointments.find((a) => a.appointmentId === selectedCustomerBriefApptId) ??
    myAppointments[0] ??
    null;

  useEffect(() => {
    if (getServiceMode() !== "live" || !selectedAppt) return;
    const apptId = selectedAppt.appointmentId;
    if (!apptId || apptId.startsWith("syn-") || liveBriefByApptId[apptId]) return;
    let active = true;
    ensureBrowserAuthTokenProviderRegistered();
    void apiFetchJson<Record<string, unknown>>(
      { baseUrl: getLiveApiBaseUrl() },
      `/api/v1/appointments/${encodeURIComponent(apptId)}/brief`,
      { method: "GET" },
    )
      .then((raw) => {
        if (!active || !raw) return;
        const gap =
          typeof raw.shared_financial_gap_summary === "string"
            ? raw.shared_financial_gap_summary
            : null;
        const horizon =
          typeof raw.shared_horizon_and_dependents === "string"
            ? raw.shared_horizon_and_dependents
            : null;
        const shortlist = Array.isArray(raw.shared_shortlisted_plan_codes)
          ? raw.shared_shortlisted_plan_codes.map((c) => String(c))
          : [];
        const liveBrief: AdvisorConsentedCustomerBrief = {
          appointmentId: String(raw.appointment_id ?? apptId),
          customerId: selectedAppt.customerId,
          customerDisplayName: String(raw.customer_display_name ?? selectedAppt.customerDisplayName),
          advisorId: activeAdvisorId,
          scheduledStartsAt: String(raw.scheduled_starts_at ?? selectedAppt.startsAt),
          scheduledEndsAt: String(raw.scheduled_ends_at ?? selectedAppt.endsAt),
          topic: String(raw.topic ?? selectedAppt.topic),
          preferredLanguage: String(raw.preferred_language ?? selectedAppt.preferredLanguage),
          meetingMode:
            (raw.meeting_mode as AdvisorConsentedCustomerBrief["meetingMode"]) ??
            selectedAppt.meetingMode,
          customerNotes: selectedAppt.customerNotes || "Consented API brief fetched from FastAPI.",
          sharingPreferences: {
            shareFinancialGapSummary: gap !== null,
            sharePreferredHorizonAndDependents: horizon !== null,
            shareShortlistedPlans: shortlist.length > 0,
          },
          sharedFinancialGapSummary: gap,
          financialGapAccessStatus: gap !== null ? "shared" : "redacted_by_customer",
          sharedHorizonAndDependents: horizon,
          horizonAccessStatus: horizon !== null ? "shared" : "redacted_by_customer",
          sharedShortlistedPlanNames: shortlist,
          shortlistAccessStatus: shortlist.length > 0 ? "shared" : "redacted_by_customer",
          policyLensAccessStatus: "isolated_pending_stage_4_6_rbac",
          rawAiHistoryAccessStatus: "private_to_customer",
          projectedAt: new Date().toISOString(),
          sourceOrigin: "live_verified_api",
        };
        setLiveBriefByApptId((prev) => ({ ...prev, [apptId]: liveBrief }));
      })
      .catch(() => {
        // Fallback to local projection cleanly if unauthenticated or unavailable
      });
    return () => {
      active = false;
    };
  }, [selectedAppt, activeAdvisorId, liveBriefByApptId]);

  const brief = selectedAppt
    ? (liveBriefByApptId[selectedAppt.appointmentId] ??
      projectBriefForAdvisorAppointment(selectedAppt, activeAdvisorId))
    : null;

  return (
    <div data-testid="advisor-appointments-page" className="space-y-6">
      <header className="rounded-2xl border border-border bg-card p-6 shadow-xs">
        <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
          ADV-003 · Lifecycle & 409 Contention Handling
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
          Appointment Lifecycle Management
        </h1>
        <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
          Confirm requested IST slots, propose alternative times, request clarifications,
          reschedule safely, or transition completed calls to follow-up notes.
        </p>

        <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Appointment status tabs">
          {(["all", "requested", "confirmed", "rescheduled", "completed", "cancelled"] as const).map(
            (key) => (
              <button
                key={key}
                type="button"
                aria-pressed={tab === key}
                onClick={() => setTab(key)}
                className={cn(
                  "rounded-xl border px-3 py-1.5 text-xs font-medium capitalize",
                  tab === key
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border-interactive bg-surface text-foreground hover:bg-background",
                )}
              >
                {key}
              </button>
            ),
          )}
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          {myAppointments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-xs text-muted-foreground">
              No appointments in this status tab for {profile?.fullName ?? activeAdvisorId}.
            </div>
          ) : (
            myAppointments.map((appt) => (
              <article
                key={appt.appointmentId}
                data-testid={`appointment-card-${appt.appointmentId}`}
                className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {appt.customerDisplayName}
                    </p>
                    <p className="text-xs text-muted-foreground">{appt.topic}</p>
                    <p className="mt-1 text-[11px] font-medium text-primary dark:text-accent">
                      {formatIstSlotWindow(appt.startsAt, appt.endsAt)}
                    </p>
                  </div>

                  <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-semibold uppercase text-foreground">
                    {appt.status}
                  </span>
                </div>

                <p className="text-xs text-muted-foreground">{appt.lastEventSummary}</p>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedCustomerBriefApptId(appt.appointmentId)}
                    className="rounded-lg border border-border-interactive bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-background"
                  >
                    Consented Brief
                  </button>

                  {appt.status === "requested" && (
                    <>
                      <button
                        type="button"
                        disabled={!isVerified}
                        onClick={() => acceptAppointment(appt.appointmentId)}
                        className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {!isVerified && <Lock className="h-3 w-3" aria-hidden="true" />}
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Accept</span>
                      </button>

                      <button
                        type="button"
                        disabled={!isVerified || openSlots.length === 0}
                        onClick={() => {
                          setActionPanel({ appointmentId: appt.appointmentId, mode: "alternative" });
                          setSelectedSlotId(openSlots[0]?.slotId ?? "");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-border-interactive bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-background disabled:opacity-50"
                      >
                        <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Suggest Alternative</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setActionPanel({ appointmentId: appt.appointmentId, mode: "clarify" });
                          setTextInput("");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-border-interactive bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground"
                      >
                        <MessageSquareWarning className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Clarify</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setActionPanel({ appointmentId: appt.appointmentId, mode: "decline" });
                          setTextInput("");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-800 dark:text-rose-200"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Decline</span>
                      </button>
                    </>
                  )}

                  {(appt.status === "confirmed" || appt.status === "rescheduled") && (
                    <>
                      <button
                        type="button"
                        disabled={openSlots.length === 0}
                        onClick={() => {
                          setActionPanel({ appointmentId: appt.appointmentId, mode: "reschedule" });
                          setSelectedSlotId(openSlots[0]?.slotId ?? "");
                        }}
                        className="rounded-lg border border-border-interactive bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground disabled:opacity-50"
                      >
                        Reschedule IST
                      </button>
                      <button
                        type="button"
                        onClick={() => completeAppointment(appt.appointmentId)}
                        className="rounded-lg bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground"
                      >
                        Mark Completed
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActionPanel({ appointmentId: appt.appointmentId, mode: "cancel" });
                          setTextInput("");
                        }}
                        className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-800 dark:text-rose-200"
                      >
                        Cancel
                      </button>
                    </>
                  )}

                  {appt.status === "completed" && (
                    <Link
                      href="/advisor/follow-ups"
                      className="rounded-lg border border-border-interactive bg-surface px-2.5 py-1.5 text-xs font-medium text-primary dark:text-accent"
                    >
                      Log / Edit Follow-Up Note →
                    </Link>
                  )}
                </div>

                {actionPanel?.appointmentId === appt.appointmentId && (
                  <div className="space-y-2 rounded-xl border border-border bg-surface p-3">
                    {(actionPanel.mode === "alternative" ||
                      actionPanel.mode === "reschedule") && (
                      <>
                        <label className="block text-xs font-semibold text-foreground">
                          Select Open IST Slot
                        </label>
                        <select
                          value={selectedSlotId}
                          onChange={(e) => setSelectedSlotId(e.target.value)}
                          className="w-full rounded-lg border border-border-interactive bg-card px-2.5 py-2 text-xs text-foreground"
                        >
                          {openSlots.map((s) => (
                            <option key={s.slotId} value={s.slotId}>
                              {formatIstSlotWindow(s.startsAt, s.endsAt)}
                            </option>
                          ))}
                        </select>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const res =
                                actionPanel.mode === "alternative"
                                  ? suggestAlternativeSlot(appt.appointmentId, selectedSlotId)
                                  : rescheduleAppointment(appt.appointmentId, selectedSlotId);
                              if (res.ok) setActionPanel(null);
                            }}
                            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
                          >
                            Confirm Slot Update
                          </button>
                          <button
                            type="button"
                            onClick={() => setActionPanel(null)}
                            className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground"
                          >
                            Dismiss
                          </button>
                        </div>
                      </>
                    )}

                    {(actionPanel.mode === "decline" ||
                      actionPanel.mode === "cancel" ||
                      actionPanel.mode === "clarify") && (
                      <>
                        <label className="block text-xs font-semibold text-foreground">
                          {actionPanel.mode === "clarify"
                            ? "Pre-Call Clarification Prompt (min 10 characters)"
                            : "Mandatory Reason (min 10 characters for decline)"}
                        </label>
                        <textarea
                          rows={2}
                          value={textInput}
                          onChange={(e) => setTextInput(e.target.value)}
                          className="w-full rounded-lg border border-border-interactive bg-card p-2 text-xs text-foreground"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const res =
                                actionPanel.mode === "decline"
                                  ? declineAppointment(appt.appointmentId, textInput)
                                  : actionPanel.mode === "cancel"
                                    ? cancelAppointment(appt.appointmentId, textInput)
                                    : requestClarification(appt.appointmentId, textInput);
                              if (res.ok) setActionPanel(null);
                            }}
                            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
                          >
                            Submit
                          </button>
                          <button
                            type="button"
                            onClick={() => setActionPanel(null)}
                            className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground"
                          >
                            Cancel
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </article>
            ))
          )}
        </div>

        <div className="lg:col-span-5">
          <CustomerContextSummaryDrawer brief={brief} />
        </div>
      </div>
    </div>
  );
}
