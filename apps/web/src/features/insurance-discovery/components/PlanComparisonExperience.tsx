"use client";

import {
  AlertCircle,
  ArrowRight,
  Compass,
  ExternalLink,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { SupportedLocale } from "@navisure/shared-config";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { ConversationalAssistantPanel } from "@/features/ai-assistant/components/ConversationalAssistantPanel";
import type { AssistantActionChip } from "@/features/ai-assistant/model/aiAssistantTypes";
import { generateNaviSuReAiReply } from "@/features/ai-assistant/services/navisureAiEngine";
import { submitLiveAdvisorTurn } from "@/features/ai-assistant/services/voiceApiClient";
import { useAiAssistantStore } from "@/features/ai-assistant/store/useAiAssistantStore";
import { useHydratedDiscoveryContext } from "../hooks/useHydratedDiscoveryContext";
import { catalogService } from "../services/insuranceDiscoveryAdapter";
import { useInsuranceDiscoveryStore } from "../store/useInsuranceDiscoveryStore";
import {
  CATEGORY_EDITORIAL_MAP,
  formatDiscoveryCompactInr,
  formatDiscoveryInr,
  resolveDiscoveryAdapterOptions,
} from "../utils/formatDiscoveryDisplay";
import { DiscoveryHeroBanner } from "./DiscoveryHeroBanner";

export interface PlanComparisonExperienceProps {
  serviceMode: "mock" | "live";
}

export function PlanComparisonExperience({ serviceMode }: PlanComparisonExperienceProps) {
  const { locale, m } = useAppMessages();
  const router = useRouter();
  const {
    products,
    shortlistedProductIds,
    capabilityFeedback,
    loadCatalog,
    toggleShortlistProduct,
    clearShortlist,
  } = useInsuranceDiscoveryStore();
  const { consentGuards, context } = useHydratedDiscoveryContext({
    isAuthenticatedSession: serviceMode === "mock",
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
  const setThreadError = useAiAssistantStore((s) => s.setThreadError);

  const [differencesOnly, setDifferencesOnly] = useState(false);
  const [mobilePairA, setMobilePairA] = useState<string>(shortlistedProductIds[0] ?? "");
  const [mobilePairB, setMobilePairB] = useState<string>(shortlistedProductIds[1] ?? "");
  const [showAddPicker, setShowAddPicker] = useState(false);

  const shortlistedProducts = useMemo(
    () =>
      shortlistedProductIds
        .map((id) => products.find((p) => p.productId === id))
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
    [shortlistedProductIds, products],
  );

  const comparisonResult = useMemo(() => {
    if (shortlistedProducts.length === 0) return null;
    const res = catalogService.comparePlans(
      products,
      shortlistedProducts.map((p) => p.productId),
    );
    return res.ok ? res.data : null;
  }, [products, shortlistedProducts]);

  const filteredRows = useMemo(() => {
    if (!comparisonResult) return [];
    if (!differencesOnly) return comparisonResult.rows;
    return comparisonResult.rows.filter((row) => row.hasMaterialDifference);
  }, [comparisonResult, differencesOnly]);

  const maxCoverAcrossSelection = useMemo(
    () =>
      Math.max(
        1,
        ...shortlistedProducts.map((p) => p.maxSumAssuredInr),
      ),
    [shortlistedProducts],
  );

  const maxPremiumAcrossSelection = useMemo(
    () =>
      Math.max(
        1,
        ...shortlistedProducts.map((p) => p.overlay.indicativeAnnualPremiumInr ?? 0),
      ),
    [shortlistedProducts],
  );

  const mobilePlanA =
    shortlistedProducts.find((p) => p.productId === mobilePairA) ?? shortlistedProducts[0];
  const mobilePlanB =
    shortlistedProducts.find(
      (p) => p.productId === mobilePairB && p.productId !== mobilePlanA?.productId,
    ) ??
    shortlistedProducts[1] ??
    shortlistedProducts[0];

  const handleRestoreSamplePair = () => {
    clearShortlist();
    if (serviceMode === "mock") {
      toggleShortlistProduct("syn-prod-01");
      toggleShortlistProduct("syn-prod-04");
      return;
    }
    products.slice(0, 2).forEach((p) => toggleShortlistProduct(p.productId));
  };

  const diffCount = comparisonResult
    ? comparisonResult.rows.filter((r) => r.hasMaterialDifference).length
    : 0;
  const quotedComparePrems = shortlistedProducts
    .map((p) => p.overlay.indicativeAnnualPremiumInr)
    .filter((v): v is number => typeof v === "number");
  const minComparePrem = quotedComparePrems.length
    ? Math.min(...quotedComparePrems)
    : null;
  const maxComparePrem = quotedComparePrems.length
    ? Math.max(...quotedComparePrems)
    : null;
  const maxCompareCover = shortlistedProducts.length
    ? Math.max(...shortlistedProducts.map((p) => p.maxSumAssuredInr))
    : 0;
  const plansWithUnknown = shortlistedProducts.filter(
    (p) => p.overlay.missingVerificationFields.length > 0,
  );

  const liveConvIdRef = useRef<string | null>(null);

  const handleComparisonAiTurn = async (
    question: string,
    inputMode: "text" | "voice",
    spokenLocale?: SupportedLocale,
  ) => {
    if (serviceMode === "live") {
      try {
        const planContext = shortlistedProducts
          .map((p) => `${p.productName} by ${p.insurerName}${p.uin ? ` (UIN ${p.uin})` : ""}`)
          .join("; ");
        const res = await submitLiveAdvisorTurn({
          message: `Comparing shortlisted plans [${planContext}]. Customer question: ${question}`,
          locale,
          inputMode,
          autoDetectLanguage: true,
          detectedSpeechLocale: spokenLocale,
          scope: "customer_advisor",
          conversationId: liveConvIdRef.current,
        });
        if (res.conversationId) {
          liveConvIdRef.current = res.conversationId;
        }
        return {
          messageId: res.checkpointId || `live-cmp-ai-${Date.now()}`,
          role: "assistant" as const,
          content: res.assistantReply || "No comparison insight returned.",
          inputMode,
          responseLocale: res.responseLocale,
          createdAt: new Date().toISOString(),
          dataOrigin: "live_verified_llm" as const,
        };
      } catch (err) {
        setThreadError(
          "navisure_ai",
          err instanceof Error
            ? err.message
            : "Live AI comparison explanation failed. Verify `ai_advisory` consent.",
        );
        return null;
      }
    }
    return generateNaviSuReAiReply({
      question,
      inputMode,
      context,
      evaluationRun: null,
      products,
      shortlistedIds: shortlistedProducts.map((p) => p.productId),
      comparisonMode: true,
    });
  };

  const handleComparisonAction = (action: AssistantActionChip) => {
    if (action.type === "open_dossier" && action.productId) {
      router.push(`/products?plan=${encodeURIComponent(action.productId)}`);
      return;
    }
    if (action.type === "shortlist_plan" || action.type === "remove_shortlist") {
      if (action.productId) toggleShortlistProduct(action.productId);
      return;
    }
    if (action.type === "open_policylens") {
      router.push("/policy-lens");
    }
  };

  return (
    <div className="space-y-6 pb-8" data-testid="plan-comparison-experience">
      <DiscoveryHeroBanner
        badgeLabel={locale === "en" ? "PROD-005 · Side-by-Side Plan Comparison" : m.discovery.navCompare}
        title={locale === "en" ? "Compare Coverage, Exclusions & Evidence Gaps" : m.discovery.compareTitle}
        description="Inspect 1 to 4 shortlisted protection plans side-by-side. Unverified CSR, solvency, or surrender metrics are flagged explicitly as Unknown / Not Verified — never guessed to make a table appear complete."
        imageSrc="/branding/discovery/compare-dual-folios.jpg"
        imageAlt="Two linen protection folios balanced side-by-side beneath an antique champagne-gold scale"
        asideBadge={
          <StatusBadge tone="neutral">
            {shortlistedProducts.length} of 4 Shortlisted ·{" "}
            {serviceMode === "mock" ? "Synthetic Fixtures" : "Live Catalog"}
          </StatusBadge>
        }
        actions={
          <>
            <Link
              href="/products"
              data-testid="compare-back-to-catalog"
              className="inline-flex items-center gap-2 rounded-xl border border-border-interactive bg-card/90 px-4 py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-card"
            >
              <span>{m.discovery.navProducts} ({products.length})</span>
            </Link>
            <Link
              href="/recommendations"
              data-testid="compare-goto-recommendations"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-92"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{m.discovery.navRecommendations}</span>
            </Link>
          </>
        }
      />

      {/* Shortlist Selector & Controls */}
      <section
        aria-label="Shortlisted plans selector and comparison toggles"
        className="rounded-2xl border border-border bg-card/95 p-4 shadow-xs space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-foreground">
              Active Comparison Set ({shortlistedProducts.length}/4):
            </span>
            {shortlistedProducts.map((plan) => (
              <span
                key={plan.productId}
                data-testid={`compare-chip-${plan.productId}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-border-interactive bg-surface px-3 py-1 text-xs font-medium text-foreground"
              >
                <span>{plan.productName}</span>
                <button
                  type="button"
                  aria-label={`Remove ${plan.productName}`}
                  onClick={() => toggleShortlistProduct(plan.productId)}
                  className="rounded-full p-0.5 text-muted-foreground hover:bg-elevated hover:text-foreground"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))}

            {shortlistedProducts.length < 4 ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                data-testid="compare-add-plan-toggle"
                onClick={() => setShowAddPicker((prev) => !prev)}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showAddPicker ? "Hide Picker" : "Add Plan"}</span>
              </Button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={differencesOnly}
              data-testid="compare-differences-toggle"
              onClick={() => setDifferencesOnly((prev) => !prev)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                differencesOnly
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border-interactive bg-surface text-foreground hover:bg-elevated"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Highlight Differences Only</span>
            </button>

            <Button type="button" size="sm" variant="ghost" onClick={handleRestoreSamplePair}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sample Pair</span>
            </Button>
          </div>
        </div>

        {showAddPicker ? (
          <div
            data-testid="compare-add-picker"
            className="grid gap-2 border-t border-border/60 pt-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            {products.map((plan) => {
              const selected = shortlistedProductIds.includes(plan.productId);
              return (
                <button
                  key={plan.productId}
                  type="button"
                  disabled={!selected && shortlistedProductIds.length >= 4}
                  onClick={() => toggleShortlistProduct(plan.productId)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors disabled:opacity-50 ${
                    selected
                      ? "border-primary bg-primary/10 font-semibold text-foreground dark:border-accent dark:bg-accent/15"
                      : "border-border bg-surface text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span className="truncate">{plan.productName}</span>
                  <span className="shrink-0 text-[10.5px]">
                    {selected ? "Selected ✓" : "+ Add"}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}
      </section>

      {shortlistedProducts.length === 0 ? (
        <div
          data-testid="compare-empty-state"
          className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border-interactive bg-card/75 px-6 py-12 text-center"
        >
          <p className="font-display text-xl font-medium text-foreground">
            Select at least one plan to compare
          </p>
          <p className="max-w-md text-xs text-muted-foreground">
            Shortlist up to 4 life insurance plans from the catalogue, or load the sample pair to
            inspect a verified plan alongside one with unverified insurer metrics.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            {products.length > 0 ? (
              <Button type="button" onClick={handleRestoreSamplePair}>
                {serviceMode === "mock" ? "Load Sample Pair (Plan 1 vs Plan 4)" : "Compare First Two Plans"}
              </Button>
            ) : null}
            <Link
              href="/products"
              className="rounded-xl border border-border-interactive bg-card px-4 py-2 text-xs font-semibold text-foreground"
            >
              Open Product Catalogue
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Concise Executive Comparison Summary Digest (Zero Fabricated Winner) */}
          <section
            aria-label="Comparison executive summary"
            data-testid="compare-summary-digest"
            className="grid gap-3 rounded-2xl border border-border bg-card/95 p-4 shadow-xs sm:grid-cols-4 text-xs"
          >
            <div className="rounded-xl border border-border/75 bg-surface/80 p-3">
              <p className="text-muted-foreground">Material Differences</p>
              <p className="mt-1 font-display text-lg font-medium text-foreground">
                {diffCount} of {comparisonResult?.rows.length ?? 0} Rows
              </p>
            </div>
            <div className="rounded-xl border border-border/75 bg-surface/80 p-3">
              <p className="text-muted-foreground">Outlay Spread</p>
              <p className="mt-1 font-semibold text-foreground">
                {minComparePrem !== null && maxComparePrem !== null
                  ? `${formatDiscoveryInr(minComparePrem)} – ${formatDiscoveryInr(maxComparePrem)}/yr`
                  : "Quote Required"}
              </p>
            </div>
            <div className="rounded-xl border border-border/75 bg-surface/80 p-3">
              <p className="text-muted-foreground">Highest Cover Cap</p>
              <p className="mt-1 font-semibold text-foreground">
                {formatDiscoveryCompactInr(maxCompareCover)}
              </p>
            </div>
            <div className="rounded-xl border border-border/75 bg-surface/80 p-3">
              <p className="text-muted-foreground">Unverified Attributes</p>
              <p className="mt-1 font-semibold text-[var(--nsr-warning-text)]">
                {plansWithUnknown.length > 0
                  ? `${plansWithUnknown.length} Plan(s) Have Unknown Fields`
                  : "All Sample Metrics Present"}
              </p>
            </div>
          </section>

          {/* Visual Coverage vs Outlay Bar Digest */}
          <section
            aria-label="Visual coverage vs annual outlay comparison"
            className="rounded-2xl border border-border bg-card/95 p-5 shadow-xs space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-medium text-foreground">
                  Cover Ceiling vs. Indicative Annual Outlay
                </h2>
                <p className="text-xs text-muted-foreground">
                  Indicative pre-underwriting snapshot across your shortlisted plans.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#713B4A] dark:bg-[#9E566A]" />
                  <span>Max Sum Assured</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#D8B991]" />
                  <span>Indicative Annual Outlay</span>
                </span>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {shortlistedProducts.map((plan) => {
                const coverPct = Math.max(
                  10,
                  Math.round((plan.maxSumAssuredInr / maxCoverAcrossSelection) * 100),
                );
                const premVal = plan.overlay.indicativeAnnualPremiumInr;
                const premPct =
                  premVal !== null
                    ? Math.max(10, Math.round((premVal / maxPremiumAcrossSelection) * 100))
                    : 0;
                return (
                  <div
                    key={plan.productId}
                    className="rounded-xl border border-border/75 bg-surface/80 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/products?plan=${plan.productId}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-foreground hover:underline"
                      >
                        <span>{plan.productName}</span>
                        <ExternalLink className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                      </Link>
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {CATEGORY_EDITORIAL_MAP[plan.category].shortLabel}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-[11px]">
                      <div>
                        <div className="flex justify-between text-muted-foreground">
                          <span>Max Cover</span>
                          <span className="font-semibold text-foreground">
                            {formatDiscoveryCompactInr(plan.maxSumAssuredInr)}
                          </span>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-elevated">
                          <div
                            className="h-full rounded-full bg-[#713B4A] dark:bg-[#9E566A]"
                            style={{ width: `${coverPct}%` }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-muted-foreground">
                          <span>Indicative Outlay</span>
                          <span className="font-semibold text-foreground">
                            {premVal !== null
                              ? `${formatDiscoveryInr(premVal)}/yr`
                              : "Unavailable"}
                          </span>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-elevated">
                          <div
                            className="h-full rounded-full bg-[#D8B991]"
                            style={{ width: `${premPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Caveat Banner */}
          {comparisonResult ? (
            <div
              role="note"
              className="flex items-start gap-2.5 rounded-2xl border border-[var(--nsr-warning-border)]/40 bg-[var(--nsr-warning-bg)]/40 p-3.5 text-xs text-[var(--nsr-warning-text)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{comparisonResult.caveatBanner}</span>
            </div>
          ) : null}

          {/* Desktop & Tablet Side-by-Side Table */}
          <section
            aria-label="Desktop plan comparison matrix"
            data-testid="compare-desktop-matrix"
            className="hidden overflow-x-auto rounded-2xl border border-border bg-card/95 shadow-xs md:block"
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-surface">
                  <th
                    scope="col"
                    className="sticky left-0 z-10 w-52 bg-surface px-4 py-3.5 font-semibold text-foreground"
                  >
                    Comparison Attribute
                  </th>
                  {shortlistedProducts.map((plan) => (
                    <th key={plan.productId} scope="col" className="min-w-[180px] px-4 py-3.5">
                      <div className="space-y-1">
                        <Link
                          href={`/products?plan=${plan.productId}`}
                          className="inline-flex items-center gap-1 font-display text-base font-medium text-foreground hover:underline"
                        >
                          <span>{plan.productName}</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                        <p className="text-[11px] font-normal text-muted-foreground">
                          {plan.insurerName}
                        </p>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {filteredRows.map((row) => (
                  <tr
                    key={row.key}
                    data-testid={`compare-row-${row.key}`}
                    className={
                      row.hasMaterialDifference
                        ? "bg-surface/45"
                        : "bg-transparent"
                    }
                  >
                    <th
                      scope="row"
                      className="sticky left-0 z-10 bg-card/95 px-4 py-3 align-top font-semibold text-foreground"
                    >
                      <div className="flex flex-col gap-1">
                        <span>{row.label}</span>
                        {row.hasMaterialDifference ? (
                          <span className="inline-flex w-fit rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary dark:bg-accent/15 dark:text-accent">
                            Differs
                          </span>
                        ) : null}
                      </div>
                    </th>
                    {shortlistedProducts.map((plan) => {
                      const cell = row.cells[plan.productId];
                      const isUnknown = cell?.status === "unknown_not_verified";
                      return (
                        <td
                          key={plan.productId}
                          className="px-4 py-3 align-top text-muted-foreground"
                        >
                          {isUnknown ? (
                            <span
                              data-testid={`unknown-cell-${row.key}-${plan.productId}`}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--nsr-warning-border)]/45 bg-[var(--nsr-warning-bg)]/60 px-2 py-1 text-[11px] font-semibold text-[var(--nsr-warning-text)]"
                            >
                              Unknown / Not Verified
                            </span>
                          ) : (
                            <span className="leading-relaxed text-foreground">
                              {cell?.valueDisplay ?? "Unknown / Not Verified"}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Mobile Paired Plan A vs Plan B Comparison Switcher (Zero Overflow at 390px) */}
          <section
            aria-label="Mobile paired plan comparison"
            data-testid="compare-mobile-paired"
            className="space-y-4 md:hidden"
          >
            <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-border bg-card p-3">
              <div>
                <label
                  htmlFor="mobile-plan-a"
                  className="mb-1 block text-[10.5px] font-semibold text-muted-foreground"
                >
                  Plan A
                </label>
                <select
                  id="mobile-plan-a"
                  data-testid="mobile-compare-select-a"
                  value={mobilePlanA?.productId ?? ""}
                  onChange={(e) => setMobilePairA(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border-interactive bg-surface px-2 text-xs text-foreground"
                >
                  {shortlistedProducts.map((plan) => (
                    <option key={plan.productId} value={plan.productId}>
                      {plan.productName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="mobile-plan-b"
                  className="mb-1 block text-[10.5px] font-semibold text-muted-foreground"
                >
                  Plan B
                </label>
                <select
                  id="mobile-plan-b"
                  data-testid="mobile-compare-select-b"
                  value={mobilePlanB?.productId ?? ""}
                  onChange={(e) => setMobilePairB(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border-interactive bg-surface px-2 text-xs text-foreground"
                >
                  {shortlistedProducts.map((plan) => (
                    <option key={plan.productId} value={plan.productId}>
                      {plan.productName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2.5">
              {filteredRows.map((row) => {
                const cellA = mobilePlanA ? row.cells[mobilePlanA.productId] : undefined;
                const cellB = mobilePlanB ? row.cells[mobilePlanB.productId] : undefined;
                return (
                  <article
                    key={row.key}
                    className="rounded-2xl border border-border bg-card p-3.5 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-foreground">{row.label}</h3>
                      {row.hasMaterialDifference ? (
                        <StatusBadge tone="accent">Differs</StatusBadge>
                      ) : null}
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-xl border border-border/70 bg-surface/80 p-2.5 space-y-1">
                        <p className="text-[10.5px] font-semibold text-muted-foreground">
                          {mobilePlanA?.productName}
                        </p>
                        <p
                          className={
                            cellA?.status === "unknown_not_verified"
                              ? "font-semibold text-[var(--nsr-warning-text)]"
                              : "text-foreground"
                          }
                        >
                          {cellA?.valueDisplay ?? "Unknown / Not Verified"}
                        </p>
                      </div>
                      <div className="rounded-xl border border-border/70 bg-surface/80 p-2.5 space-y-1">
                        <p className="text-[10.5px] font-semibold text-muted-foreground">
                          {mobilePlanB?.productName}
                        </p>
                        <p
                          className={
                            cellB?.status === "unknown_not_verified"
                              ? "font-semibold text-[var(--nsr-warning-text)]"
                              : "text-foreground"
                          }
                        >
                          {cellB?.valueDisplay ?? "Unknown / Not Verified"}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* AI-Assisted Comparison Differences Workspace */}
          <ConversationalAssistantPanel
            persona="navisure_ai"
            title="Ask NaviSuRe AI About These Differences"
            subtitle="Inspect why one plan costs more, which offers a longer policy term, exclusions differences, or missing metrics across your shortlisted comparison set."
            welcomeSummary={`Comparing ${shortlistedProducts.map((p) => p.productName).join(" vs. ")} with ${
              shortlistedProducts.some((p) => p.isSyntheticFixture)
                ? "explicit synthetic provenance (never inventing an artificial winner)"
                : "verified official insurer brochure provenance (never inventing an artificial winner)"
            }.`}
            suggestedQuestions={[
              "Why is the higher-priced plan more expensive?",
              "Which product offers a longer policy term?",
              "What is the difference in exclusions?",
              "Which information remains unverified?",
            ]}
            consentAllowed={consentGuards.aiAdvisoryGranted}
            consentBlockedReason="AI comparison explanations require 'Unified Conversational AI Explanations' (ai_advisory) consent under D2 Option A."
            serviceMode={serviceMode}
            onSubmitTurn={handleComparisonAiTurn}
            onExecuteAction={handleComparisonAction}
            contextBadgeLabel={`Comparing ${shortlistedProducts.length} Plans`}
            sampleVoicePhrase="Why is the higher-priced plan more expensive?"
            testIdPrefix="compare-ai"
          />
        </>
      )}
    </div>
  );
}
