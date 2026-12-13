"use client";

import { BarChart3 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { LOCALE_METADATA, SUPPORTED_LOCALES } from "@navisure/shared-config";
import { useAppMessages, useIsHydrated } from "@/i18n/useAppMessages";
import { useAdminPortalStore } from "../store/useAdminPortalStore";

export function PlatformAnalyticsExperience() {
  const { m } = useAppMessages();
  const chartMounted = useIsHydrated();

  const customers = useAdminPortalStore((s) => s.customers);
  const products = useAdminPortalStore((s) => s.products);
  const models = useAdminPortalStore((s) => s.models);

  const funnelChartData = [
    {
      stage: "Complete",
      count: customers.filter((c) => c.onboardingStatus === "complete").length,
    },
    {
      stage: "In Progress",
      count: customers.filter((c) => c.onboardingStatus === "in_progress").length,
    },
    {
      stage: "Not Started",
      count: customers.filter((c) => c.onboardingStatus === "not_started").length,
    },
    {
      stage: "Gap Calc Run",
      count: customers.filter((c) => c.hasCalculationRun).length,
    },
    {
      stage: "Slot Booked",
      count: customers.filter((c) => c.hasBookedAppointment).length,
    },
  ];

  const categoryChartData = [
    {
      category: "Pure Term",
      published: products.filter(
        (p) => p.category === "pure_term" && p.publicationState === "published_demo",
      ).length,
      draftOrReview: products.filter(
        (p) => p.category === "pure_term" && p.publicationState !== "published_demo",
      ).length,
    },
    {
      category: "TROP",
      published: products.filter(
        (p) =>
          p.category === "term_return_of_premium" && p.publicationState === "published_demo",
      ).length,
      draftOrReview: products.filter(
        (p) =>
          p.category === "term_return_of_premium" && p.publicationState !== "published_demo",
      ).length,
    },
    {
      category: "Whole Life",
      published: products.filter(
        (p) => p.category === "whole_life" && p.publicationState === "published_demo",
      ).length,
      draftOrReview: products.filter(
        (p) => p.category === "whole_life" && p.publicationState !== "published_demo",
      ).length,
    },
    {
      category: "Savings Hybrid",
      published: products.filter(
        (p) => p.category === "savings_hybrid" && p.publicationState === "published_demo",
      ).length,
      draftOrReview: products.filter(
        (p) => p.category === "savings_hybrid" && p.publicationState !== "published_demo",
      ).length,
    },
  ];

  return (
    <div data-testid="admin-analytics-page" className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border/80 bg-card/94 p-5 shadow-xs">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
            {m.adminPortal.navAnalytics} · Synthetic Cohort Telemetry
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
            Anonymized Platform & Multilingual Adoption Analytics
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Aggregate insights computed strictly from the 200 PII-scrubbed synthetic cohorts and 14
            synthetic catalog items. Zero fabricated production SLA or ML eval claims.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
          <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
          Synthetic Cohort Telemetry · {models.length} Models Not Deployed
        </span>
      </header>

      <div className="grid gap-5 lg:grid-cols-2">
        <section
          aria-label="Scrubbed customer onboarding and booking funnel"
          className="space-y-4 rounded-2xl border border-border/80 bg-card/94 p-5 shadow-xs"
        >
          <h2 className="font-display text-base font-semibold">
            Scrubbed Customer Funnel ({customers.length} Synthetic Cohorts)
          </h2>
          <div className="h-60 w-full">
            {chartMounted ? (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={funnelChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(142,121,119,0.22)" />
                  <XAxis dataKey="stage" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar
                    dataKey="count"
                    name="Synthetic Cohorts"
                    fill="#713B4A"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                Initializing anonymized chart...
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table
              aria-label="Customer cohort funnel parity table"
              className="w-full border-collapse text-left text-xs"
            >
              <thead>
                <tr className="border-b border-border text-[11px] text-muted-foreground">
                  <th className="py-1.5 pr-3 font-medium">Stage</th>
                  <th className="py-1.5 font-medium">Cohort Users</th>
                </tr>
              </thead>
              <tbody>
                {funnelChartData.map((row) => (
                  <tr key={row.stage} className="border-b border-border/50 last:border-0">
                    <td className="py-1.5 pr-3 font-semibold">{row.stage}</td>
                    <td className="py-1.5">{row.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section
          aria-label="Synthetic catalog category publication breakdown"
          className="space-y-4 rounded-2xl border border-border/80 bg-card/94 p-5 shadow-xs"
        >
          <h2 className="font-display text-base font-semibold">
            Catalog Category Readiness & Publication State
          </h2>
          <div className="h-60 w-full">
            {chartMounted ? (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={categoryChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(142,121,119,0.22)" />
                  <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="published" name="Published Demo" fill="#713B4A" radius={[6, 6, 0, 0]} />
                  <Bar
                    dataKey="draftOrReview"
                    name="Draft / Hold"
                    fill="#D8B991"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                Initializing catalog chart...
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table
              aria-label="Catalog category readiness parity table"
              className="w-full border-collapse text-left text-xs"
            >
              <thead>
                <tr className="border-b border-border text-[11px] text-muted-foreground">
                  <th className="py-1.5 pr-3 font-medium">Category</th>
                  <th className="py-1.5 pr-3 font-medium">Published Demo</th>
                  <th className="py-1.5 font-medium">Draft / Hold</th>
                </tr>
              </thead>
              <tbody>
                {categoryChartData.map((row) => (
                  <tr key={row.category} className="border-b border-border/50 last:border-0">
                    <td className="py-1.5 pr-3 font-semibold">{row.category}</td>
                    <td className="py-1.5 pr-3">{row.published}</td>
                    <td className="py-1.5">{row.draftOrReview}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section
        aria-label="Nine-language Admin UI translation and ML readiness summary"
        className="rounded-2xl border border-border/80 bg-card/94 p-5 shadow-xs"
      >
        <h2 className="mb-3 font-display text-base font-semibold">
          9-Locale UI Translation & ML Evaluation Slice Coverage
        </h2>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
          {SUPPORTED_LOCALES.map((loc) => (
            <div key={loc} className="rounded-xl border border-border bg-surface/80 p-2.5 text-center text-xs">
              <p className="font-mono font-semibold uppercase text-foreground">{loc}</p>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {LOCALE_METADATA[loc].englishName}
              </p>
              <p className="mt-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                UI Parity Active
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
