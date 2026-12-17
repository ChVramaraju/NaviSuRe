"use client";

import type { InsuranceProduct } from "@navisure/shared-types";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  FilterX,
  Lock,
  Plus,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { getNaviSureService } from "@/services/service-provider";
import { useHydratedDiscoveryContext } from "../hooks/useHydratedDiscoveryContext";
import {
  applyCatalogFiltersAndSort,
  evaluateCatalogEligibilityAndSuitability,
} from "../model/evaluateDiscoveryEligibility";
import {
  INDIA_LICENSED_INSURER_READINESS_SLOTS,
  SYNTHETIC_INSURER_DIRECTORY,
} from "../model/syntheticCatalogOverlay";
import type {
  CatalogSortOption,
  DeterministicEligibilityAuditRow,
} from "../model/insuranceDiscoveryTypes";
import { useInsuranceDiscoveryStore } from "../store/useInsuranceDiscoveryStore";
import {
  CATEGORY_EDITORIAL_MAP,
  formatDiscoveryCompactInr,
  formatDiscoveryInr,
  resolveDiscoveryAdapterOptions,
} from "../utils/formatDiscoveryDisplay";
import { D2ConsentGateCard } from "./D2ConsentGateCard";
import { DiscoveryHeroBanner } from "./DiscoveryHeroBanner";
import { ProductDossierSheet } from "./ProductDossierSheet";

const CATEGORY_ORDER: InsuranceProduct["category"][] = [
  "pure_term",
  "term_return_of_premium",
  "whole_life",
  "savings_hybrid",
];

export interface ProductCatalogExperienceProps {
  serviceMode: "mock" | "live";
  hasLiveAuthSession?: boolean;
}

export function ProductCatalogExperience({
  serviceMode,
  hasLiveAuthSession = false,
}: ProductCatalogExperienceProps) {
  const { locale, m } = useAppMessages();
  const router = useRouter();
  const pathname = usePathname() ?? "/products";
  const searchParams = useSearchParams();
  const activePlanParam = searchParams.get("plan");
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [insurerReadinessOpen, setInsurerReadinessOpen] = useState(false);
  const [clientAuthActive, setClientAuthActive] = useState(hasLiveAuthSession);

  useEffect(() => {
    if (serviceMode !== "live" || hasLiveAuthSession) return;
    let active = true;
    getNaviSureService()
      .getCurrentSession()
      .then((s) => {
        if (active && s) setClientAuthActive(true);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [serviceMode, hasLiveAuthSession]);

  const effectiveLiveAuth = hasLiveAuthSession || clientAuthActive;

  const {
    products,
    insurers,
    filters,
    shortlistedProductIds,
    requestedMode,
    capabilityFeedback,
    setRequestedMode,
    setFilters,
    resetFilters,
    toggleShortlistProduct,
    loadCatalog,
  } = useInsuranceDiscoveryStore();

  const isAuthenticatedSession = serviceMode === "mock" ? true : effectiveLiveAuth;

  const { consentGuards, context } = useHydratedDiscoveryContext({
    isAuthenticatedSession,
    serviceMode,
  });

  const adapterOptions = useMemo(
    () => resolveDiscoveryAdapterOptions(serviceMode),
    [serviceMode],
  );

  useEffect(() => {
    if (serviceMode === "live" && capabilityFeedback.catalog.status === "idle") {
      void loadCatalog(adapterOptions);
    }
  }, [serviceMode, capabilityFeedback.catalog.status, loadCatalog, adapterOptions]);

  // Customer-mode overlay: deterministic audit strictly gated on D1 + D2 suitability consent
  const customerOverlayRun = useMemo(() => {
    if (
      context.mode !== "authenticated_customer" ||
      !consentGuards.personalizedRecommendationsAllowed
    ) {
      return null;
    }
    return evaluateCatalogEligibilityAndSuitability({
      products,
      context,
      aiAdvisoryGranted: consentGuards.aiAdvisoryGranted,
    });
  }, [context, consentGuards, products]);

  const auditByProductId = useMemo(() => {
    const map = new Map<string, DeterministicEligibilityAuditRow>();
    if (!customerOverlayRun) return map;
    for (const row of customerOverlayRun.hardFilterAudit) {
      map.set(row.productId, row);
    }
    return map;
  }, [customerOverlayRun]);

  const rankByProductId = useMemo(() => {
    const map = new Map<string, number>();
    if (!customerOverlayRun) return map;
    for (const rec of customerOverlayRun.recommendations) {
      map.set(rec.product.productId, rec.rank);
    }
    return map;
  }, [customerOverlayRun]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<InsuranceProduct["category"], number>();
    for (const p of products) {
      counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
    }
    return counts;
  }, [products]);

  const visibleProducts = useMemo(
    () =>
      applyCatalogFiltersAndSort(
        products,
        filters,
        context.mode === "authenticated_customer" && consentGuards.personalizedRecommendationsAllowed
          ? auditByProductId
          : undefined,
        rankByProductId,
      ),
    [
      products,
      filters,
      context.mode,
      consentGuards.personalizedRecommendationsAllowed,
      auditByProductId,
      rankByProductId,
    ],
  );

  const selectedDossierProduct = useMemo(() => {
    if (!activePlanParam) return null;
    return products.find((p) => p.productId === activePlanParam) ?? null;
  }, [activePlanParam, products]);

  const openPlanDossier = (productId: string) => {
    const next = new URLSearchParams(searchParams.toString());
    next.set("plan", productId);
    router.push(`${pathname}?${next.toString()}`, { scroll: false });
  };

  const closePlanDossier = () => {
    const next = new URLSearchParams(searchParams.toString());
    next.delete("plan");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const toggleCategory = (cat: InsuranceProduct["category"]) => {
    const exists = filters.categories.includes(cat);
    const nextCats = exists
      ? filters.categories.filter((c) => c !== cat)
      : [...filters.categories, cat];
    setFilters({ categories: nextCats });
  };

  const toggleInsurer = (insurerId: string) => {
    const exists = filters.insurerIds.includes(insurerId);
    const nextInsurers = exists
      ? filters.insurerIds.filter((id) => id !== insurerId)
      : [...filters.insurerIds, insurerId];
    setFilters({ insurerIds: nextInsurers });
  };

  const activeFilterCount =
    filters.categories.length +
    filters.insurerIds.length +
    (filters.maxIndicativeAnnualPremiumInr !== null ? 1 : 0) +
    (filters.minSumAssuredInr !== null ? 1 : 0);

  const shortlistedProducts = useMemo(
    () =>
      shortlistedProductIds
        .map((id) => products.find((p) => p.productId === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p)),
    [shortlistedProductIds, products],
  );

  return (
    <div className="space-y-6 pb-10" data-testid="product-catalog-experience">
      {/* Editorial Hero Banner */}
      <DiscoveryHeroBanner
        badgeLabel={locale === "en" ? "PROD-003 · Life Protection Catalogue" : m.discovery.navProducts}
        title={locale === "en" ? "Explore Insurance With Structural Clarity" : m.discovery.catalogTitle}
        description="Browse documented protection categories, transparent coverage limits, verified vs. unverified insurer metrics, and shortlist up to four plans side-by-side without sales pressure."
        imageSrc="/branding/discovery/hero-catalog-sanctuary.jpg"
        imageAlt="Architectural burgundy sanctuary sheltering a modern family walking down a warm golden sunlit pathway"
        asideBadge={
          (() => {
            const liveCount = products.filter((p) => !p.isSyntheticFixture).length;
            const synthCount = products.filter((p) => p.isSyntheticFixture).length;
            if (liveCount > 0 && synthCount > 0) {
              return (
                <StatusBadge tone="accent">
                  {liveCount} Live Verified · {synthCount} Synthetic Demo
                </StatusBadge>
              );
            }
            return (
              <StatusBadge tone={liveCount > 0 ? "success" : "warning"}>
                {serviceMode === "live"
                  ? liveCount > 0
                    ? `${liveCount} Live Verified Plans`
                    : "0 Live Published Plans"
                  : `${products.length} Synthetic Demo Products`}
              </StatusBadge>
            );
          })()
        }
        actions={
          <>
            <Link
              href="/recommendations"
              data-testid="catalog-goto-recommendations"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-92"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{m.discovery.navRecommendations}</span>
            </Link>
            <Link
              href="/compare"
              data-testid="catalog-goto-compare"
              className="inline-flex items-center gap-2 rounded-xl border border-border-interactive bg-card/90 px-4 py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-card"
            >
              <Scale className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              <span>
                {m.discovery.navCompare} ({shortlistedProductIds.length})
              </span>
            </Link>
          </>
        }
      />

      {/* D1 Strict Anonymous vs Customer Discovery Mode Bar */}
      <section
        aria-label="Catalog privacy mode switcher"
        data-testid="catalog-privacy-mode-bar"
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card/90 p-4 shadow-xs"
      >
        <div className="flex items-start gap-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface text-primary dark:text-accent">
            {context.mode === "anonymous_public" ? (
              <Eye className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
          <div className="space-y-0.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-foreground">
                {context.mode === "anonymous_public"
                  ? "Anonymous Public Browsing Active (D1 Zero PII Mode)"
                  : "Customer Discovery Context Active"}
              </strong>
              <StatusBadge tone={context.mode === "anonymous_public" ? "neutral" : "accent"}>
                {context.mode === "anonymous_public" ? "Public Safe" : "Customer Overlay"}
              </StatusBadge>
            </div>
            <p className="text-muted-foreground">
              {context.mode === "anonymous_public"
                ? "Public browsing strictly hides personal age, F3 protection gap, and budget metrics. Switch to Customer Overlay to preview eligibility indicators."
                : consentGuards.personalizedRecommendationsAllowed
                  ? `Showing deterministic eligibility checks against Age ${context.customerAge ?? "Unknown"} & Gap ${formatDiscoveryCompactInr(context.targetCoverGapInr)}.`
                  : "Customer Overlay selected — grant D2 Suitability consent below to activate personalized eligibility badges."}
            </p>
          </div>
        </div>

        <div
          role="group"
          aria-label="Select discovery context mode"
          className="inline-flex rounded-xl border border-border-interactive/80 bg-surface p-1 text-xs"
        >
          <button
            type="button"
            data-testid="mode-switch-public"
            onClick={() => setRequestedMode("anonymous_public")}
            className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
              requestedMode === "anonymous_public"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Public Browse
          </button>
          <button
            type="button"
            data-testid="mode-switch-customer"
            disabled={!isAuthenticatedSession}
            onClick={() => setRequestedMode("authenticated_customer")}
            className={`rounded-lg px-3 py-1.5 font-semibold transition-colors disabled:opacity-50 ${
              requestedMode === "authenticated_customer"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Customer Overlay
          </button>
        </div>
      </section>

      {requestedMode === "authenticated_customer" &&
      !consentGuards.personalizedRecommendationsAllowed ? (
        <D2ConsentGateCard
          title="Unlock Personalized Catalog Eligibility Badges"
          description="Public catalog browsing requires no optional consent. Enabling personalized eligibility overlays requires your explicit opt-in under D2 Option A."
          requiredPurposes={["insurance_suitability_matching"]}
          serviceMode={serviceMode}
          testId="catalog-suitability-consent-gate"
        />
      ) : null}

      {/* Live Catalog Failure Alert (Zero Mock Fallback) */}
      {capabilityFeedback.catalog.status === "error" ? (
        <div
          role="alert"
          data-testid="catalog-live-error-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-interactive bg-[var(--nsr-error-bg)] p-4 text-xs text-[var(--nsr-error-text)]"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{capabilityFeedback.catalog.message}</span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => void loadCatalog(adapterOptions)}
          >
            Retry Live Catalog
          </Button>
        </div>
      ) : null}

      {/* Editorial Product Categories Grid (4 visual vignettes) */}
      <section aria-label="Insurance product categories" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-medium text-foreground">
            Browse by Structural Category
          </h2>
          {filters.categories.length > 0 ? (
            <button
              type="button"
              onClick={() => setFilters({ categories: [] })}
              className="text-xs font-semibold text-primary underline underline-offset-2 dark:text-accent"
            >
              Show All Categories
            </button>
          ) : null}
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {CATEGORY_ORDER.map((categoryKey) => {
            const meta = CATEGORY_EDITORIAL_MAP[categoryKey];
            const isSelected = filters.categories.includes(categoryKey);
            const count = categoryCounts.get(categoryKey) ?? 0;

            return (
              <button
                key={categoryKey}
                type="button"
                data-testid={`category-card-${categoryKey}`}
                aria-pressed={isSelected}
                onClick={() => toggleCategory(categoryKey)}
                className={`group flex flex-col overflow-hidden rounded-2xl border text-left transition-all ${
                  isSelected
                    ? "border-primary bg-card shadow-md ring-2 ring-primary/30 dark:border-accent dark:ring-accent/30"
                    : "border-border bg-card/85 hover:border-border-interactive hover:bg-card"
                }`}
              >
                <div className="relative aspect-[3/2] w-full overflow-hidden bg-surface">
                  <Image
                    src={meta.imageSrc}
                    alt={meta.imageAlt}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/25 to-transparent"
                  />
                  <span className="absolute right-2.5 bottom-2.5 rounded-full bg-[#171213]/75 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#FFFDFB] backdrop-blur-xs">
                    {count} {count === 1 ? "Plan" : "Plans"}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between gap-1.5 p-3.5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-base font-medium text-foreground">
                        {meta.shortLabel}
                      </h3>
                      {isSelected ? (
                        <Check
                          className="h-4 w-4 text-primary dark:text-accent"
                          aria-hidden="true"
                        />
                      ) : null}
                    </div>
                    <p className="mt-1 text-[11.5px] leading-snug text-muted-foreground">
                      {meta.tagline}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Official Indian Insurers & Provenance Registry Banner */}
      <section
        aria-label="Insurer registry and provenance tiers"
        data-testid="insurer-readiness-section"
        className="rounded-2xl border border-border bg-card/90 p-4 shadow-xs text-xs space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Building2 className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            <strong className="text-foreground">
              {serviceMode === "live"
                ? `Official Indian Life Insurers (${insurers.length})`
                : "Real-Insurer Contract Readiness & Verification Provenance"}
            </strong>
            <StatusBadge tone="neutral">6-Tier Source Attribution</StatusBadge>
          </div>
          <button
            type="button"
            aria-expanded={insurerReadinessOpen}
            data-testid="toggle-insurer-readiness"
            onClick={() => setInsurerReadinessOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 font-semibold text-primary underline underline-offset-2 dark:text-accent"
          >
            <span>
              {insurerReadinessOpen
                ? "Hide Insurer Directory"
                : serviceMode === "live"
                  ? `Inspect Registered Indian Insurers (${insurers.length})`
                  : "Inspect Licensed Indian Insurer Slots (5 Pending)"}
            </span>
            {insurerReadinessOpen ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        {insurerReadinessOpen ? (
          <div className="space-y-3 border-t border-border/60 pt-3">
            <p className="text-muted-foreground">
              NaviSuRe supports <strong>Officially Verified</strong>,{" "}
              <strong>Insurer-Provided</strong>, <strong>Document-Extracted</strong>,{" "}
              <strong>Indicative</strong>, <strong>Unknown / Not Verified</strong>, and{" "}
              <strong>Synthetic Demo</strong> provenance per product attribute.
              {serviceMode === "live"
                ? " Live Indian insurer profiles come from official IRDAI / insurer websites and remain gated behind Admin verification."
                : " Below licensed Indian insurer slots await authorized backend integration:"}
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {serviceMode === "live" ? (
                insurers.length > 0 ? (
                  insurers.map((ins) => {
                    const isVerifiedLive = ins.readinessState === "verified_live";
                    const isSelected = filters.insurerIds.includes(ins.insurerId);
                    return (
                      <div
                        key={ins.insurerId}
                        className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-surface/80 p-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-start justify-between gap-1">
                            <span className="font-semibold text-foreground">{ins.brandName ?? ins.displayName}</span>
                            <StatusBadge tone={isVerifiedLive ? "success" : "warning"}>
                              {isVerifiedLive ? "Verified Live" : "Awaiting Review"}
                            </StatusBadge>
                          </div>
                          <p className="text-[10.5px] font-medium text-primary dark:text-accent">
                            {ins.regulatoryRef}
                          </p>
                          <p className="text-[10.5px] leading-snug text-muted-foreground">
                            {ins.companyDescription ?? ins.freshnessNote ?? "Official Indian insurer profile."}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {ins.publishedProductCount} Live · {ins.underReviewProductCount} Under Review
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-border/50 pt-2">
                          {ins.websiteUrl ? (
                            <a
                              href={ins.websiteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[10.5px] font-semibold text-primary underline dark:text-accent"
                            >
                              Official Site
                            </a>
                          ) : (
                            <span />
                          )}
                          <button
                            type="button"
                            onClick={() => toggleInsurer(ins.insurerId)}
                            className={`rounded-lg px-2 py-0.5 text-[10px] font-semibold ${
                              isSelected
                                ? "bg-primary text-primary-foreground"
                                : "border border-border-interactive bg-card text-foreground"
                            }`}
                          >
                            {isSelected ? "Filtered" : "Filter Plans"}
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="col-span-full text-xs text-muted-foreground">
                    Live insurer registry empty or loading from FastAPI (`/api/v1/insurers`).
                  </p>
                )
              ) : (
                INDIA_LICENSED_INSURER_READINESS_SLOTS.map((slot) => (
                    <div
                      key={slot.insurerId}
                      className="rounded-xl border border-border bg-surface/80 p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-foreground">{slot.shortCode}</span>
                        <StatusBadge tone="warning">Pending Stage 4</StatusBadge>
                      </div>
                      <p className="text-[10.5px] text-muted-foreground">
                        IRDAI Reg #{slot.irdaiRegNumber}
                      </p>
                      <p className="text-[10.5px] leading-snug text-muted-foreground">
                        {slot.readinessNote}
                      </p>
                    </div>
                  ))
                )}
            </div>
          </div>
        ) : null}
      </section>

      {/* Search, Filter & Sort Toolbar (Desktop Grid + Dedicated Mobile Filter Sheet Trigger) */}
      <section
        aria-label="Search and filter catalogue"
        className="rounded-2xl border border-border bg-card/90 p-4 shadow-xs space-y-3"
      >
        <div className="flex items-center gap-2 md:hidden">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search catalogue plans on mobile"
              value={filters.query}
              onChange={(e) => setFilters({ query: e.target.value })}
              placeholder="Search plans or insurers..."
              className="h-10 w-full rounded-xl border border-border-interactive bg-surface pr-3 pl-9 text-xs text-foreground placeholder:text-muted-foreground"
            />
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            data-testid="mobile-catalog-filter-open"
            onClick={() => setMobileFilterOpen(true)}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
          </Button>
        </div>

        <div className="hidden gap-3 md:grid md:grid-cols-12">
          <div className="md:col-span-5">
            <label htmlFor="catalog-search" className="mb-1 block text-[11px] font-semibold text-muted-foreground">
              Search plans or focus
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                id="catalog-search"
                data-testid="catalog-search-input"
                type="search"
                value={filters.query}
                onChange={(e) => setFilters({ query: e.target.value })}
                placeholder="Search NaviDemo, pure term, estate, TROP..."
                className="h-10 w-full rounded-xl border border-border-interactive bg-surface pr-3 pl-9 text-xs text-foreground placeholder:text-muted-foreground"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="catalog-max-premium" className="mb-1 block text-[11px] font-semibold text-muted-foreground">
              Max Annual Outlay
            </label>
            <select
              id="catalog-max-premium"
              data-testid="catalog-premium-filter"
              value={filters.maxIndicativeAnnualPremiumInr ?? ""}
              onChange={(e) =>
                setFilters({
                  maxIndicativeAnnualPremiumInr: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-2.5 text-xs text-foreground"
            >
              <option value="">Any premium</option>
              <option value="20000">Up to ₹20,000/yr</option>
              <option value="28000">Up to ₹28,000/yr</option>
              <option value="40000">Up to ₹40,000/yr</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="catalog-min-cover" className="mb-1 block text-[11px] font-semibold text-muted-foreground">
              Minimum Cover Cap
            </label>
            <select
              id="catalog-min-cover"
              data-testid="catalog-cover-filter"
              value={filters.minSumAssuredInr ?? ""}
              onChange={(e) =>
                setFilters({
                  minSumAssuredInr: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-2.5 text-xs text-foreground"
            >
              <option value="">Any cover ceiling</option>
              <option value="15000000">₹1.5 Cr+</option>
              <option value="25000000">₹2.5 Cr+</option>
              <option value="50000000">₹5 Cr+</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="catalog-sort" className="mb-1 block text-[11px] font-semibold text-muted-foreground">
              Sort Order
            </label>
            <select
              id="catalog-sort"
              data-testid="catalog-sort-select"
              value={filters.sortBy}
              onChange={(e) => setFilters({ sortBy: e.target.value as CatalogSortOption })}
              className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-2.5 text-xs text-foreground"
            >
              <option value="featured_order">Featured Catalog Order</option>
              <option value="premium_asc">Indicative Premium: Low to High</option>
              <option value="premium_desc">Indicative Premium: High to Low</option>
              <option value="cover_desc">Highest Cover Ceiling First</option>
              {context.mode === "authenticated_customer" &&
              consentGuards.personalizedRecommendationsAllowed ? (
                <option value="suitability_rank">Personalized Suitability Rank</option>
              ) : null}
            </select>
          </div>
        </div>

        {/* Insurer Filter Pills (Desktop + Tablet) */}
        {serviceMode !== "live" ? (
          <div className="hidden flex-wrap items-center gap-1.5 border-t border-border/60 pt-2.5 md:flex">
            <span className="mr-1 text-[11px] font-semibold text-muted-foreground">Insurer:</span>
            {SYNTHETIC_INSURER_DIRECTORY.map((insurer) => {
              const active = filters.insurerIds.includes(insurer.insurerId);
              return (
                <button
                  key={insurer.insurerId}
                  type="button"
                  aria-pressed={active}
                  data-testid={`insurer-filter-${insurer.insurerId}`}
                  onClick={() => toggleInsurer(insurer.insurerId)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border-interactive/75 bg-surface text-foreground hover:bg-elevated"
                  }`}
                >
                  {insurer.shortCode} (Demo)
                </button>
              );
            })}
          </div>
        ) : products.length > 0 ? (
          <div className="hidden flex-wrap items-center gap-1.5 border-t border-border/60 pt-2.5 md:flex">
            <span className="mr-1 text-[11px] font-semibold text-muted-foreground">Insurer:</span>
            {Array.from(
              new Map(
                products.map((p) => [p.overlay.insurerMeta?.insurerId ?? p.insurerName, p.insurerName]),
              ).entries(),
            ).map(([insurerId, insurerName]) => {
                const active = filters.insurerIds.includes(insurerId);
                return (
                  <button
                    key={insurerId}
                    type="button"
                    aria-pressed={active}
                    data-testid={`insurer-filter-${insurerId}`}
                    onClick={() => toggleInsurer(insurerId)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border-interactive/75 bg-surface text-foreground hover:bg-elevated"
                    }`}
                  >
                    {insurerName}
                  </button>
                );
              },
            )}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-xs">
          <span className="font-medium text-muted-foreground" data-testid="catalog-result-count">
            Showing <strong className="text-foreground">{visibleProducts.length}</strong> of{" "}
            {products.length} plans
          </span>

          <div className="flex flex-wrap items-center gap-3">
            {context.mode === "authenticated_customer" &&
            consentGuards.personalizedRecommendationsAllowed ? (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={filters.includeFilteredOutInCustomerMode}
                  onChange={(e) =>
                    setFilters({ includeFilteredOutInCustomerMode: e.target.checked })
                  }
                  className="h-4 w-4 accent-primary"
                />
                <span>Include Filtered-Out Plans (with reason)</span>
              </label>
            ) : null}

            <Button type="button" size="sm" variant="ghost" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Filters</span>
            </Button>
          </div>
        </div>
      </section>

      {/* Active Shortlist Bar (clean inline row above product grid — never overlaps inputs or cards) */}
      {shortlistedProducts.length > 0 ? (
        <div
          role="region"
          aria-label="Shortlisted plans dock"
          data-testid="catalog-shortlist-dock"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D8B991]/55 bg-[#4D1D2C] px-4 py-3 text-[#FFFDFB] shadow-sm dark:bg-[#2A2124]"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#D8B991]">
              Shortlist ({shortlistedProducts.length}/4):
            </span>
            {shortlistedProducts.map((plan) => (
              <span
                key={plan.productId}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D8B991]/40 bg-[#FFFDFB]/12 px-2.5 py-1 text-[11px] font-medium"
              >
                <span>{plan.productName}</span>
                <button
                  type="button"
                  aria-label={`Remove ${plan.productName} from shortlist`}
                  onClick={() => toggleShortlistProduct(plan.productId)}
                  className="rounded-full p-0.5 hover:bg-[#FFFDFB]/20"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>

          <Link
            href="/compare"
            data-testid="dock-compare-cta"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#D8B991] px-4 py-2 text-xs font-semibold text-[#171213] transition-opacity hover:opacity-90"
          >
            <Scale className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Compare Side-by-Side</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      ) : null}

      {/* Product Cards Grid */}
      {visibleProducts.length === 0 ? (
        <div
          data-testid="catalog-empty-state"
          className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border-interactive bg-card/75 px-6 py-12 text-center"
        >
          <FilterX className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
          {serviceMode === "live" && products.length === 0 ? (
            (() => {
              const underReviewPlanCount = insurers.reduce(
                (sum, ins) => sum + (ins.underReviewProductCount ?? 0),
                0,
              );
              return (
                <div className="space-y-2 max-w-xl">
                  <h3 className="font-display text-lg font-medium text-foreground">
                    No Verified Live Insurer Products Published Yet
                  </h3>
                  {underReviewPlanCount > 0 ? (
                    <p className="text-xs font-medium text-foreground">
                      {underReviewPlanCount} real Indian life insurance plan
                      {underReviewPlanCount === 1 ? " is" : "s are"} currently staged in{" "}
                      <strong>Under Review</strong> awaiting Admin Governance verification of
                      official UINs and brochure evidence before public release.
                    </p>
                  ) : null}
                  <p className="text-xs text-muted-foreground">
                    {capabilityFeedback.catalog.status === "loading"
                      ? "Loading verified insurer catalog from PostgreSQL..."
                      : "Synthetic demo products (14 plans) remain strictly isolated in Mock / Local Preview mode and will never appear as verified live policies. Insurer plans appear here only after Admin verification approves them for live publication."}
                  </p>
                </div>
              );
            })()
          ) : (
            <>
              <div className="space-y-1">
                <h3 className="font-display text-lg font-medium text-foreground">
                  No plans match your selected filters
                </h3>
                <p className="text-xs text-muted-foreground">
                  Adjust maximum annual premium, cover ceiling, or reset categories to see all{" "}
                  {products.length} {serviceMode === "live" ? "verified live" : "synthetic"} plans.
                </p>
              </div>
              <Button type="button" size="sm" onClick={resetFilters}>
                Reset All Filters
              </Button>
            </>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleProducts.map((product) => {
            const isShortlisted = shortlistedProductIds.includes(product.productId);
            const categoryMeta = CATEGORY_EDITORIAL_MAP[product.category];
            const customerAudit = auditByProductId.get(product.productId);
            const rank = rankByProductId.get(product.productId);

            return (
              <article
                key={product.productId}
                data-testid={`product-card-${product.productId}`}
                className="flex flex-col justify-between rounded-2xl border border-border bg-card/95 p-5 shadow-xs transition-shadow hover:shadow-md"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge tone={product.isSyntheticFixture ? "warning" : "success"}>
                      {product.isSyntheticFixture ? "Synthetic Demo" : "Live Verified"}
                    </StatusBadge>
                    <StatusBadge tone="accent">{categoryMeta.shortLabel}</StatusBadge>
                  </div>

                  <div>
                    <h3 className="font-display text-xl font-medium tracking-tight text-foreground">
                      {product.productName}
                    </h3>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11.5px] font-medium text-muted-foreground">
                      <span>{product.insurerName}</span>
                      {product.uin && (
                        <span className="rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
                          UIN: {product.uin}
                        </span>
                      )}
                      {product.brochureUrl && (
                        <a
                          href={product.brochureUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[10.5px] font-semibold text-primary underline dark:text-accent"
                        >
                          Official PDF
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Customer-mode Deterministic Verdict Strip (Strictly when D1 + D2 authorized) */}
                  {context.mode === "authenticated_customer" &&
                  consentGuards.personalizedRecommendationsAllowed &&
                  customerAudit ? (
                    <div
                      className={`rounded-xl border px-3 py-2 text-[11px] ${
                        customerAudit.verdict === "eligible_and_suitable"
                          ? "border-emerald-700/25 bg-[var(--nsr-success-bg)]/45 text-[var(--nsr-success-text)]"
                          : "border-[var(--nsr-warning-border)]/35 bg-[var(--nsr-warning-bg)]/40 text-[var(--nsr-warning-text)]"
                      }`}
                    >
                      <span className="font-semibold">
                        {customerAudit.verdict === "eligible_and_suitable"
                          ? `${rank ? `Suitability Rank #${rank} · ` : ""}Passed Deterministic Checks`
                          : "Filtered Out by Deterministic Rule"}
                      </span>
                      <p className="mt-0.5 line-clamp-2 opacity-90">{customerAudit.reasons[0]}</p>
                    </div>
                  ) : null}

                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {product.overlay.suitabilityTagline}
                  </p>

                  {/* Core Numerical Parameters */}
                  <dl className="grid grid-cols-2 gap-2.5 rounded-xl border border-border/75 bg-surface/80 p-3 text-xs">
                    <div>
                      <dt className="text-[10.5px] text-muted-foreground">Indicative Annual</dt>
                      <dd className="font-semibold text-foreground">
                        {typeof product.overlay.indicativeAnnualPremiumInr === "number"
                          ? `${formatDiscoveryInr(product.overlay.indicativeAnnualPremiumInr)}/yr`
                          : "Quote Required"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10.5px] text-muted-foreground">Cover Ceiling</dt>
                      <dd className="font-semibold text-foreground">
                        Up to {formatDiscoveryCompactInr(product.maxSumAssuredInr)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10.5px] text-muted-foreground">Entry Age</dt>
                      <dd className="font-medium text-foreground">
                        {product.minEntryAge}–{product.maxEntryAge} yrs
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10.5px] text-muted-foreground">Claim Ratio (Ref)</dt>
                      <dd className="font-medium text-foreground">
                        {product.overlay.claimSettlementRatioPercent !== null
                          ? `${product.overlay.claimSettlementRatioPercent.toFixed(1)}%`
                          : "Unknown / Not Verified"}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Card Actions */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    data-testid={`inspect-plan-${product.productId}`}
                    onClick={() => openPlanDossier(product.productId)}
                  >
                    <span>Inspect Dossier</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant={isShortlisted ? "primary" : "ghost"}
                    data-testid={`shortlist-toggle-${product.productId}`}
                    disabled={!isShortlisted && shortlistedProductIds.length >= 4}
                    onClick={() => toggleShortlistProduct(product.productId)}
                  >
                    {isShortlisted ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Shortlisted</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Shortlist</span>
                      </>
                    )}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!consentGuards.suitabilityGranted && requestedMode === "anonymous_public" ? (
        <p className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Anonymous Public Mode inspects general catalog bounds only. Eligibility &amp;
            suitability ranking on{" "}
            <Link href="/recommendations" className="font-semibold underline">
              Find My Insurance
            </Link>{" "}
            remains gated on D2 consent.
          </span>
        </p>
      ) : null}

      {/* Mobile Filter Drawer Sheet (< md) */}
      {mobileFilterOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filter and sort insurance plans"
          data-testid="mobile-catalog-filter-sheet"
          className="fixed inset-0 z-50 flex flex-col justify-end md:hidden"
        >
          <div
            className="fixed inset-0 bg-[#171213]/65 backdrop-blur-xs"
            onClick={() => setMobileFilterOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 max-h-[85dvh] overflow-y-auto rounded-t-3xl border-t border-border-interactive bg-background p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="font-display text-lg font-medium text-foreground">
                Filters, Insurers &amp; Sort
              </h2>
              <button
                type="button"
                aria-label="Close mobile filters"
                onClick={() => setMobileFilterOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-interactive bg-card text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label htmlFor="m-catalog-premium" className="mb-1 block font-semibold text-foreground">
                  Max Annual Outlay
                </label>
                <select
                  id="m-catalog-premium"
                  value={filters.maxIndicativeAnnualPremiumInr ?? ""}
                  onChange={(e) =>
                    setFilters({
                      maxIndicativeAnnualPremiumInr: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-foreground"
                >
                  <option value="">Any premium</option>
                  <option value="20000">Up to ₹20,000/yr</option>
                  <option value="28000">Up to ₹28,000/yr</option>
                  <option value="40000">Up to ₹40,000/yr</option>
                </select>
              </div>

              <div>
                <label htmlFor="m-catalog-cover" className="mb-1 block font-semibold text-foreground">
                  Minimum Cover Cap
                </label>
                <select
                  id="m-catalog-cover"
                  value={filters.minSumAssuredInr ?? ""}
                  onChange={(e) =>
                    setFilters({
                      minSumAssuredInr: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-foreground"
                >
                  <option value="">Any cover ceiling</option>
                  <option value="15000000">₹1.5 Cr+</option>
                  <option value="25000000">₹2.5 Cr+</option>
                  <option value="50000000">₹5 Cr+</option>
                </select>
              </div>

              <div>
                <label htmlFor="m-catalog-sort" className="mb-1 block font-semibold text-foreground">
                  Sort Order
                </label>
                <select
                  id="m-catalog-sort"
                  value={filters.sortBy}
                  onChange={(e) => setFilters({ sortBy: e.target.value as CatalogSortOption })}
                  className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-foreground"
                >
                  <option value="featured_order">Featured Catalog Order</option>
                  <option value="premium_asc">Indicative Premium: Low to High</option>
                  <option value="premium_desc">Indicative Premium: High to Low</option>
                  <option value="cover_desc">Highest Cover Ceiling First</option>
                </select>
              </div>

              {serviceMode !== "live" ? (
                <div>
                  <p className="mb-1.5 font-semibold text-foreground">Synthetic Insurer Filter</p>
                  <div className="flex flex-wrap gap-1.5">
                    {SYNTHETIC_INSURER_DIRECTORY.map((insurer) => {
                      const active = filters.insurerIds.includes(insurer.insurerId);
                      return (
                        <button
                          key={insurer.insurerId}
                          type="button"
                          onClick={() => toggleInsurer(insurer.insurerId)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border-interactive bg-surface text-foreground"
                          }`}
                        >
                          {insurer.shortCode} (Demo)
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
              <Button type="button" size="sm" variant="ghost" onClick={resetFilters}>
                Reset All
              </Button>
              <Button type="button" size="sm" onClick={() => setMobileFilterOpen(false)}>
                Show {visibleProducts.length} Plans
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* URL-Synced Dossier Drawer (/products?plan=<id>) */}
      <ProductDossierSheet
        product={selectedDossierProduct}
        mode={context.mode}
        auditRow={
          selectedDossierProduct
            ? auditByProductId.get(selectedDossierProduct.productId)
            : undefined
        }
        suitabilityConsentGranted={consentGuards.personalizedRecommendationsAllowed}
        isShortlisted={
          selectedDossierProduct
            ? shortlistedProductIds.includes(selectedDossierProduct.productId)
            : false
        }
        shortlistCount={shortlistedProductIds.length}
        onToggleShortlist={(id) => void toggleShortlistProduct(id)}
        onClose={closePlanDossier}
      />
    </div>
  );
}
