"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Inbox,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { formatIstSlotWindow } from "../services/advisorPortalAdapter";
import { useAdvisorPortalStore } from "../store/useAdvisorPortalStore";

export function AdvisorDashboardExperience() {
  const { m } = useAppMessages();
  const activeAdvisorId = useAdvisorPortalStore((s) => s.activeAdvisorId);
  const advisorProfilesById = useAdvisorPortalStore((s) => s.advisorProfilesById);
  const slotsByAdvisor = useAdvisorPortalStore((s) => s.slotsByAdvisor);
  const appointments = useAdvisorPortalStore((s) => s.appointments);
  const followUps = useAdvisorPortalStore((s) => s.followUps);
  const acceptAppointment = useAdvisorPortalStore((s) => s.acceptAppointment);
  const setSelectedCustomerBriefApptId = useAdvisorPortalStore(
    (s) => s.setSelectedCustomerBriefApptId,
  );

  const profile = advisorProfilesById[activeAdvisorId];
  const isVerified = profile?.verificationStatus === "verified";
  const myAppointments = appointments.filter((a) => a.advisorId === activeAdvisorId);
  const openEnquiries = myAppointments.filter((a) => a.status === "requested");
  const confirmedCalls = myAppointments.filter(
    (a) => a.status === "confirmed" || a.status === "rescheduled",
  );
  const mySlots = slotsByAdvisor[activeAdvisorId] ?? [];
  const openSlots = mySlots.filter((s) => !s.isBooked);
  const openFollowUps = followUps.filter(
    (f) => f.advisorId === activeAdvisorId && f.status === "open",
  );

  const kpis = [
    {
      label: m.advisorPortal.openEnquiriesCount,
      value: openEnquiries.length,
      href: "/advisor/enquiries",
      Icon: Inbox,
      hint: "Consent-gated requests",
    },
    {
      label: m.advisorPortal.upcomingIstSlots,
      value: confirmedCalls.length,
      href: "/advisor/appointments",
      Icon: CalendarClock,
      hint: "Asia/Kolkata IST schedule",
    },
    {
      label: m.advisorPortal.openFollowUpsCount,
      value: openFollowUps.length,
      href: "/advisor/follow-ups",
      Icon: ClipboardList,
      hint: "Structured next steps",
    },
    {
      label: m.advisorPortal.openSlotsCount,
      value: isVerified ? openSlots.length : 0,
      href: "/advisor/calendar",
      Icon: CheckCircle2,
      hint: isVerified ? "Publicly bookable" : "Locked pending verification",
    },
  ];

  return (
    <div data-testid="advisor-dashboard-page" className="space-y-6">
      {/* Editorial Advisor Sanctuary Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
        <div className="grid items-stretch lg:grid-cols-12">
          <div className="flex flex-col justify-between gap-4 p-6 sm:p-8 lg:col-span-7">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/8 px-3 py-1 text-[11px] font-semibold text-primary dark:border-accent/30 dark:bg-accent/12 dark:text-accent">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{m.advisorPortal.heroEyebrow}</span>
              </div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {m.advisorPortal.heroTitle}
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                {m.advisorPortal.heroSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/advisor/enquiries"
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span>{m.advisorPortal.navEnquiries}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/advisor/calendar"
                className="inline-flex items-center gap-2 rounded-xl border border-border-interactive bg-surface px-4 py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span>{m.advisorPortal.navCalendar}</span>
              </Link>
              <Link
                href="/advisor/ai"
                className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-surface px-3.5 py-2.5 text-xs font-medium text-foreground transition-colors hover:bg-background"
              >
                <Sparkles className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span>{m.advisorPortal.navAi}</span>
              </Link>
            </div>
          </div>

          <div className="relative min-h-[210px] overflow-hidden border-t border-border/50 bg-[#F7F1EB] lg:col-span-5 lg:min-h-[260px] lg:border-t-0 lg:border-l dark:bg-[#211A1C]">
            <Image
              src="/branding/advisor-portal/hero-advisor-sanctuary.jpg"
              alt="NaviSuRe advisor workspace desk illustration with sunrise window, pocket compass, and ledger"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 42vw"
              className="object-cover object-right opacity-95 dark:opacity-85"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-card/60 via-transparent to-transparent dark:from-card/75" />
          </div>
        </div>
      </section>

      {/* Practice KPI Strip */}
      <section aria-label="Advisor practice summary counters" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map(({ label, value, href, Icon, hint }) => (
          <Link
            key={href}
            href={href}
            className="group rounded-2xl border border-border bg-card p-5 shadow-xs transition-all hover:border-border-interactive hover:shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">{label}</p>
              <Icon className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-3xl font-semibold text-foreground">{value}</p>
            <p className="mt-1 text-[11px] text-muted-foreground group-hover:text-foreground">
              {hint}
            </p>
          </Link>
        ))}
      </section>

      {/* Main Two-Column Practice Cockpit */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Priority Client Enquiries Queue */}
        <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-foreground">
                Priority Consented Enquiries
              </h2>
              <p className="text-xs text-muted-foreground">
                Assigned enquiries strictly bounded to your advisor ownership & customer consent.
              </p>
            </div>
            <Link
              href="/advisor/enquiries"
              className="text-xs font-semibold text-primary hover:underline dark:text-accent"
            >
              View full inbox →
            </Link>
          </div>

          {openEnquiries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              {isVerified
                ? "No pending enquiries awaiting triage right now."
                : "Pending verification advisors do not receive public customer enquiries until Admin approval."}
            </div>
          ) : (
            <div className="space-y-3">
              {openEnquiries.map((appt) => (
                <article
                  key={appt.appointmentId}
                  className="rounded-xl border border-border bg-surface/75 p-4"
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
                    <span className="rounded-full border border-border bg-card px-2.5 py-0.5 text-[11px] font-medium capitalize text-muted-foreground">
                      {appt.connectionStatus.replace(/_/g, " ")}
                    </span>
                  </div>

                  <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
                    {appt.customerNotes}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!isVerified}
                      onClick={() => acceptAppointment(appt.appointmentId)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {!isVerified && <Lock className="h-3 w-3" aria-hidden="true" />}
                      <span>{m.advisorPortal.acceptBooking}</span>
                    </button>
                    <Link
                      href="/advisor/enquiries"
                      onClick={() => setSelectedCustomerBriefApptId(appt.appointmentId)}
                      className="inline-flex items-center gap-1 rounded-lg border border-border-interactive bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-surface"
                    >
                      <span>Review Brief & Options</span>
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Right Column: Today's Confirmed IST Consultations + Follow-Ups */}
        <div className="space-y-6 lg:col-span-5">
          <section className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-foreground">
                Confirmed IST Consultations
              </h2>
              <Link
                href="/advisor/appointments"
                className="text-xs font-medium text-primary hover:underline dark:text-accent"
              >
                Manage →
              </Link>
            </div>
            {confirmedCalls.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No confirmed IST consultations scheduled yet.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {confirmedCalls.map((call) => (
                  <li
                    key={call.appointmentId}
                    className="rounded-xl border border-border bg-surface/75 p-3"
                  >
                    <p className="text-xs font-semibold text-foreground">
                      {call.customerDisplayName}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{call.topic}</p>
                    <p className="mt-1 text-[11px] font-medium text-primary dark:text-accent">
                      {formatIstSlotWindow(call.startsAt, call.endsAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-foreground">
                Open Follow-Up Reminders
              </h2>
              <Link
                href="/advisor/follow-ups"
                className="text-xs font-medium text-primary hover:underline dark:text-accent"
              >
                All notes →
              </Link>
            </div>
            {openFollowUps.length === 0 ? (
              <p className="text-xs text-muted-foreground">No pending advisor follow-up items.</p>
            ) : (
              <ul className="space-y-2.5">
                {openFollowUps.slice(0, 3).map((fu) => (
                  <li key={fu.followUpId} className="rounded-xl border border-border bg-surface/75 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        {fu.customerDisplayName}
                      </span>
                      <span className="rounded-full bg-primary/12 px-2 py-0.5 text-[10px] font-semibold uppercase text-primary dark:bg-accent/15 dark:text-accent">
                        {fu.priority}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {fu.recommendedCustomerAction}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Honest Boundary & Engine Isolation Disclosure */}
      <footer className="rounded-2xl border border-border bg-surface/70 p-4 text-xs leading-relaxed text-muted-foreground">
        <strong className="font-semibold text-foreground">
          Advisory Integrity & Synthetic Boundary:
        </strong>{" "}
        {m.advisorPortal.syntheticDisclosure} Advisors never modify deterministic HLV, Needs
        Approach, or FutureShield financial math and never view unconsented PolicyLens uploads.
      </footer>
    </div>
  );
}
