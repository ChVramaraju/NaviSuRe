"use client";

import { CalendarPlus, Lock, Pencil, ShieldAlert, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { availabilitySlotInputSchema } from "../model/advisorPortalSchemas";
import { formatIstSlotWindow } from "../services/advisorPortalAdapter";
import { useAdvisorPortalStore } from "../store/useAdvisorPortalStore";

export function AdvisorCalendarExperience() {
  const activeAdvisorId = useAdvisorPortalStore((s) => s.activeAdvisorId);
  const advisorProfilesById = useAdvisorPortalStore((s) => s.advisorProfilesById);
  const slotsByAdvisor = useAdvisorPortalStore((s) => s.slotsByAdvisor);
  const createAvailabilitySlot = useAdvisorPortalStore((s) => s.createAvailabilitySlot);
  const updateAvailabilitySlot = useAdvisorPortalStore((s) => s.updateAvailabilitySlot);
  const deleteAvailabilitySlot = useAdvisorPortalStore((s) => s.deleteAvailabilitySlot);
  const simulateNext409Conflict = useAdvisorPortalStore((s) => s.simulateNext409Conflict);
  const setSimulateNext409Conflict = useAdvisorPortalStore((s) => s.setSimulateNext409Conflict);

  const [viewMode, setViewMode] = useState<"week" | "day">("week");
  const [dateIst, setDateIst] = useState("2026-12-16");
  const [startTimeIst, setStartTimeIst] = useState("11:00");
  const [durationMinutes, setDurationMinutes] = useState<30 | 45 | 60>(30);
  const [repeatNextWeek, setRepeatNextWeek] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [editTimeIst, setEditTimeIst] = useState("11:30");

  const profile = advisorProfilesById[activeAdvisorId];
  const isVerified = profile?.verificationStatus === "verified";

  const visibleSlots = useMemo(() => {
    const slots = slotsByAdvisor[activeAdvisorId] ?? [];
    const sorted = [...slots].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    if (viewMode === "day") {
      return sorted.filter((s) => s.startsAt.startsWith(dateIst));
    }
    return sorted;
  }, [slotsByAdvisor, activeAdvisorId, viewMode, dateIst]);

  const handleCreateSlot = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = availabilitySlotInputSchema.safeParse({
      dateIst,
      startTimeIst,
      durationMinutes,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Invalid IST slot details.");
      return;
    }

    const res = createAvailabilitySlot(parsed.data);
    if (!res.ok) {
      setFormError(res.error ?? "Slot rejected.");
      return;
    }

    if (repeatNextWeek) {
      const base = new Date(`${dateIst}T00:00:00+05:30`);
      base.setDate(base.getDate() + 7);
      const nextDate = base.toISOString().slice(0, 10);
      createAvailabilitySlot({
        dateIst: nextDate,
        startTimeIst,
        durationMinutes,
      });
    }
  };

  return (
    <div data-testid="advisor-calendar-page" className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border bg-card p-6 shadow-xs">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
            ADV-002 · Asia/Kolkata (IST) Slot Authoring & Overlap Guard
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
            Advisor Availability Calendar
          </h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
            Author IST consultation windows with deterministic overlap rejection, booked-slot lock
            protection, and HTTP 409 double-booking recovery.
          </p>
        </div>

        <div className="flex items-center gap-2" role="group" aria-label="Calendar range view">
          <button
            type="button"
            aria-pressed={viewMode === "week"}
            onClick={() => setViewMode("week")}
            className={cn(
              "rounded-xl border px-3 py-1.5 text-xs font-medium",
              viewMode === "week"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border-interactive bg-surface text-foreground",
            )}
          >
            All Upcoming (Week)
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "day"}
            onClick={() => setViewMode("day")}
            className={cn(
              "rounded-xl border px-3 py-1.5 text-xs font-medium",
              viewMode === "day"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border-interactive bg-surface text-foreground",
            )}
          >
            Selected Day ({dateIst})
          </button>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Create IST Slot Form */}
        <form
          onSubmit={handleCreateSlot}
          className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-xs lg:col-span-5"
        >
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <CalendarPlus className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-foreground">
              Add IST Consultation Window
            </h2>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="slot-date-ist" className="text-xs font-semibold text-foreground">
              Date (IST)
            </label>
            <input
              id="slot-date-ist"
              type="date"
              value={dateIst}
              onChange={(e) => setDateIst(e.target.value)}
              className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-sm text-foreground"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="slot-time-ist" className="text-xs font-semibold text-foreground">
                Start Time (IST 24h)
              </label>
              <input
                id="slot-time-ist"
                type="time"
                value={startTimeIst}
                onChange={(e) => setStartTimeIst(e.target.value)}
                className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-sm text-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="slot-duration-ist" className="text-xs font-semibold text-foreground">
                Duration
              </label>
              <select
                id="slot-duration-ist"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) as 30 | 45 | 60)}
                className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-sm text-foreground"
              >
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
                <option value={60}>60 minutes</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={repeatNextWeek}
              onChange={(e) => setRepeatNextWeek(e.target.checked)}
              className="h-4 w-4 rounded accent-primary"
            />
            <span>Also add recurring slot +7 days ahead (IST)</span>
          </label>

          <label className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-foreground">
            <input
              type="checkbox"
              data-testid="simulate-409-toggle"
              checked={simulateNext409Conflict}
              onChange={(e) => setSimulateNext409Conflict(e.target.checked)}
              className="h-4 w-4 rounded accent-primary"
            />
            <span>Simulate HTTP 409 Contention on next slot commit</span>
          </label>

          {formError && (
            <p
              role="alert"
              data-testid="calendar-overlap-error"
              className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs font-medium text-rose-800 dark:text-rose-200"
            >
              {formError}
            </p>
          )}

          <button
            type="submit"
            data-testid="add-ist-slot-btn"
            disabled={!isVerified}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {!isVerified && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>Publish Open IST Slot</span>
          </button>

          {/* Honest Google Calendar Boundary */}
          <div className="rounded-xl border border-border bg-surface/75 p-3 text-[11px] leading-relaxed text-muted-foreground">
            <strong className="text-foreground">Google Calendar Two-Way Sync:</strong> Deferred to
            Stage 9 provider OAuth. No synthetic external calendar token is claimed active.
          </div>
        </form>

        {/* Slot Inventory List */}
        <section className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-xs lg:col-span-7">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="font-display text-base font-semibold text-foreground">
              Published IST Slots ({visibleSlots.length})
            </h2>
            <span className="text-[11px] text-muted-foreground">
              Booked slots cannot be edited or deleted directly
            </span>
          </div>

          {visibleSlots.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
              {isVerified
                ? "No IST slots configured for the current view."
                : "Pending verification advisors cannot expose open slots in Customer Discovery."}
            </div>
          ) : (
            <ul className="space-y-2.5">
              {visibleSlots.map((slot) => (
                <li
                  key={slot.slotId}
                  data-testid={`calendar-slot-${slot.slotId}`}
                  className="space-y-2 rounded-xl border border-border bg-surface/75 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-foreground">
                        {formatIstSlotWindow(slot.startsAt, slot.endsAt)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">Slot ID: {slot.slotId}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                          slot.isBooked
                            ? "bg-primary/15 text-primary dark:bg-accent/15 dark:text-accent"
                            : "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
                        )}
                      >
                        {slot.isBooked ? "Booked (Locked)" : "Open"}
                      </span>

                      {slot.isBooked ? (
                        <span
                          title="Reschedule or cancel the linked consultation before changing this slot"
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground"
                        >
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          Locked
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSlotId(slot.slotId);
                              setEditTimeIst(slot.startsAt.slice(11, 16));
                            }}
                            aria-label={`Edit slot ${slot.slotId}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-border-interactive bg-card px-2 py-1 text-[11px] font-medium text-foreground hover:bg-surface"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteAvailabilitySlot(slot.slotId)}
                            aria-label={`Remove slot ${slot.slotId}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 py-1 text-[11px] font-medium text-rose-800 hover:bg-rose-500/15 dark:text-rose-200"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {editingSlotId === slot.slotId && !slot.isBooked && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-2.5">
                      <label className="flex items-center gap-1.5 text-xs">
                        <span>New IST Start:</span>
                        <input
                          type="time"
                          value={editTimeIst}
                          onChange={(e) => setEditTimeIst(e.target.value)}
                          className="rounded border border-border-interactive bg-surface px-2 py-1 text-xs"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const res = updateAvailabilitySlot(slot.slotId, {
                            dateIst: slot.startsAt.slice(0, 10),
                            startTimeIst: editTimeIst,
                            durationMinutes: 30,
                          });
                          if (res.ok) setEditingSlotId(null);
                        }}
                        className="rounded-lg bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground"
                      >
                        Save Time
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingSlotId(null)}
                        className="rounded-lg border border-border px-2.5 py-1 text-xs text-muted-foreground"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {simulateNext409Conflict && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Next calendar commit will intentionally simulate HTTP 409 lock contention and
                refresh your schedule snapshot.
              </span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
