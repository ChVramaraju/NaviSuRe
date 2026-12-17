"use client";

import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Filter,
  Globe,
  Info,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LOCALE_METADATA, SUPPORTED_LOCALES } from "@navisure/shared-config";
import type { AvailabilitySlot } from "@navisure/shared-types";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { useUiStore } from "@/stores/ui-store";
import { useFinancialIntelligenceStore } from "@/features/financial-intelligence/store/useFinancialIntelligenceStore";
import { DiscoveryHeroBanner } from "@/features/insurance-discovery/components/DiscoveryHeroBanner";
import { useInsuranceDiscoveryStore } from "@/features/insurance-discovery/store/useInsuranceDiscoveryStore";
import { formatDiscoveryCompactInr } from "@/features/insurance-discovery/utils/formatDiscoveryDisplay";
import { useUnifiedAdvisorStore } from "@/features/unified-advisor/store/useUnifiedAdvisorStore";
import { getLiveApiBaseUrl } from "@/services/live-adapter";
import { MOCK_CALCULATION_RUN, SYNTHETIC_PRODUCTS } from "@/services/mock-data";
import type {
  AdvisorSharingPreference,
  AppointmentMeetingMode,
  EnrichedAdvisorProfile,
} from "../model/advisorConnectionTypes";
import {
  CONSULTATION_TOPICS,
  computeDeterministicAdvisorMatch,
} from "../services/advisorConnectionAdapter";
import { useAdvisorConnectionStore } from "../store/useAdvisorConnectionStore";

export interface AdvisorDiscoveryExperienceProps {
  serviceMode: "mock" | "live";
}

function formatIstSlotWindow(slot: AvailabilitySlot): string {
  const start = new Date(slot.startsAt);
  const end = new Date(slot.endsAt);
  const datePart = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(start);
  const timeOpts: Intl.DateTimeFormatOptions = {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  };
  return `${datePart} · ${new Intl.DateTimeFormat("en-IN", timeOpts).format(start)} – ${new Intl.DateTimeFormat("en-IN", timeOpts).format(end)} IST`;
}

export function AdvisorDiscoveryExperience({
  serviceMode,
}: AdvisorDiscoveryExperienceProps) {
  const { m } = useAppMessages();
  const {
    advisors,
    slotsByAdvisor,
    filters,
    appointments,
    bookingBusy,
    conflictAlert,
    lastError,
    lastBookingNotice,
    setFilters,
    resetFilters,
    hydrateLiveAdvisorConnection,
    refreshSlotsForAdvisor,
    clearAlerts,
    bookAppointment,
  } = useAdvisorConnectionStore();

  const liveProducts = useInsuranceDiscoveryStore((s) => s.products);
  const handoffBrief = useUnifiedAdvisorStore((s) => s.handoffBrief);
  const latestRun = useFinancialIntelligenceStore((s) => s.activeRun);
  const savedProductIds = useInsuranceDiscoveryStore((s) => s.shortlistedProductIds);
  const accountLocale = useUiStore((s) => s.locale);

  useEffect(() => {
    if (serviceMode === "live") {
      void hydrateLiveAdvisorConnection();
    }
  }, [serviceMode, hydrateLiveAdvisorConnection]);

  const [profileModalAdvisorId, setProfileModalAdvisorId] = useState<string | null>(null);
  const [bookingAdvisorId, setBookingAdvisorId] = useState<string>("syn-adv-01");
  const [selectedSlotId, setSelectedSlotId] = useState<string>("syn-slot-01");
  const [topic, setTopic] = useState<string>(CONSULTATION_TOPICS[0]);
  const [preferredLanguage, setPreferredLanguage] = useState<string>(accountLocale || "en");
  const [meetingMode, setMeetingMode] = useState<AppointmentMeetingMode>("video_preview");
  const [customerNotes, setCustomerNotes] = useState<string>(
    handoffBrief
      ? `Follow-up from AI Advisor: ${handoffBrief.summaryText.slice(0, 180)}`
      : "",
  );
  const [simulateConflict409, setSimulateConflict409] = useState<boolean>(false);
  const [sharingPreferences, setSharingPreferences] = useState<AdvisorSharingPreference>({
    shareFinancialGapSummary: true,
    sharePreferredHorizonAndDependents: true,
    shareShortlistedPlans: true,
  });

  const allSpecializations = useMemo(() => {
    const set = new Set<string>();
    for (const adv of advisors) {
      for (const spec of adv.specializations) {
        set.add(spec);
      }
    }
    return Array.from(set).sort();
  }, [advisors]);

  const filteredAdvisors = useMemo(() => {
    const q = filters.query.trim().toLowerCase();
    return advisors.filter((adv) => {
      if (filters.verifiedOnly && adv.verificationStatus !== "verified") return false;
      if (filters.availableOnly && adv.availableSlotCount === 0) return false;
      if (
        filters.specialization &&
        !adv.specializations.some((s) => s.toLowerCase() === filters.specialization.toLowerCase())
      ) {
        return false;
      }
      if (
        filters.language &&
        !adv.languages.includes(filters.language as EnrichedAdvisorProfile["languages"][number])
      ) {
        return false;
      }
      if (q) {
        const hay = [
          adv.fullName,
          adv.cityRegion,
          ...adv.specializations,
          ...adv.languages,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [advisors, filters]);

  const activeBookingAdvisor = useMemo(
    () => advisors.find((a) => a.advisorId === bookingAdvisorId) ?? advisors[0] ?? null,
    [advisors, bookingAdvisorId],
  );

  const profileModalAdvisor = useMemo(
    () => advisors.find((a) => a.advisorId === profileModalAdvisorId) ?? null,
    [advisors, profileModalAdvisorId],
  );

  const activeSlots = useMemo(
    () => (activeBookingAdvisor ? (slotsByAdvisor[activeBookingAdvisor.advisorId] ?? []) : []),
    [activeBookingAdvisor, slotsByAdvisor],
  );

  const effectiveGap =
    latestRun?.protectionGapInr ??
    (serviceMode === "live" ? null : MOCK_CALCULATION_RUN.protectionGapInr);

  const sharedContextSummary = useMemo(() => {
    const parts: string[] = [];
    if (sharingPreferences.shareFinancialGapSummary) {
      parts.push(
        effectiveGap !== null
          ? `Protection Gap ${formatDiscoveryCompactInr(effectiveGap)} (${latestRun ? (serviceMode === "live" ? "Verified Engine" : "Customer Preview") : "Sample Demo Run"})`
          : "Protection Gap analysis pending in Financial Health",
      );
    }
    if (sharingPreferences.sharePreferredHorizonAndDependents) {
      parts.push("Dependents & Horizon scope shared");
    }
    if (sharingPreferences.shareShortlistedPlans) {
      const catalogSource = serviceMode === "live" ? liveProducts : SYNTHETIC_PRODUCTS;
      const names = catalogSource
        .filter((p) => savedProductIds.includes(p.productId))
        .map((p) => p.productName)
        .slice(0, 3);
      parts.push(
        names.length > 0
          ? `Shortlisted plans: ${names.join(", ")}`
          : "Shortlisted plans: None selected yet",
      );
    }
    return parts.length > 0
      ? parts.join(" · ")
      : "Minimal Contact Scope Only — No financial summary or plans shared.";
  }, [effectiveGap, latestRun, liveProducts, savedProductIds, serviceMode, sharingPreferences]);

  const handleSelectAdvisorForBooking = (adv: EnrichedAdvisorProfile) => {
    clearAlerts();
    setBookingAdvisorId(adv.advisorId);
    const openSlot = (slotsByAdvisor[adv.advisorId] ?? []).find((s) => !s.isBooked);
    setSelectedSlotId(openSlot?.slotId ?? "");
  };

  const handleBookingSubmit = async (requestModeOnly: boolean) => {
    if (!activeBookingAdvisor) return;
    await bookAppointment({
      advisorId: activeBookingAdvisor.advisorId,
      slotId: selectedSlotId,
      topic,
      preferredLanguage,
      meetingMode,
      customerNotes,
      sharingPreferences,
      sharedContextSummary,
      requestModeOnly,
      simulateConflict409,
      options: {
        serviceMode,
        liveApiBaseUrl: getLiveApiBaseUrl(),
      },
    });
  };

  const handleDeclineSharing = () => {
    setSharingPreferences({
      shareFinancialGapSummary: false,
      sharePreferredHorizonAndDependents: false,
      shareShortlistedPlans: false,
    });
  };

  return (
    <div className="space-y-6">
      <DiscoveryHeroBanner
        badgeLabel={m.advisors.badge}
        title={m.advisors.title}
        description={m.advisors.subtitle}
        imageSrc="/branding/customer-workspace/hero-advisor-connect.jpg"
        imageAlt="Illustrated human insurance advisor meeting a family with calm transparency"
        asideBadge={
          <StatusBadge tone="neutral">
            {serviceMode === "mock"
              ? "15 Synthetic Advisors · Local Preview"
              : "Live Booking Boundary Enforced"}
          </StatusBadge>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/appointments">
              <Button type="button" size="sm" variant="primary" data-testid="nav-to-appointments">
                <Calendar className="h-4 w-4" aria-hidden="true" />
                {m.advisors.myAppointments} ({appointments.length})
              </Button>
            </Link>
            <Link href="/advisor-ai">
              <Button type="button" size="sm" variant="secondary">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {m.advisors.askAiFirst}
              </Button>
            </Link>
          </div>
        }
      />

      {handoffBrief && (
        <section
          className="rounded-2xl border border-accent/40 bg-card/90 p-4 shadow-sm"
          data-testid="ai-handoff-context-banner"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <StatusBadge tone="accent">Prepared AI Handoff Context</StatusBadge>
                <span className="text-xs text-muted-foreground">
                  Prepared {new Date(handoffBrief.createdAt).toLocaleTimeString("en-IN")} IST
                </span>
              </div>
              <p className="text-sm text-foreground">{handoffBrief.summaryText}</p>
            </div>
            <Link
              href="/advisor-ai"
              className="text-xs font-medium text-primary underline underline-offset-4 dark:text-accent"
            >
              Return to AI Thread
            </Link>
          </div>
        </section>
      )}

      {/* Filter Bar */}
      <section
        aria-label="Filter advisors"
        className="rounded-3xl border border-border/80 bg-card/95 p-5 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-4">
            <label htmlFor="adv-search" className="sr-only">
              Search advisors
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                id="adv-search"
                type="search"
                value={filters.query}
                onChange={(e) => setFilters({ query: e.target.value })}
                placeholder="Search name, city, specialization..."
                className="w-full rounded-xl border border-border bg-surface py-2 pl-9 pr-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="adv-spec" className="sr-only">
              Specialization filter
            </label>
            <select
              id="adv-spec"
              value={filters.specialization}
              onChange={(e) => setFilters({ specialization: e.target.value })}
              className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">All Specializations</option>
              {allSpecializations.map((spec) => (
                <option key={spec} value={spec}>
                  {spec}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="adv-lang" className="sr-only">
              Language filter
            </label>
            <select
              id="adv-lang"
              value={filters.language}
              onChange={(e) => setFilters({ language: e.target.value })}
              className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">All Languages</option>
              {SUPPORTED_LOCALES.map((loc) => (
                <option key={loc} value={loc}>
                  {LOCALE_METADATA[loc].englishName} ({LOCALE_METADATA[loc].nativeName})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-end md:col-span-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetFilters}
              data-testid="advisor-reset-filters"
            >
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </Button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <label className="inline-flex cursor-pointer items-center gap-2 text-foreground">
            <input
              type="checkbox"
              checked={filters.verifiedOnly}
              onChange={(e) => setFilters({ verifiedOnly: e.target.checked })}
              className="h-4 w-4 rounded border-border accent-primary"
            />
            Verified synthetic advisors only
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 text-foreground">
            <input
              type="checkbox"
              checked={filters.availableOnly}
              onChange={(e) => setFilters({ availableOnly: e.target.checked })}
              className="h-4 w-4 rounded border-border accent-primary"
            />
            With open IST slots only
          </label>
          <span className="ml-auto font-medium text-foreground" data-testid="advisor-count-label">
            Showing {filteredAdvisors.length} of {advisors.length} synthetic advisors
          </span>
        </div>
      </section>

      {/* Main Split: Advisor Cards + Active Booking & Context Sharing Drawer/Panel */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Directory List */}
        <section aria-label="Advisor directory" className="space-y-4 xl:col-span-7">
          {filteredAdvisors.length === 0 ? (
            <div
              className="rounded-3xl border border-border bg-card p-8 text-center"
              data-testid="advisor-empty-state"
            >
              <Users className="mx-auto h-10 w-10 text-muted-foreground" aria-hidden="true" />
              <h2 className="mt-3 text-lg font-semibold text-foreground">
                No advisors match your current filters
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Reset language or specialization filters to browse all 15 synthetic advisor fixtures.
              </p>
              <Button type="button" variant="secondary" className="mt-4" onClick={resetFilters}>
                Show All 15 Advisors
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredAdvisors.map((advisor) => {
                const isSelected = activeBookingAdvisor?.advisorId === advisor.advisorId;
                const isVerified = advisor.verificationStatus === "verified";
                const match = computeDeterministicAdvisorMatch({
                  advisor,
                  preferredLanguage: filters.language || preferredLanguage,
                  desiredSpecialization: filters.specialization || "",
                });

                return (
                  <article
                    key={advisor.advisorId}
                    data-testid={`advisor-card-${advisor.advisorId}`}
                    className={`flex flex-col justify-between rounded-3xl border p-5 transition-colors ${
                      isSelected
                        ? "border-primary bg-card shadow-md ring-1 ring-primary/30"
                        : "border-border/80 bg-card/95 shadow-sm hover:border-primary/40"
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h2 className="font-serif text-lg font-bold text-foreground">
                            {advisor.fullName}
                          </h2>
                          <p className="text-xs text-muted-foreground">
                            {advisor.cityRegion} · {advisor.yearsExperience} yrs experience
                          </p>
                        </div>
                        <StatusBadge tone={isVerified ? "success" : "warning"}>
                          {isVerified ? "Verified Synthetic" : "Pending Verification"}
                        </StatusBadge>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 font-medium text-foreground">
                          <Star className="h-3 w-3 text-accent" aria-hidden="true" />
                          {advisor.yearsExperience} yrs
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-muted-foreground">
                          <Globe className="h-3 w-3" aria-hidden="true" />
                          {advisor.languages.map((l) => l.toUpperCase()).join(", ")}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-muted-foreground">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {isVerified
                            ? `${advisor.availableSlotCount} open IST slot(s)`
                            : "Slots locked"}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {advisor.specializations.map((spec) => (
                          <span
                            key={spec}
                            className="rounded-lg border border-border/70 bg-surface/80 px-2 py-0.5 text-[11px] font-medium text-foreground"
                          >
                            {spec}
                          </span>
                        ))}
                      </div>

                      {/* Deterministic Match Reasons */}
                      <div className="rounded-2xl border border-border/70 bg-surface/60 p-3 text-xs">
                        <div className="flex items-center justify-between font-semibold text-foreground">
                          <span>Deterministic Local Match</span>
                          <span className="text-primary dark:text-accent">{match.score}/100</span>
                        </div>
                        <ul className="mt-1.5 space-y-0.5 text-[11px] text-muted-foreground">
                          {match.reasons.slice(0, 3).map((reason) => (
                            <li key={reason}>• {reason}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 pt-3 border-t border-border/60">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setProfileModalAdvisorId(advisor.advisorId)}
                        data-testid={`advisor-profile-btn-${advisor.advisorId}`}
                      >
                        View Profile
                      </Button>

                      {isVerified ? (
                        <Button
                          type="button"
                          variant={isSelected ? "primary" : "secondary"}
                          size="sm"
                          className="ml-auto"
                          onClick={() => handleSelectAdvisorForBooking(advisor)}
                          data-testid={`advisor-select-btn-${advisor.advisorId}`}
                        >
                          {isSelected ? "Selected for Booking" : "Select & Book Slot"}
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      ) : (
                        <span
                          className="ml-auto inline-flex items-center gap-1 rounded-xl border border-warning/40 bg-warning/10 px-2.5 py-1.5 text-[11px] font-medium text-foreground"
                          data-testid={`advisor-unverified-lock-${advisor.advisorId}`}
                        >
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          Verification Required
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Booking & Context Sharing Panel */}
        <aside aria-label="Appointment booking workbench" className="xl:col-span-5">
          <div className="sticky top-24 space-y-4 rounded-3xl border border-border/80 bg-card/95 p-5 shadow-md">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/70 pb-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-primary dark:text-accent">
                  Local Preview Slot Booking
                </p>
                <h2 className="font-serif text-xl font-bold text-foreground">
                  {activeBookingAdvisor
                    ? `Book with ${activeBookingAdvisor.fullName}`
                    : "Select a Verified Advisor"}
                </h2>
                {activeBookingAdvisor && (
                  <p className="text-xs text-muted-foreground">
                    {activeBookingAdvisor.cityRegion} · Synthetic Directory Fixture
                  </p>
                )}
              </div>
              <StatusBadge tone="neutral">Asia/Kolkata (IST)</StatusBadge>
            </div>

            {conflictAlert && (
              <div
                role="alert"
                data-testid="booking-conflict-alert"
                className="rounded-2xl border border-warning/60 bg-warning/15 p-3.5 text-xs text-foreground"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="font-semibold">409 Conflict — Slot Automatically Refreshed</p>
                    <p>{conflictAlert}</p>
                    <p className="text-muted-foreground">
                      Please select one of the newly refreshed open IST slots below and submit again.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {lastError && (
              <div
                role="alert"
                data-testid="booking-error-alert"
                className="rounded-2xl border border-danger/60 bg-danger/15 p-3.5 text-xs text-foreground"
              >
                <p className="font-semibold">Booking Unavailable</p>
                <p className="mt-0.5">{lastError}</p>
              </div>
            )}

            {lastBookingNotice && (
              <div
                role="status"
                data-testid="booking-success-alert"
                className="rounded-2xl border border-success/50 bg-success/15 p-3.5 text-xs text-foreground"
              >
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                  <div className="space-y-1.5">
                    <p className="font-semibold">{lastBookingNotice}</p>
                    <Link
                      href="/appointments"
                      data-testid="booking-success-view-appointments"
                      className="inline-flex items-center gap-1 font-semibold text-primary underline underline-offset-4 dark:text-accent"
                    >
                      Open My Appointments & Manage Slot
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>
            )}

            {activeBookingAdvisor && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="booking-topic"
                      className="mb-1 block text-xs font-medium text-foreground"
                    >
                      Consultation Topic
                    </label>
                    <select
                      id="booking-topic"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {CONSULTATION_TOPICS.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="booking-language"
                      className="mb-1 block text-xs font-medium text-foreground"
                    >
                      Preferred Discussion Language
                    </label>
                    <select
                      id="booking-language"
                      value={preferredLanguage}
                      onChange={(e) => setPreferredLanguage(e.target.value)}
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {activeBookingAdvisor.languages.map((loc) => (
                        <option key={loc} value={loc}>
                          {LOCALE_METADATA[loc as keyof typeof LOCALE_METADATA]?.englishName ??
                            loc.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Meeting Mode */}
                <fieldset>
                  <legend className="mb-1 text-xs font-medium text-foreground">
                    Preferred Consultation Mode (Local Label Only)
                  </legend>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { value: "video_preview", label: "Video (Preview)" },
                        { value: "phone_preview", label: "Phone (Preview)" },
                        { value: "in_person_preview", label: "In-Person (Preview)" },
                      ] as const
                    ).map((mode) => (
                      <button
                        key={mode.value}
                        type="button"
                        onClick={() => setMeetingMode(mode.value)}
                        className={`rounded-xl border px-2.5 py-2 text-xs font-medium transition-colors ${
                          meetingMode === mode.value
                            ? "border-primary bg-primary/15 text-primary dark:border-accent dark:bg-accent/15 dark:text-accent"
                            : "border-border bg-surface text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </fieldset>

                {/* IST Slot Calendar */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-xs font-medium text-foreground">
                      Available IST Slots
                    </span>
                    <button
                      type="button"
                      onClick={() => refreshSlotsForAdvisor(activeBookingAdvisor.advisorId)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline dark:text-accent"
                      data-testid="refresh-slots-btn"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      Refresh Slots
                    </button>
                  </div>

                  {activeSlots.length === 0 ? (
                    <p className="rounded-xl border border-border bg-surface p-3 text-xs text-muted-foreground">
                      No open slots available for this advisor right now.
                    </p>
                  ) : (
                    <div className="space-y-2" role="radiogroup" aria-label="IST Availability Slots">
                      {activeSlots.map((slot) => {
                        const checked = selectedSlotId === slot.slotId;
                        return (
                          <button
                            key={slot.slotId}
                            type="button"
                            disabled={slot.isBooked}
                            onClick={() => setSelectedSlotId(slot.slotId)}
                            data-testid={`slot-option-${slot.slotId}`}
                            className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                              slot.isBooked
                                ? "cursor-not-allowed border-border/50 bg-surface/40 text-muted-foreground line-through opacity-65"
                                : checked
                                  ? "border-primary bg-primary/15 font-semibold text-foreground ring-1 ring-primary/40"
                                  : "border-border bg-surface text-foreground hover:border-primary/50"
                            }`}
                          >
                            <span>{formatIstSlotWindow(slot)}</span>
                            <span className="text-[11px] font-medium">
                              {slot.isBooked ? "Already Booked" : checked ? "Selected" : "Open"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Sharing Privacy Review */}
                <div className="rounded-2xl border border-border/80 bg-surface/70 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <ShieldCheck className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
                      What Information Will Be Shared
                    </div>
                    <button
                      type="button"
                      onClick={handleDeclineSharing}
                      className="text-[11px] font-medium text-primary hover:underline dark:text-accent"
                      data-testid="decline-context-sharing-btn"
                    >
                      Decline Financial Sharing
                    </button>
                  </div>

                  <div className="space-y-3 text-xs text-foreground">
                    <label className="flex min-h-6 cursor-pointer items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={sharingPreferences.shareFinancialGapSummary}
                        onChange={(e) =>
                          setSharingPreferences((p) => ({
                            ...p,
                            shareFinancialGapSummary: e.target.checked,
                          }))
                        }
                        className="h-5 w-5 shrink-0 accent-primary"
                      />
                      Share HLV / Needs protection gap summary
                    </label>
                    <label className="flex min-h-6 cursor-pointer items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={sharingPreferences.sharePreferredHorizonAndDependents}
                        onChange={(e) =>
                          setSharingPreferences((p) => ({
                            ...p,
                            sharePreferredHorizonAndDependents: e.target.checked,
                          }))
                        }
                        className="h-5 w-5 shrink-0 accent-primary"
                      />
                      Share dependent count & cover horizon goals
                    </label>
                    <label className="flex min-h-6 cursor-pointer items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={sharingPreferences.shareShortlistedPlans}
                        onChange={(e) =>
                          setSharingPreferences((p) => ({
                            ...p,
                            shareShortlistedPlans: e.target.checked,
                          }))
                        }
                        className="h-5 w-5 shrink-0 accent-primary"
                      />
                      Share shortlisted synthetic insurance products ({savedProductIds.length})
                    </label>
                  </div>

                  <p
                    className="rounded-xl border border-border/60 bg-card px-2.5 py-2 text-[11px] text-muted-foreground"
                    data-testid="shared-context-preview"
                  >
                    <strong className="text-foreground">Scope Preview:</strong> {sharedContextSummary}
                  </p>
                </div>

                {/* Notes + 409 Conflict Test Switch */}
                <div>
                  <label
                    htmlFor="booking-notes"
                    className="mb-1 block text-xs font-medium text-foreground"
                  >
                    Questions or Context Notes (Optional, max 500 chars)
                  </label>
                  <textarea
                    id="booking-notes"
                    rows={2}
                    maxLength={500}
                    value={customerNotes}
                    onChange={(e) => setCustomerNotes(e.target.value)}
                    placeholder="E.g., Want clarity on pure term vs TROP exclusions before comparing plans..."
                    className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>

                {serviceMode === "mock" && (
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-warning/60 bg-warning/10 px-3 py-2 text-xs text-foreground">
                    <input
                      type="checkbox"
                      checked={simulateConflict409}
                      onChange={(e) => setSimulateConflict409(e.target.checked)}
                      data-testid="simulate-409-checkbox"
                      className="h-4 w-4 accent-primary"
                    />
                    Simulate HTTP 409 slot-taken race condition on submit (tests auto-refresh)
                  </label>
                )}

                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button
                    type="button"
                    disabled={bookingBusy || !selectedSlotId}
                    onClick={() => void handleBookingSubmit(false)}
                    data-testid="confirm-booking-btn"
                    className="flex-1"
                  >
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                    {bookingBusy ? "Submitting..." : "Confirm Slot (Local Preview)"}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={bookingBusy || !selectedSlotId}
                    onClick={() => void handleBookingSubmit(true)}
                    data-testid="request-connection-btn"
                  >
                    Submit Request Only
                  </Button>
                </div>

                <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Local Preview booking validates via shared `bookingRequestSchema` in-memory. Authoritative double-booking prevention runs in Stage 8 PostgreSQL transactions.
                  </span>
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Advisor Profile Inspection Dialog */}
      {profileModalAdvisor && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="advisor-profile-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-border/70 pb-3">
              <div>
                <StatusBadge tone="neutral">Synthetic Advisor Fixture Profile</StatusBadge>
                <h2
                  id="advisor-profile-dialog-title"
                  className="mt-2 font-serif text-2xl font-bold text-foreground"
                >
                  {profileModalAdvisor.fullName}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {profileModalAdvisor.cityRegion} · {profileModalAdvisor.yearsExperience} years
                  experience
                </p>
              </div>
              <button
                type="button"
                aria-label="Close advisor profile dialog"
                onClick={() => setProfileModalAdvisorId(null)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface hover:text-foreground"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              <p className="text-foreground">{profileModalAdvisor.syntheticBio}</p>
              <div className="rounded-2xl border border-border bg-surface/70 p-3.5">
                <p className="text-xs font-semibold text-foreground">Guidance Approach</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {profileModalAdvisor.guidanceApproach}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-foreground">Specializations & Languages</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {profileModalAdvisor.specializations.join(" · ")} — Speaks{" "}
                  {profileModalAdvisor.languages.map((l) => l.toUpperCase()).join(", ")}
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-border/70 pt-4">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setProfileModalAdvisorId(null)}
              >
                Close
              </Button>
              {profileModalAdvisor.verificationStatus === "verified" && (
                <Button
                  type="button"
                  onClick={() => {
                    handleSelectAdvisorForBooking(profileModalAdvisor);
                    setProfileModalAdvisorId(null);
                  }}
                >
                  Select for Booking
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
