"use client";

import { BriefcaseBusiness, CheckSquare, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import type { InsuranceProduct } from "@navisure/shared-types";
import { cn } from "@/lib/cn";
import { SYNTHETIC_PRODUCTS } from "@/services/mock-data";
import { getNaviSureService, getServiceMode } from "@/services/service-provider";
import type { AdvisorApplicationAssistanceItem } from "../model/advisorPortalTypes";
import { useAdvisorPortalStore } from "../store/useAdvisorPortalStore";

const ASSISTANCE_STAGES: AdvisorApplicationAssistanceItem["stageLabel"][] = [
  "Needs Recheck Suggested",
  "Product Trade-Off Walkthrough",
  "Insurer Form Checklist Pending",
  "Customer Decision Paused",
];

export function AdvisorAdvisoryExperience() {
  const serviceMode = getServiceMode();
  const [catalogProducts, setCatalogProducts] = useState<InsuranceProduct[]>(
    serviceMode === "live" ? [] : SYNTHETIC_PRODUCTS,
  );
  const [selectedPlanIds, setSelectedPlanIds] = useState<string[]>(
    serviceMode === "live" ? [] : ["syn-prod-01", "syn-prod-02"],
  );
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  useEffect(() => {
    if (serviceMode !== "live") return;
    let active = true;
    getNaviSureService()
      .listSyntheticProducts()
      .then((rows) => {
        if (!active) return;
        setCatalogProducts(rows);
        if (rows.length > 0) {
          setSelectedPlanIds((prev) =>
            prev.length > 0 ? prev : rows.slice(0, 2).map((p) => p.productId),
          );
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [serviceMode]);

  const activeAdvisorId = useAdvisorPortalStore((s) => s.activeAdvisorId);
  const assistanceItems = useAdvisorPortalStore((s) => s.assistanceItems);
  const updateAssistanceStage = useAdvisorPortalStore((s) => s.updateAssistanceStage);

  const visibleProducts = catalogProducts.filter(
    (p) => categoryFilter === "all" || p.category === categoryFilter,
  );
  const comparedProducts = catalogProducts.filter((p) =>
    selectedPlanIds.includes(p.productId),
  );
  const myAssistance = assistanceItems.filter((item) => item.advisorId === activeAdvisorId);

  const togglePlan = (productId: string) => {
    setSelectedPlanIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : prev.length >= 3
          ? [...prev.slice(1), productId]
          : [...prev, productId],
    );
  };

  return (
    <div data-testid="advisor-advisory-page" className="space-y-6">
      <header className="rounded-2xl border border-border bg-card p-6 shadow-xs">
        <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
          Suitability-First Consultation Prep · Application Guidance
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
          Advisory Workbench & Application Assistance
        </h1>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
          Prepare neutral product trade-offs across the 14 synthetic catalog plans while respecting
          deterministic eligibility rules. Insurer application portals remain outside Local Preview.
        </p>
      </header>

      {/* Product Trade-Off Comparison Prep */}
      <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <BriefcaseBusiness className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-foreground">
              14 Synthetic Products — Neutral Trade-Off Comparison (Select up to 3)
            </h2>
          </div>

          <select
            aria-label="Filter product category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-border-interactive bg-surface px-3 py-1.5 text-xs text-foreground"
          >
            <option value="all">All Categories (14)</option>
            <option value="pure_term">Pure Term</option>
            <option value="term_return_of_premium">Term with Return of Premium</option>
            <option value="whole_life">Whole Life</option>
            <option value="savings_hybrid">Savings Hybrid</option>
          </select>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleProducts.slice(0, 6).map((prod) => {
            const selected = selectedPlanIds.includes(prod.productId);
            return (
              <article
                key={prod.productId}
                className={cn(
                  "flex flex-col justify-between gap-3 rounded-xl border p-3.5",
                  selected ? "border-primary bg-primary/5" : "border-border bg-surface/75",
                )}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-foreground">{prod.productName}</p>
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-200">
                      Synthetic Demo
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">{prod.insurerName}</p>
                  <p className="mt-1.5 text-xs text-foreground">
                    Tenure: {prod.minTenureYears}–{prod.maxTenureYears} yrs · Indicative{" "}
                    {"\u20B9"}
                    {(prod.indicativeAnnualPremiumInr ?? 0).toLocaleString("en-IN")}/yr
                  </p>
                </div>

                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => togglePlan(prod.productId)}
                  className={cn(
                    "rounded-lg border px-2.5 py-1.5 text-xs font-medium",
                    selected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border-interactive bg-card text-foreground",
                  )}
                >
                  {selected ? "Selected for Walkthrough" : "Add to Comparison Prep"}
                </button>
              </article>
            );
          })}
        </div>

        {comparedProducts.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-border bg-surface p-3">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead>
                <tr className="border-b border-border text-[11px] text-muted-foreground">
                  <th className="py-2 pr-3 font-semibold">Plan (Synthetic Demo)</th>
                  <th className="py-2 pr-3 font-semibold">Category</th>
                  <th className="py-2 pr-3 font-semibold">Key Disclosure / Exclusion</th>
                  <th className="py-2 font-semibold">Provenance</th>
                </tr>
              </thead>
              <tbody>
                {comparedProducts.map((p) => (
                  <tr key={p.productId} className="border-b border-border/60 last:border-b-0">
                    <td className="py-2.5 pr-3 font-semibold text-foreground">{p.productName}</td>
                    <td className="py-2.5 pr-3 capitalize text-muted-foreground">
                      {p.category.replace(/_/g, " ")}
                    </td>
                    <td className="py-2.5 pr-3 text-muted-foreground">
                      {p.keyExclusions[0] ?? "Unknown"}
                    </td>
                    <td className="py-2.5 text-amber-800 dark:text-amber-200">
                      {p.evidence.reviewStatus.replace(/_/g, " ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Application & Policy Guidance Checklist */}
      <section className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckSquare className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-foreground">
              Application & Policy Guidance Tracker
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            Live insurer underwriting portals out of Local Preview scope
          </span>
        </div>

        <div className="space-y-3">
          {myAssistance.map((item) => (
            <article
              key={item.assistanceId}
              className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border bg-surface/75 p-4"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs font-semibold text-foreground">
                  {item.customerDisplayName} — {item.productName}
                </p>
                <p className="text-[11px] text-muted-foreground">{item.insurerName}</p>
                <p className="text-xs text-foreground">
                  <strong>Next Step:</strong> {item.nextStep}
                </p>
                <p className="text-[11px] text-amber-800 dark:text-amber-200">
                  Pending Info: {item.pendingInformation}
                </p>
              </div>

              <label className="space-y-1 text-xs">
                <span className="block font-semibold text-foreground">Guidance Checkpoint</span>
                <select
                  value={item.stageLabel}
                  onChange={(e) =>
                    updateAssistanceStage(
                      item.assistanceId,
                      e.target.value as AdvisorApplicationAssistanceItem["stageLabel"],
                    )
                  }
                  className="rounded-lg border border-border-interactive bg-card px-2.5 py-1.5 text-xs text-foreground"
                >
                  {ASSISTANCE_STAGES.map((stage) => (
                    <option key={stage} value={stage}>
                      {stage}
                    </option>
                  ))}
                </select>
              </label>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
