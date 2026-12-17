"use client";

import { ArrowRight, BookOpen, Compass, FileSearch, Search, Users, X } from "lucide-react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAdvisorConnectionStore } from "@/features/advisor-connection/store/useAdvisorConnectionStore";
import { useInsuranceDiscoveryStore } from "@/features/insurance-discovery/store/useInsuranceDiscoveryStore";
import { usePolicyLensStore } from "@/features/policylens/store/usePolicyLensStore";
import { SYNTHETIC_POLICYLENS_ANALYSES } from "@/features/policylens/model/syntheticPolicyFixtures";
import { SYNTHETIC_ADVISORS, SYNTHETIC_PRODUCTS } from "@/services/mock-data";
import { getServiceMode } from "@/services/service-provider";
import { CUSTOMER_PORTAL_NAV } from "../config/customerNavigation";

interface SearchHit {
  id: string;
  kind: "Destination" | "Product" | "Policy Document" | "Advisor" | "Guide";
  title: string;
  subtitle: string;
  href: string;
}

export interface CustomerGlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function CustomerGlobalSearchModal({
  open,
  onClose,
}: CustomerGlobalSearchModalProps) {
  const appRouter = useContext(AppRouterContext);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  const results = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();

    const hits: SearchHit[] = [];

    for (const nav of CUSTOMER_PORTAL_NAV) {
      const hay = `${nav.label} ${nav.description} ${nav.code} ${nav.keywords.join(" ")}`.toLowerCase();
      if (!q || hay.includes(q)) {
        hits.push({
          id: `nav-${nav.id}`,
          kind: "Destination",
          title: nav.label,
          subtitle: `${nav.code} · ${nav.description}`,
          href: nav.href,
        });
      }
    }

    const serviceMode = getServiceMode();
    const searchableProducts =
      serviceMode === "live"
        ? useInsuranceDiscoveryStore.getState().products
        : SYNTHETIC_PRODUCTS;
    const searchableAnalyses =
      serviceMode === "live"
        ? usePolicyLensStore.getState().analyses
        : SYNTHETIC_POLICYLENS_ANALYSES;
    const searchableAdvisors =
      serviceMode === "live"
        ? useAdvisorConnectionStore.getState().advisors
        : SYNTHETIC_ADVISORS;

    if (q.length >= 2) {
      for (const product of searchableProducts) {
        const hay = `${product.productName} ${product.insurerName} ${product.category}`.toLowerCase();
        if (hay.includes(q)) {
          hits.push({
            id: `prod-${product.productId}`,
            kind: "Product",
            title: product.productName,
            subtitle: `${product.insurerName} · ${serviceMode === "live" ? "Live Catalog" : "Synthetic Demo"}`,
            href: `/products?plan=${product.productId}`,
          });
        }
      }

      for (const doc of searchableAnalyses) {
        if (doc.fileName.toLowerCase().includes(q)) {
          hits.push({
            id: `doc-${doc.analysisId}`,
            kind: "Policy Document",
            title: doc.fileName,
            subtitle: `PolicyLens · ${doc.extractionStatus}`,
            href: `/policy-lens/${doc.analysisId}`,
          });
        }
      }

      for (const adv of searchableAdvisors) {
        const hay = `${adv.fullName} ${adv.specializations.join(" ")} ${adv.languages.join(" ")}`.toLowerCase();
        if (hay.includes(q)) {
          hits.push({
            id: `adv-${adv.advisorId}`,
            kind: "Advisor",
            title: adv.fullName,
            subtitle: `${adv.specializations.join(", ")} · ${adv.verificationStatus}`,
            href: `/advisors?advisor=${adv.advisorId}`,
          });
        }
      }
    }

    return hits.slice(0, 12);
  }, [query]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search Customer Workspace"
      data-testid="global-search-modal"
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#171213]/65 px-4 pt-16 backdrop-blur-xs sm:pt-24"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-border-interactive bg-card shadow-2xl">
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <Search className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
          <label htmlFor="customer-global-search-input" className="sr-only">
            Search NaviSuRe routes, plans, advisors, or policies
          </label>
          <input
            ref={inputRef}
            id="customer-global-search-input"
            data-testid="global-search-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to Advisors, Appointments, PolicyLens, Plans, Education..."
            className="h-9 flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none sm:text-sm"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            data-testid="global-search-close"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-interactive bg-surface text-foreground hover:bg-elevated"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          data-testid="global-search-results"
          className="max-h-[60dvh] divide-y divide-border/50 overflow-y-auto p-2"
        >
          {results.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-muted-foreground">
              No matching pages, synthetic plans, advisors, or policies found for “{query}”.
            </p>
          ) : (
            results.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onClose();
                  setQuery("");
                  appRouter?.push(item.href);
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-elevated/80"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-primary dark:text-accent">
                    {item.kind === "Advisor" ? (
                      <Users className="h-4 w-4" aria-hidden="true" />
                    ) : item.kind === "Policy Document" ? (
                      <FileSearch className="h-4 w-4" aria-hidden="true" />
                    ) : item.kind === "Product" ? (
                      <Compass className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <BookOpen className="h-4 w-4" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-foreground">{item.title}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {item.kind} · {item.subtitle}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
