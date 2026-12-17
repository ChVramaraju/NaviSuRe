"use client";

import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Info,
  RefreshCw,
  ShieldCheck,
  Users,
  XCircle,
} from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { AppointmentRecord, AvailabilitySlot } from "@navisure/shared-types";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { DiscoveryHeroBanner } from "@/features/insurance-discovery/components/DiscoveryHeroBanner";
import { getLiveApiBaseUrl } from "@/services/live-adapter";
import type {
  AdvisorConnectionStatus,
  AppointmentMeetingMode,
  CustomerAppointmentItem,
} from "../model/advisorConnectionTypes";
import { useAdvisorConnectionStore } from "../store/useAdvisorConnectionStore";

export interface AppointmentsExperienceProps {
  serviceMode: "mock" | "live";
}

type AppointmentTab = "all" | AppointmentRecord["status"];

const MODE_LABELS: Record<AppointmentMeetingMode, string> = {
  video_preview: "Video Call Preference (Simulated Local Label — Video Room Backend Pending)",
  phone_preview: "Voice Call Preference (Simulated Local Label — Telephony Backend Pending)",
  in_person_preview: "In-Person / Branch Preference (Local Preview)",
};

const CONNECTION_BADGE_META: Record<
  AdvisorConnectionStatus,
  { label: string; tone: "neutral" | "accent" | "success" | "warning" | "error" }
> = {
  not_requested: { label: "Not Requested", tone: "neutral" },
  request_submitted: { label: "Request Submitted", tone: "accent" },
  awaiting_advisor_response: { label: "Awaiting Advisor Response", tone: "warning" },
  advisor_accepted: { label: "Advisor Accepted", tone: "success" },
  advisor_declined: { label: "Advisor Declined", tone: "error" },
  advisor_unavailable: { label: "Advisor Unavailable", tone: "error" },
  alternative_suggested: { label: "Alternative Slot Suggested", tone: "warning" },
  connection_confirmed: { label: "Session Confirmed", tone: "success" },
  customer_cancelled: { label: "Cancelled by Customer", tone: "neutral" },
  completed: { label: "Completed", tone: "success" },
};

function formatIstSlot(startsAt: string, endsAt: string): string {
  const s = new Date(startsAt);
  const e = new Date(endsAt);
  const datePart = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(s);
  const t: Intl.DateTimeFormatOptions = {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  };
  return `${datePart} · ${new Intl.DateTimeFormat("en-IN", t).format(s)} – ${new Intl.DateTimeFormat("en-IN", t).format(e)} IST`;
}

export function AppointmentsExperience({ serviceMode }: AppointmentsExperienceProps) {
  const { m } = useAppMessages();
  const statusTabs: Array<{ id: AppointmentTab; label: string }> = [
    { id: "all", label: m.appointments.tabAll },
    { id: "confirmed", label: m.appointments.tabUpcoming },
    { id: "requested", label: m.appointments.tabRequested },
    { id: "rescheduled", label: m.appointments.tabRescheduled },
    { id: "completed", label: m.appointments.tabCompleted },
    { id: "cancelled", label: m.appointments.tabCancelled },
  ];
  const {
    appointments,
    slotsByAdvisor,
    bookingBusy,
    conflictAlert,
    lastError,
    lastBookingNotice,
    hydrateLiveAdvisorConnection,
    clearAlerts,
    rescheduleAppointment,
    cancelAppointment,
    updateAppointmentFollowUp,
  } = useAdvisorConnectionStore();

  useEffect(() => {
    if (serviceMode === "live") {
      void hydrateLiveAdvisorConnection();
    }
  }, [serviceMode, hydrateLiveAdvisorConnection]);

  const [tab, setTab] = useState<AppointmentTab>("all");
  const [rescheduleTargetId, setRescheduleTargetId] = useState<string | null>(null);
  const [selectedNewSlotId, setSelectedNewSlotId] = useState<string>("");
  const [simulateReschedule409, setSimulateReschedule409] = useState<boolean>(false);

  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState<string>("Schedule changed — will book another IST slot.");

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<string>("");

  const filteredAppointments = useMemo(() => {
    if (tab === "all") return appointments;
    return appointments.filter((a) => a.status === tab);
  }, [appointments, tab]);

  const tabCounts = useMemo(() => {
    const counts: Record<AppointmentTab, number> = {
      all: appointments.length,
      confirmed: 0,
      requested: 0,
      rescheduled: 0,
      completed: 0,
      cancelled: 0,
    };
    for (const appt of appointments) {
      counts[appt.status] = (counts[appt.status] ?? 0) + 1;
    }
    return counts;
  }, [appointments]);

  const openRescheduleFor = (appt: CustomerAppointmentItem) => {
    clearAlerts();
    setCancelTargetId(null);
    setRescheduleTargetId(appt.appointmentId);
    const open = (slotsByAdvisor[appt.advisorId] ?? []).find(
      (s) => !s.isBooked && s.slotId !== appt.slotId,
    );
    setSelectedNewSlotId(open?.slotId ?? "");
  };

  const handleConfirmReschedule = async (appt: CustomerAppointmentItem) => {
    if (!selectedNewSlotId) return;
    const ok = await rescheduleAppointment({
      appointmentId: appt.appointmentId,
      newSlotId: selectedNewSlotId,
      simulateConflict409: simulateReschedule409,
      options: {
        serviceMode,
        liveApiBaseUrl: getLiveApiBaseUrl(),
      },
    });
    if (ok) {
      setRescheduleTargetId(null);
      setSimulateReschedule409(false);
    }
  };

  return (
    <div className="space-y-6">
      <DiscoveryHeroBanner
        badgeLabel={m.appointments.badge}
        title={m.appointments.title}
        description={m.appointments.subtitle}
        imageSrc="/branding/customer-workspace/hero-advisor-connect.jpg"
        imageAlt="Advisor consultation calendar and human handoff guidance"
        asideBadge={
          <StatusBadge tone="neutral">
            {serviceMode === "mock"
              ? `${appointments.length} Local Preview Session(s)`
              : "Live Appointment API Mode"}
          </StatusBadge>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/advisors">
              <Button type="button" size="sm" variant="primary">
                <Users className="h-4 w-4" aria-hidden="true" />
                {m.appointments.findAdvisor}
              </Button>
            </Link>
            <Link href="/notifications">
              <Button type="button" size="sm" variant="secondary">
                <Bell className="h-4 w-4" aria-hidden="true" />
                {m.appointments.viewAlerts}
              </Button>
            </Link>
          </div>
        }
      />

      {conflictAlert && (
        <div
          role="alert"
          data-testid="reschedule-conflict-alert"
          className="rounded-2xl border border-warning/60 bg-warning/15 p-4 text-xs text-foreground"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            <div>
              <p className="font-semibold">409 Conflict — Available IST Slots Refreshed</p>
              <p className="mt-0.5">{conflictAlert}</p>
            </div>
          </div>
        </div>
      )}

      {lastError && (
        <div
          role="alert"
          className="rounded-2xl border border-danger/60 bg-danger/15 p-4 text-xs text-foreground"
        >
          <p className="font-semibold">{lastError}</p>
        </div>
      )}

      {lastBookingNotice && (
        <div
          role="status"
          data-testid="appointment-status-notice"
          className="rounded-2xl border border-success/50 bg-success/15 p-4 text-xs text-foreground"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
            <span className="font-semibold">{lastBookingNotice}</span>
          </div>
        </div>
      )}

      {/* Status Filter Tabs */}
      <nav aria-label="Appointment status filters" className="flex flex-wrap gap-2">
        {statusTabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              data-testid={`appointment-tab-${t.id}`}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:border-primary/40"
              }`}
            >
              {t.label} ({tabCounts[t.id] ?? 0})
            </button>
          );
        })}
      </nav>

      {/* Appointment List or Empty State */}
      {filteredAppointments.length === 0 ? (
        <section
          className="rounded-3xl border border-border/80 bg-card/95 p-8 text-center"
          data-testid="appointments-empty-state"
        >
          <Calendar className="mx-auto h-10 w-10 text-muted-foreground" aria-hidden="true" />
          <h2 className="mt-3 font-serif text-xl font-bold text-foreground">
            {tab === "all"
              ? "No Advisor Appointments Scheduled Yet"
              : `No ${tab} appointments in your Local Preview list`}
          </h2>
          <p className="mx-auto mt-1 max-w-lg text-sm text-muted-foreground">
            Select one of the verified synthetic advisors to choose an IST slot, review shared context permissions, and schedule a session.
          </p>
          <Link href="/advisors" className="mt-4 inline-block">
            <Button type="button" data-testid="empty-browse-advisors-btn">
              Browse Verified Synthetic Advisors
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        </section>
      ) : (
        <div className="space-y-4">
          {filteredAppointments.map((appt) => {
            const connBadge = CONNECTION_BADGE_META[appt.connectionStatus];
            const isCancelledOrDone =
              appt.status === "cancelled" || appt.status === "completed";
            const advisorSlots: AvailabilitySlot[] = slotsByAdvisor[appt.advisorId] ?? [];

            return (
              <article
                key={appt.appointmentId}
                data-testid={`appointment-card-${appt.appointmentId}`}
                className="rounded-3xl border border-border/80 bg-card/95 p-5 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-serif text-xl font-bold text-foreground">
                        {appt.advisorName}
                      </h2>
                      <StatusBadge tone={connBadge.tone}>{connBadge.label}</StatusBadge>
                      <StatusBadge tone="neutral">
                        {appt.dataOrigin === "mock_adapter" ? "Local Preview Record" : "Live Synced"}
                      </StatusBadge>
                    </div>
                    <p className="text-sm font-medium text-primary dark:text-accent">{appt.topic}</p>
                    <p className="inline-flex items-center gap-1.5 text-xs text-foreground">
                      <Clock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                      {formatIstSlot(appt.startsAt, appt.endsAt)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground">
                      <input
                        type="checkbox"
                        checked={appt.reminderEnabled}
                        onChange={(e) =>
                          updateAppointmentFollowUp({
                            appointmentId: appt.appointmentId,
                            reminderEnabled: e.target.checked,
                          })
                        }
                        className="h-3.5 w-3.5 accent-primary"
                      />
                      IST Reminder
                    </label>

                    {!isCancelledOrDone && (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openRescheduleFor(appt)}
                          data-testid={`reschedule-open-btn-${appt.appointmentId}`}
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          Reschedule
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setRescheduleTargetId(null);
                            setCancelTargetId(appt.appointmentId);
                          }}
                          data-testid={`cancel-open-btn-${appt.appointmentId}`}
                        >
                          <XCircle className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
                          Cancel
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-1 gap-3 rounded-2xl border border-border/70 bg-surface/70 p-4 text-xs md:grid-cols-2">
                  <div className="space-y-1">
                    <p className="font-semibold text-foreground">Meeting & Language</p>
                    <p className="text-muted-foreground">
                      Language: {appt.preferredLanguage.toUpperCase()}
                    </p>
                    <p className="text-muted-foreground">{MODE_LABELS[appt.meetingMode]}</p>
                    {appt.customerNotes && (
                      <p className="text-foreground">
                        <strong>Your Notes:</strong> {appt.customerNotes}
                      </p>
                    )}
                    {appt.cancellationReason && (
                      <p className="text-danger">
                        <strong>Cancellation Reason:</strong> {appt.cancellationReason}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <p className="inline-flex items-center gap-1 font-semibold text-foreground">
                      <ShieldCheck className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                      Shared Context Permission Scope
                    </p>
                    <p className="text-muted-foreground">{appt.sharedContextSummary}</p>
                    {appt.followUpNote && (
                      <p className="mt-1 rounded-lg bg-card p-2 text-foreground">
                        <strong>Follow-Up Summary:</strong> {appt.followUpNote}
                      </p>
                    )}
                  </div>
                </div>

                {/* Pre-Meeting / Follow-up Note Editor & Simulated Advisor Status */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    {serviceMode === "mock" ? (
                      <>
                        <span className="text-muted-foreground">Simulate Advisor Status (Local Preview):</span>
                        {(
                          [
                            { status: "advisor_accepted", label: "Accepted" },
                            { status: "alternative_suggested", label: "Alt Suggested" },
                            { status: "advisor_declined", label: "Declined" },
                            { status: "completed", label: "Completed" },
                          ] as const
                        ).map((sim) => (
                          <button
                            key={sim.status}
                            type="button"
                            onClick={() =>
                              updateAppointmentFollowUp({
                                appointmentId: appt.appointmentId,
                                simulateConnectionStatus: sim.status,
                              })
                            }
                            data-testid={`sim-status-${appt.appointmentId}-${sim.status}`}
                            className="rounded-lg border border-border bg-surface px-2 py-1 text-[11px] font-medium text-foreground hover:border-primary"
                          >
                            {sim.label}
                          </button>
                        ))}
                      </>
                    ) : (
                      <span className="text-muted-foreground">
                        Managed via live Advisor Portal workflow (`/advisor/appointments`).
                      </span>
                    )}
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditingNoteId(
                        editingNoteId === appt.appointmentId ? null : appt.appointmentId,
                      );
                      setNoteDraft(appt.followUpNote ?? "");
                    }}
                  >
                    {appt.followUpNote ? "Edit Follow-Up Note" : "Add Pre-Meeting / Follow-Up Note"}
                  </Button>
                </div>

                {editingNoteId === appt.appointmentId && (
                  <div className="space-y-2 rounded-2xl border border-border bg-surface p-3.5">
                    <label
                      htmlFor={`followup-note-${appt.appointmentId}`}
                      className="block text-xs font-semibold text-foreground"
                    >
                      Personal Consultation & Follow-Up Note
                    </label>
                    <textarea
                      id={`followup-note-${appt.appointmentId}`}
                      rows={2}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Record questions asked, exclusions clarified, or next steps..."
                      className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingNoteId(null)}
                      >
                        Close
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          updateAppointmentFollowUp({
                            appointmentId: appt.appointmentId,
                            followUpNote: noteDraft.trim(),
                          });
                          setEditingNoteId(null);
                        }}
                      >
                        Save Note
                      </Button>
                    </div>
                  </div>
                )}

                {/* Inline Reschedule Panel */}
                {rescheduleTargetId === appt.appointmentId && (
                  <div
                    className="space-y-3 rounded-2xl border border-primary/40 bg-surface p-4"
                    data-testid={`reschedule-panel-${appt.appointmentId}`}
                  >
                    <p className="text-xs font-semibold text-foreground">
                      Select Replacement IST Slot for {appt.advisorName}
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {advisorSlots.map((slot) => (
                        <button
                          key={slot.slotId}
                          type="button"
                          disabled={slot.isBooked}
                          onClick={() => setSelectedNewSlotId(slot.slotId)}
                          data-testid={`reschedule-slot-${slot.slotId}`}
                          className={`rounded-xl border px-3 py-2 text-left text-xs ${
                            slot.isBooked
                              ? "cursor-not-allowed border-border/50 opacity-55 line-through"
                              : selectedNewSlotId === slot.slotId
                                ? "border-primary bg-primary/15 font-semibold text-foreground"
                                : "border-border bg-card text-foreground hover:border-primary/50"
                          }`}
                        >
                          {formatIstSlot(slot.startsAt, slot.endsAt)}
                        </button>
                      ))}
                    </div>

                    {serviceMode === "mock" && (
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                        <input
                          type="checkbox"
                          checked={simulateReschedule409}
                          onChange={(e) => setSimulateReschedule409(e.target.checked)}
                          data-testid={`reschedule-sim-409-${appt.appointmentId}`}
                          className="h-4 w-4 accent-primary"
                        />
                        Simulate 409 Conflict during reschedule (refreshes alternative IST slot)
                      </label>
                    )}

                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setRescheduleTargetId(null)}
                      >
                        Dismiss
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={bookingBusy || !selectedNewSlotId}
                        onClick={() => void handleConfirmReschedule(appt)}
                        data-testid={`confirm-reschedule-btn-${appt.appointmentId}`}
                      >
                        {bookingBusy ? "Updating..." : "Confirm Reschedule"}
                      </Button>
                    </div>
                  </div>
                )}

                {/* Inline Cancel Panel */}
                {cancelTargetId === appt.appointmentId && (
                  <div
                    className="space-y-3 rounded-2xl border border-danger/50 bg-danger/10 p-4"
                    data-testid={`cancel-panel-${appt.appointmentId}`}
                  >
                    <label
                      htmlFor={`cancel-reason-${appt.appointmentId}`}
                      className="block text-xs font-semibold text-foreground"
                    >
                      Cancellation Reason (optional audit note)
                    </label>
                    <input
                      id={`cancel-reason-${appt.appointmentId}`}
                      type="text"
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setCancelTargetId(null)}
                      >
                        Keep Appointment
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          cancelAppointment({
                            appointmentId: appt.appointmentId,
                            reason: cancelReason,
                          });
                          setCancelTargetId(null);
                        }}
                        data-testid={`confirm-cancel-btn-${appt.appointmentId}`}
                      >
                        Confirm Cancellation
                      </Button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <p className="flex items-start gap-2 rounded-2xl border border-border/70 bg-card/80 p-3.5 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent" aria-hidden="true" />
        <span>
          Appointment records shown here in Local Preview use synthetic advisor data (`SYNTHETIC_ADVISORS`) and push in-app notification updates locally. Real video rooms, calendar invites, and transactional slot locks require Stage 8 backend activation.
        </span>
      </p>
    </div>
  );
}
