"use client";

import { Lock, RefreshCw, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useAdvisorConnectionStore } from "@/features/advisor-connection/store/useAdvisorConnectionStore";
import { useAppMessages } from "@/i18n/useAppMessages";
import { cn } from "@/lib/cn";
import {
  formatIstSlotWindow,
  projectBriefForAdvisorAppointment,
} from "../services/advisorPortalAdapter";
import { useAdvisorPortalStore } from "../store/useAdvisorPortalStore";
import { CustomerContextSummaryDrawer } from "./CustomerContextSummaryDrawer";

type InboxStageFilter =
  | "all"
  | "new_enquiry"
  | "awaiting_advisor_review"
  | "active_relationship"
  | "completed_relationship";

export function AdvisorCustomerInboxExperience() {
  const { m } = useAppMessages();
  const [searchQuery, setSearchQuery] = useState("");
  const [stageFilter, setStageFilter] = useState<InboxStageFilter>("all");
  const [declineTargetId, setDeclineTargetId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState("");

  const activeAdvisorId = useAdvisorPortalStore((s) => s.activeAdvisorId);
  const advisorProfilesById = useAdvisorPortalStore((s) => s.advisorProfilesById);
  const appointments = useAdvisorPortalStore((s) => s.appointments);
  const selectedCustomerBriefApptId = useAdvisorPortalStore(
    (s) => s.selectedCustomerBriefApptId,
  );
  const setSelectedCustomerBriefApptId = useAdvisorPortalStore(
    (s) => s.setSelectedCustomerBriefApptId,
  );
  const acceptAppointment = useAdvisorPortalStore((s) => s.acceptAppointment);
  const declineAppointment = useAdvisorPortalStore((s) => s.declineAppointment);
  const syncCustomerBookingSnapshot = useAdvisorPortalStore(
    (s) => s.syncCustomerBookingSnapshot,
  );

  const profile = advisorProfilesById[activeAdvisorId];
  const isVerified = profile?.verificationStatus === "verified";

  const ownedAppointments = useMemo(
    () => appointments.filter((a) => a.advisorId === activeAdvisorId),
    [appointments, activeAdvisorId],
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ownedAppointments.filter((item) => {
      if (stageFilter !== "all" && item.relationshipStage !== stageFilter) return false;
      if (!q) return true;
      return (
        item.customerDisplayName.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q) ||
        item.customerNotes.toLowerCase().includes(q)
      );
    });
  }, [ownedAppointments, searchQuery, stageFilter]);

  const selectedAppt =
    filtered.find((a) => a.appointmentId === selectedCustomerBriefApptId) ??
    ownedAppointments.find((a) => a.appointmentId === selectedCustomerBriefApptId) ??
    filtered[0] ??
    null;

  const projectedBrief = selectedAppt
    ? projectBriefForAdvisorAppointment(selectedAppt, activeAdvisorId)
    : null;

  return (
    <div data-testid="advisor-enquiries-page" className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border bg-card p-6 shadow-xs">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
            Consent-Filtered Client Relationships
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
            {m.advisorPortal.navEnquiries}
          </h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
            Inspect incoming customer enquiries and active consultation threads. Every brief
            respects individual sharing toggles in real time; PolicyLens PDFs and customer AI logs
            remain strictly isolated.
          </p>
        </div>

        <button
          type="button"
          data-testid="refresh-customer-snapshot-btn"
          onClick={() =>
            syncCustomerBookingSnapshot(useAdvisorConnectionStore.getState().appointments)
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-surface px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-background"
        >
          <RefreshCw className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
          <span>{m.advisorPortal.syncCustomerBookings}</span>
        </button>
      </header>

      {/* Search & Stage Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
        <label className="relative min-w-[240px] flex-1">
          <Search
            className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search customer alias, topic, or scheduling note..."
            aria-label="Search customer enquiries"
            className="w-full rounded-xl border border-border-interactive bg-surface py-2 pr-3 pl-9 text-xs text-foreground"
          />
        </label>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by stage">
          {(
            [
              { id: "all", label: "All" },
              { id: "new_enquiry", label: "New Enquiries" },
              { id: "awaiting_advisor_review", label: "Alternative / Clarify" },
              { id: "active_relationship", label: "Confirmed" },
              { id: "completed_relationship", label: "Completed" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={stageFilter === tab.id}
              onClick={() => setStageFilter(tab.id)}
              className={cn(
                "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                stageFilter === tab.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border-interactive bg-surface text-foreground hover:bg-background",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Two-Column Inbox List + Consent-Filtered Brief Drawer */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-6">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-xs text-muted-foreground">
              No client enquiries matched your filter for this advisor profile.
            </div>
          ) : (
            filtered.map((appt) => {
              const selected = selectedAppt?.appointmentId === appt.appointmentId;
              return (
                <article
                  key={appt.appointmentId}
                  data-testid={`enquiry-card-${appt.appointmentId}`}
                  className={cn(
                    "space-y-3 rounded-2xl border bg-card p-4 shadow-xs transition-colors",
                    selected ? "border-primary ring-1 ring-primary/30" : "border-border",
                  )}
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
                    <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-medium capitalize text-muted-foreground">
                      {appt.relationshipStage.replace(/_/g, " ")}
                    </span>
                  </div>

                  <p className="text-xs text-muted-foreground">{appt.lastEventSummary}</p>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedCustomerBriefApptId(appt.appointmentId)}
                      className="rounded-lg border border-border-interactive bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:bg-background"
                    >
                      Inspect Consented Brief
                    </button>

                    {appt.status === "requested" && (
                      <>
                        <button
                          type="button"
                          disabled={!isVerified}
                          onClick={() => acceptAppointment(appt.appointmentId)}
                          className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {!isVerified && <Lock className="h-3 w-3" aria-hidden="true" />}
                          <span>{m.advisorPortal.acceptBooking}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeclineTargetId(appt.appointmentId);
                            setDeclineReason("");
                          }}
                          className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-500/15 dark:text-rose-200"
                        >
                          Decline
                        </button>
                      </>
                    )}
                  </div>

                  {declineTargetId === appt.appointmentId && (
                    <div className="space-y-2 rounded-xl border border-rose-500/30 bg-surface p-3">
                      <label
                        htmlFor={`decline-reason-${appt.appointmentId}`}
                        className="block text-xs font-semibold text-foreground"
                      >
                        Mandatory Reason for Declining (min 10 characters)
                      </label>
                      <textarea
                        id={`decline-reason-${appt.appointmentId}`}
                        rows={2}
                        value={declineReason}
                        onChange={(e) => setDeclineReason(e.target.value)}
                        placeholder="Explain schedule unavailability or suggest specialist category..."
                        className="w-full rounded-lg border border-border-interactive bg-card p-2 text-xs text-foreground"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const res = declineAppointment(appt.appointmentId, declineReason);
                            if (res.ok) setDeclineTargetId(null);
                          }}
                          className="rounded-lg bg-rose-700 px-3 py-1 text-xs font-medium text-white hover:bg-rose-800"
                        >
                          Confirm Decline
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeclineTargetId(null)}
                          className="rounded-lg border border-border px-3 py-1 text-xs text-muted-foreground"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>

        <div className="lg:col-span-6">
          <CustomerContextSummaryDrawer brief={projectedBrief} />
        </div>
      </div>
    </div>
  );
}
