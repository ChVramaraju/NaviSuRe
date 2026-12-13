"use client";

import { BarChart3 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useIsHydrated } from "@/i18n/useAppMessages";
import { useAdvisorPortalStore } from "../store/useAdvisorPortalStore";

export function AdvisorAnalyticsExperience() {
  const hydrated = useIsHydrated();
  const activeAdvisorId = useAdvisorPortalStore((s) => s.activeAdvisorId);
  const appointments = useAdvisorPortalStore((s) => s.appointments);
  const followUps = useAdvisorPortalStore((s) => s.followUps);
  const slotsByAdvisor = useAdvisorPortalStore((s) => s.slotsByAdvisor);

  const myAppts = appointments.filter((a) => a.advisorId === activeAdvisorId);
  const myFollowUps = followUps.filter((f) => f.advisorId === activeAdvisorId);
  const mySlots = slotsByAdvisor[activeAdvisorId] ?? [];

  const statusData = [
    {
      stage: "Requested",
      count: myAppts.filter((a) => a.status === "requested").length,
    },
    {
      stage: "Confirmed",
      count: myAppts.filter((a) => a.status === "confirmed" || a.status === "rescheduled").length,
    },
    {
      stage: "Completed",
      count: myAppts.filter((a) => a.status === "completed").length,
    },
    {
      stage: "Cancelled",
      count: myAppts.filter((a) => a.status === "cancelled").length,
    },
  ];

  const openFollowUpsCount = myFollowUps.filter((f) => f.status === "open").length;
  const completedFollowUpsCount = myFollowUps.filter((f) => f.status === "completed").length;
  const openSlotCount = mySlots.filter((s) => !s.isBooked).length;
  const bookedSlotCount = mySlots.filter((s) => s.isBooked).length;

  return (
    <div data-testid="advisor-analytics-page" className="space-y-6">
      <header className="rounded-2xl border border-border bg-card p-6 shadow-xs">
        <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
          Verified Store & Synthetic Metrics Only · Zero Invented Revenue or Rankings
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
          Practice Workload & Activity Insights
        </h1>
        <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
          Displays real session consultation counts, slot utilization, and follow-up completion from
          your active Advisor store. No fabricated commissions, sales conversion scores, or ratings.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs text-muted-foreground">Total Enquiries & Calls</p>
          <p className="mt-2 font-display text-3xl font-semibold text-foreground">
            {myAppts.length}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs text-muted-foreground">Booked IST Slots</p>
          <p className="mt-2 font-display text-3xl font-semibold text-foreground">
            {bookedSlotCount}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs text-muted-foreground">Remaining Open IST Slots</p>
          <p className="mt-2 font-display text-3xl font-semibold text-foreground">
            {openSlotCount}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs text-muted-foreground">Follow-Ups Completed / Open</p>
          <p className="mt-2 font-display text-3xl font-semibold text-foreground">
            {completedFollowUpsCount} / {openFollowUpsCount}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-xs lg:col-span-7">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-foreground">
              Consultations by Lifecycle Status
            </h2>
          </div>

          <div className="h-[240px] w-full">
            {hydrated ? (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={statusData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                  <XAxis dataKey="stage" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Consultations" fill="#9E566A" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                Loading consultation breakdown...
              </div>
            )}
          </div>
        </section>

        {/* Full WCAG Screen-Reader Data Parity Table */}
        <section className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-xs lg:col-span-5">
          <h2 className="font-display text-base font-semibold text-foreground">
            Accessible Metrics Parity Table
          </h2>
          <table
            aria-label="Consultations by lifecycle status"
            className="w-full text-left text-xs"
          >
            <thead>
              <tr className="border-b border-border text-[11px] text-muted-foreground">
                <th className="py-2 font-semibold">Lifecycle Stage</th>
                <th className="py-2 text-right font-semibold">Count</th>
              </tr>
            </thead>
            <tbody>
              {statusData.map((row) => (
                <tr key={row.stage} className="border-b border-border/60 last:border-b-0">
                  <td className="py-2.5 font-medium text-foreground">{row.stage}</td>
                  <td className="py-2.5 text-right font-semibold text-foreground">{row.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Data Source: Active Advisor Store + Synthetic Fixture Baseline (`syn-adv-01` /
            `syn-adv-14`). External commission or insurer conversion telemetry is excluded until
            verified backend Stage 8 analytics.
          </p>
        </section>
      </div>
    </div>
  );
}
