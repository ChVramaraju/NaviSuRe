"use client";

import { CalendarClock, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { useAdminPortalStore } from "../store/useAdminPortalStore";

export function AppointmentOversightExperience() {
  const [filterMode, setFilterMode] = useState<"all" | "conflicts">("all");
  const [reassignTargetId, setReassignTargetId] = useState<string | null>(null);
  const [nextAdvisorId, setNextAdvisorId] = useState("syn-adv-02");
  const [reason, setReason] = useState("");

  const appointments = useAdminPortalStore((s) => s.appointments);
  const advisors = useAdminPortalStore((s) => s.advisors);
  const reassignAppointmentAdvisor = useAdminPortalStore((s) => s.reassignAppointmentAdvisor);

  const verifiedAdvisors = advisors.filter((a) => a.verificationStage === "verified");
  const visibleAppointments = appointments.filter(
    (a) => filterMode === "all" || a.conflictState !== "none",
  );

  return (
    <div data-testid="admin-appointments-page" className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border/80 bg-card/92 p-6 shadow-xs">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
            OPS-002 / ADV-003 · Conflict Mediation & Advisor Reassignment
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
            Appointment Oversight & 409 Contention Queue
          </h1>
          <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
            Mediate `409` slot contention or suspended-advisor bookings while preserving customer
            consent preferences. Only Verified Advisors are eligible targets.
          </p>
        </div>
        <div className="flex gap-1.5" role="group" aria-label="Filter appointments">
          {(["all", "conflicts"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={filterMode === mode}
              onClick={() => setFilterMode(mode)}
              className={cn(
                "rounded-xl border px-3 py-1.5 text-xs font-medium",
                filterMode === mode
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border-interactive bg-surface text-foreground",
              )}
            >
              {mode === "all" ? "All Oversights" : "Conflicts / Suspended"}
            </button>
          ))}
        </div>
      </header>

      <div className="space-y-3">
        {visibleAppointments.map((appt) => (
          <article
            key={appt.appointmentId}
            className="space-y-3 rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <CalendarClock className="h-4 w-4 text-primary dark:text-accent" />
                  <span>
                    {appt.customerAlias} ↔ {appt.advisorName}
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {appt.startsAt} – {appt.endsAt} · Status:{" "}
                  <strong className="uppercase">{appt.status}</strong>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{appt.lastEventSummary}</p>
              </div>

              <div className="flex items-center gap-2">
                {appt.conflictState !== "none" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                    <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                    {appt.conflictState.replace(/_/g, " ")}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setReassignTargetId(appt.appointmentId);
                    setReason("");
                  }}
                  className="rounded-xl border border-border-interactive bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:bg-card"
                >
                  Reassign Verified Advisor
                </button>
              </div>
            </div>

            {reassignTargetId === appt.appointmentId && (
              <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-foreground">
                    Target Verified Advisor (`verificationStage === verified`)
                  </span>
                  <select
                    value={nextAdvisorId}
                    onChange={(e) => setNextAdvisorId(e.target.value)}
                    className="w-full rounded-lg border border-border-interactive bg-card px-2.5 py-2 text-xs text-foreground"
                  >
                    {verifiedAdvisors.map((adv) => (
                      <option key={adv.advisorId} value={adv.advisorId}>
                        {adv.fullName} ({adv.cityRegion} · {adv.languages.join(", ")})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-foreground">
                    Mediation Audit Rationale (min 15 characters)
                  </span>
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Document why slot was reassigned without violating customer consent..."
                    className="w-full rounded-lg border border-border-interactive bg-card px-2.5 py-2 text-xs text-foreground"
                  />
                </label>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const res = reassignAppointmentAdvisor({
                        appointmentId: appt.appointmentId,
                        nextAdvisorId,
                        reason,
                      });
                      if (res.ok) setReassignTargetId(null);
                    }}
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
                  >
                    Confirm Reassignment (Audit Logged)
                  </button>
                  <button
                    type="button"
                    onClick={() => setReassignTargetId(null)}
                    className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
