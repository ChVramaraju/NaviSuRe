"use client";

import {
  Activity,
  ArrowLeft,
  BarChart3,
  BookOpenCheck,
  ClipboardCheck,
  Compass,
  FileSearch,
  Lock,
  Menu,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  UserCog,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { AuthSession } from "@navisure/shared-types";
import { LocaleSwitcher } from "@/components/navigation/locale-switcher";
import { ThemeToggle } from "@/components/navigation/theme-toggle";
import { BrandEmblem } from "@/components/shared/brand-emblem";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAppMessages } from "@/i18n/useAppMessages";
import { CustomerGlobalSearchModal } from "@/features/customer/components/CustomerGlobalSearchModal";
import { SidebarLighthouseVisual } from "@/features/customer/components/SidebarLighthouseVisual";
import { WorkspaceAmbientParticlesCanvas } from "@/features/customer/components/WorkspaceAmbientParticlesCanvas";
import { useLiveCustomerSessionSync } from "@/features/customer/hooks/useLiveCustomerSessionSync";
import { useCustomerWorkspaceStore } from "@/features/customer/store/useCustomerWorkspaceStore";
import { useOnboardingStore } from "@/features/onboarding/store/useOnboardingStore";
import { useHydratedDiscoveryContext } from "../hooks/useHydratedDiscoveryContext";
import { useInsuranceDiscoveryStore } from "../store/useInsuranceDiscoveryStore";

interface DiscoveryNavItem {
  href: "/products" | "/compare" | "/recommendations" | "/policy-lens" | "/policy-lens/compare";
  label: string;
  code: "PROD-003" | "PROD-005" | "PROD-004" | "POL-001" | "POL-002";
  icon: typeof Compass;
  testId: string;
}

const INS_F4_NAV: DiscoveryNavItem[] = [
  {
    href: "/products",
    label: "Product Catalog",
    code: "PROD-003",
    icon: BookOpenCheck,
    testId: "discovery-nav-products",
  },
  {
    href: "/compare",
    label: "Compare Plans",
    code: "PROD-005",
    icon: Scale,
    testId: "discovery-nav-compare",
  },
  {
    href: "/recommendations",
    label: "Find My Insurance",
    code: "PROD-004",
    icon: Compass,
    testId: "discovery-nav-recommendations",
  },
  {
    href: "/policy-lens",
    label: "PolicyLens",
    code: "POL-001",
    icon: FileSearch,
    testId: "discovery-nav-policylens",
  },
  {
    href: "/policy-lens/compare",
    label: "Compare Policies",
    code: "POL-002",
    icon: Sparkles,
    testId: "discovery-nav-policy-compare",
  },
];

export interface DiscoveryWorkspaceShellProps {
  children: ReactNode;
  serviceMode: "mock" | "live";
  session: AuthSession | null;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "NS";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

export function DiscoveryWorkspaceShell({
  children,
  serviceMode,
  session,
}: DiscoveryWorkspaceShellProps) {
  const { m } = useAppMessages();
  const pathname = usePathname() ?? "/products";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, []);

  const { activeSession } = useLiveCustomerSessionSync({
    serviceMode,
    ssrSession: session,
  });

  const isCustomerRoute =
    pathname.startsWith("/recommendations") || pathname.startsWith("/policy-lens");

  const { consentGuards, policyConsentGuards, context } = useHydratedDiscoveryContext({
    isAuthenticatedSession: serviceMode === "mock" ? true : Boolean(activeSession),
    forceAuthenticatedCustomer: isCustomerRoute,
  });

  const shortlistedCount = useInsuranceDiscoveryStore((s) => s.shortlistedProductIds.length);
  const accountProfile = useCustomerWorkspaceStore((s) => s.accountProfile);
  const accountOrigin = useCustomerWorkspaceStore((s) => s.accountProfileOrigin);
  const onboardingRecord = useOnboardingStore((s) => s.record);

  const isPublicBrowseMode =
    !isCustomerRoute && context.mode === "anonymous_public";

  const displayName = isPublicBrowseMode
    ? "Public Visitor"
    : activeSession?.fullName
      ? activeSession.fullName
      : activeSession?.email
        ? activeSession.email.split("@")[0] || "Customer"
        : onboardingRecord.personal.fullName.status === "known" &&
            onboardingRecord.personal.fullName.value
          ? onboardingRecord.personal.fullName.value
          : accountOrigin === "local_preview_edited" || accountOrigin === "live_verified"
            ? accountProfile.fullName
            : serviceMode === "live"
              ? "Customer"
              : accountProfile.fullName;

  const activeNav =
    INS_F4_NAV.slice()
      .sort((a, b) => b.href.length - a.href.length)
      .find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`)) ??
    (pathname.startsWith("/policy-lens/")
      ? {
          href: "/policy-lens" as const,
          label: "Policy Analysis",
          code: "POL-002" as const,
          icon: FileSearch,
          testId: "discovery-nav-policylens",
        }
      : INS_F4_NAV[0]!);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [mobileOpen]);

  const sidebarContent = (
    <div className="relative flex h-full flex-col overflow-hidden text-[#F7F1EB]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 left-0 h-28 opacity-85"
        style={{
          background:
            "radial-gradient(90% 80% at 75% 12%, rgba(216, 185, 145, 0.34) 0%, rgba(158, 86, 106, 0.14) 52%, transparent 100%)",
        }}
      />

      {/* Brand Lockup */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-4 pb-3">
        <Link
          href="/dashboard"
          aria-label="Return to NaviSuRe Customer Dashboard"
          className="inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-[#E5C8A3]"
        >
          <span className="inline-flex items-center rounded-xl border border-[#D8B991]/55 bg-[#F7F1EB] p-1 shadow-xs">
            <BrandEmblem size="sm" priority className="[&_img]:h-7" />
          </span>
          <span className="font-display text-lg font-semibold tracking-tight text-[#FFFDFB]">
            NaviSuRe
          </span>
        </Link>

        {mobileOpen ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close insurance discovery navigation"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8B991]/30 text-[#F7F1EB] lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Navigation */}
      <nav
        aria-label="Insurance Discovery and PolicyLens navigation"
        data-testid="customer-discovery-nav"
        className="nsr-scrollbar-none relative z-10 flex-1 space-y-4 overflow-y-auto px-3 py-1.5"
      >
        <div>
          <Link
            href="/dashboard"
            data-testid="discovery-back-to-dashboard"
            onClick={() => setMobileOpen(false)}
            className="group flex items-center justify-between gap-2 rounded-xl border border-[#D8B991]/35 bg-[#F7F1EB]/12 px-3 py-2 text-xs font-semibold text-[#FFFDFB] transition-colors hover:bg-[#F7F1EB]/20"
          >
            <span className="inline-flex items-center gap-2">
              <ArrowLeft
                className="h-3.5 w-3.5 text-[#D8B991] transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none"
                aria-hidden="true"
              />
              <span>{m.workspace.backToDashboard}</span>
            </span>
          </Link>
        </div>

        <div className="space-y-1 border-t border-[#D8B991]/15 pt-3">
          <p className="px-3 pb-1 text-[11px] font-medium tracking-wide text-[#E9DCD5]/75">
            {m.workspace.groupFinancialDiscovery}
          </p>
          <ul className="space-y-1">
            {INS_F4_NAV.map((item) => {
              const Icon = item.icon;
              const isCurrent =
                pathname === item.href ||
                (item.href === "/policy-lens" &&
                  pathname.startsWith("/policy-lens/") &&
                  pathname !== "/policy-lens/compare");
              const itemLabel =
                item.href === "/products"
                  ? m.discovery.navProducts
                  : item.href === "/compare"
                    ? m.discovery.navCompare
                    : item.href === "/recommendations"
                      ? m.discovery.navRecommendations
                      : item.href === "/policy-lens"
                        ? m.discovery.navPolicyLens
                        : m.discovery.navPolicyCompare;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    prefetch={false}
                    data-testid={item.testId}
                    aria-current={isCurrent ? "page" : undefined}
                    title={itemLabel}
                    onClick={() => setMobileOpen(false)}
                    className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium transition-all motion-reduce:transition-none ${
                      isCurrent
                        ? "border border-[#D8B991]/45 bg-[#F7F1EB]/18 text-[#FFFDFB] shadow-xs"
                        : "text-[#F7F1EB]/90 hover:bg-[#F7F1EB]/10 hover:text-[#FFFDFB]"
                    }`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-2.5">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isCurrent ? "text-[#D8B991]" : "text-[#E9DCD5]/85"
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{itemLabel}</span>
                    </span>
                    {item.href === "/compare" ? (
                      <span
                        data-testid="sidebar-shortlist-count"
                        className="shrink-0 rounded-full border border-[#D8B991]/35 bg-[#1D0811]/55 px-1.5 py-0.5 text-[10px] font-semibold text-[#D8B991]"
                      >
                        {shortlistedCount}/4
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="space-y-1 border-t border-[#D8B991]/15 pt-3">
          <p className="px-3 pb-1 text-[11px] font-medium tracking-wide text-[#E9DCD5]/75">
            Needs, Profile &amp; Governance
          </p>
          <ul className="space-y-0.5">
            <li>
              <Link
                href="/needs-analysis"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[#F7F1EB]/88 transition-colors hover:bg-[#F7F1EB]/10 hover:text-[#FFFDFB]"
              >
                <BarChart3 className="h-4 w-4 shrink-0 text-[#E9DCD5]/80" aria-hidden="true" />
                <span className="truncate">{m.dashboard.sidebar.financialHealth}</span>
              </Link>
            </li>
            <li>
              <Link
                href="/future-shield"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[#F7F1EB]/88 transition-colors hover:bg-[#F7F1EB]/10 hover:text-[#FFFDFB]"
              >
                <Activity className="h-4 w-4 shrink-0 text-[#E9DCD5]/80" aria-hidden="true" />
                <span className="truncate">{m.dashboard.sidebar.futureshield}</span>
              </Link>
            </li>
            <li>
              <Link
                href="/onboarding"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[#F7F1EB]/88 transition-colors hover:bg-[#F7F1EB]/10 hover:text-[#FFFDFB]"
              >
                <ClipboardCheck className="h-4 w-4 shrink-0 text-[#E9DCD5]/80" aria-hidden="true" />
                <span className="truncate">{m.dashboard.sidebar.onboarding}</span>
              </Link>
            </li>
            <li>
              <Link
                href="/advisor-ai"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[#F7F1EB]/88 transition-colors hover:bg-[#F7F1EB]/10 hover:text-[#FFFDFB]"
              >
                <Sparkles className="h-4 w-4 shrink-0 text-[#E9DCD5]/80" aria-hidden="true" />
                <span className="truncate">{m.dashboard.sidebar.aiAdvisor}</span>
              </Link>
            </li>
            <li>
              <Link
                href="/advisors"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[#F7F1EB]/88 transition-colors hover:bg-[#F7F1EB]/10 hover:text-[#FFFDFB]"
              >
                <Users className="h-4 w-4 shrink-0 text-[#E9DCD5]/80" aria-hidden="true" />
                <span className="truncate">{m.dashboard.sidebar.advisors}</span>
              </Link>
            </li>
            <li>
              <Link
                href="/settings/privacy"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[#F7F1EB]/88 transition-colors hover:bg-[#F7F1EB]/10 hover:text-[#FFFDFB]"
              >
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#E9DCD5]/80" aria-hidden="true" />
                <span className="truncate">{m.dashboard.sidebar.consent}</span>
              </Link>
            </li>
            <li>
              <Link
                href="/settings/account"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[#F7F1EB]/88 transition-colors hover:bg-[#F7F1EB]/10 hover:text-[#FFFDFB]"
              >
                <UserCog className="h-4 w-4 shrink-0 text-[#E9DCD5]/80" aria-hidden="true" />
                <span className="truncate">{m.dashboard.sidebar.account}</span>
              </Link>
            </li>
          </ul>
        </div>

        {/* Live Consent & Boundary Summary Card */}
        <div
          data-testid="discovery-sidebar-consent-card"
          className="rounded-xl border border-[#D8B991]/25 bg-[#1D0811]/40 p-3 text-[11px]"
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="font-semibold text-[#FFFDFB]">Discovery Safeguards</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                consentGuards.suitabilityGranted && policyConsentGuards.documentIntelligenceGranted
                  ? "bg-[#122920] text-[#6EE7B7]"
                  : "bg-[#2B2111] text-[#FCD34D]"
              }`}
            >
              {consentGuards.suitabilityGranted || policyConsentGuards.documentIntelligenceGranted
                ? "Partial / Active"
                : "Strict Defaults"}
            </span>
          </div>
          <ul className="mt-2 space-y-1 text-[10.5px] text-[#E9DCD5]/90">
            <li className="flex items-center justify-between">
              <span>Suitability Match</span>
              <span className="font-semibold">
                {consentGuards.suitabilityGranted ? "Granted" : "Paused"}
              </span>
            </li>
            <li className="flex items-center justify-between">
              <span>PolicyLens Ingest</span>
              <span className="font-semibold">
                {policyConsentGuards.documentIntelligenceGranted ? "Granted" : "Paused"}
              </span>
            </li>
            <li className="flex items-center justify-between">
              <span>AI Q&amp;A / Check</span>
              <span className="font-semibold">
                {consentGuards.aiAdvisoryGranted ? "Granted" : "Paused"}
              </span>
            </li>
          </ul>
          <Link
            href="/settings/privacy"
            onClick={() => setMobileOpen(false)}
            className="mt-2 inline-flex text-[10.5px] font-semibold text-[#D8B991] underline underline-offset-2 hover:text-[#FFFDFB]"
          >
            Manage D2 Consents →
          </Link>
        </div>
      </nav>

      <SidebarLighthouseVisual />
    </div>
  );

  return (
    <div
      data-testid="customer-discovery-shell"
      className="relative flex min-h-screen w-full overflow-x-clip bg-background text-foreground"
    >
      {/* Unified Whole-Shell Seamless Atmospheric Backdrop matching F2-B, F2-C & F3 */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        <div
          className="absolute inset-0 hidden lg:block dark:hidden"
          style={{
            backgroundImage: [
              "radial-gradient(ellipse 32% 64% at 19% 46%, rgba(216, 185, 145, 0.22) 0%, rgba(233, 220, 213, 0.16) 52%, transparent 100%)",
              "radial-gradient(ellipse 42% 54% at 68% 18%, rgba(216, 185, 145, 0.36) 0%, rgba(216, 185, 145, 0.14) 50%, transparent 100%)",
              "radial-gradient(ellipse 38% 50% at 32% 62%, rgba(128, 97, 124, 0.14) 0%, rgba(233, 220, 213, 0.22) 55%, transparent 100%)",
              "radial-gradient(ellipse 44% 48% at 84% 86%, rgba(216, 185, 145, 0.28) 0%, rgba(233, 220, 213, 0.28) 54%, transparent 100%)",
              "linear-gradient(102deg, #4D1D2C 0%, #5D2235 12.2%, #753848 15.4%, #AE828B 17.5%, #E7D6D1 19.6%, #EFE2DA 25%, #F5ECE4 38%, #F7F1EB 65%, #F7F1EB 100%)",
            ].join(", "),
          }}
        />
        <div
          className="absolute inset-0 block lg:hidden dark:hidden"
          style={{
            backgroundImage: [
              "radial-gradient(ellipse 85% 42% at 52% 16%, rgba(216, 185, 145, 0.30) 0%, transparent 72%)",
              "radial-gradient(ellipse 75% 40% at 50% 65%, rgba(128, 97, 124, 0.10) 0%, transparent 72%)",
              "linear-gradient(180deg, #F4EAE2 0%, #F7F1EB 42%, #F3E8DF 100%)",
            ].join(", "),
          }}
        />
        <div
          className="absolute inset-0 hidden dark:lg:block"
          style={{
            backgroundImage: [
              "radial-gradient(ellipse 40% 52% at 24% 36%, rgba(158, 86, 106, 0.18) 0%, rgba(75, 29, 44, 0.10) 56%, transparent 100%)",
              "radial-gradient(ellipse 42% 48% at 70% 22%, rgba(216, 185, 145, 0.13) 0%, rgba(216, 185, 145, 0.04) 52%, transparent 100%)",
              "radial-gradient(ellipse 46% 52% at 48% 76%, rgba(128, 97, 124, 0.14) 0%, transparent 74%)",
              "radial-gradient(ellipse 40% 48% at 86% 86%, rgba(216, 185, 145, 0.09) 0%, transparent 76%)",
              "linear-gradient(104deg, #27121A 0%, #2A141D 13%, #26141C 17.5%, #20151A 22%, #1C1417 31%, #181314 48%, #171213 100%)",
            ].join(", "),
          }}
        />
        <div
          className="absolute inset-0 hidden dark:block dark:lg:hidden"
          style={{
            backgroundImage: [
              "radial-gradient(ellipse 84% 42% at 50% 18%, rgba(158, 86, 106, 0.15) 0%, transparent 72%)",
              "radial-gradient(ellipse 76% 42% at 50% 68%, rgba(216, 185, 145, 0.09) 0%, transparent 72%)",
              "linear-gradient(180deg, #1E1317 0%, #191315 44%, #171213 100%)",
            ].join(", "),
          }}
        />
      </div>

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#FFFDFB] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-[#463A39]"
      >
        Skip to insurance discovery workspace
      </a>

      {/* Desktop Sticky Sidebar */}
      <aside
        aria-label="Insurance discovery sidebar"
        className="relative z-20 hidden w-[252px] shrink-0 bg-transparent lg:block"
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile & Tablet Slide-Over Drawer */}
      {mobileOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Insurance discovery mobile navigation"
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <div
            className="fixed inset-0 bg-[#171213]/65 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-gradient-to-b from-[#652C3D] via-[#4D1E2E] to-[#4B1D2C] shadow-2xl dark:from-[#2A151C] dark:via-[#221318] dark:to-[#1E1316]">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main Seamless Workspace Canvas */}
      <div className="relative flex min-w-0 flex-1 flex-col bg-transparent">
        <WorkspaceAmbientParticlesCanvas />

        <div className="relative z-10 flex min-h-full flex-1 flex-col">
          {/* Top Bar */}
          <header className="relative z-30 flex flex-wrap items-center justify-between gap-3 border-b border-border/40 bg-transparent px-4 py-2.5 backdrop-blur-[2px] sm:px-6 lg:px-8">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open discovery navigation"
                data-testid="discovery-mobile-sidebar-toggle"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border-interactive bg-card text-foreground lg:hidden"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>

              <div className="flex items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 rounded-full border border-border-interactive/70 bg-card/85 px-2.5 py-1 font-semibold text-primary dark:text-accent">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  <span>{activeNav.code}</span>
                </span>
                <span className="font-medium text-foreground">
                  {activeNav.href === "/products"
                    ? m.discovery.navProducts
                    : activeNav.href === "/compare"
                      ? m.discovery.navCompare
                      : activeNav.href === "/recommendations"
                        ? m.discovery.navRecommendations
                        : activeNav.href === "/policy-lens/compare"
                          ? m.discovery.navPolicyCompare
                          : m.discovery.navPolicyLens}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
              <button
                type="button"
                data-testid="global-search-trigger"
                title="Search NaviSuRe workspace (Ctrl+K)"
                onClick={() => setSearchOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border-interactive/80 bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-card"
              >
                <Search className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">{m.workspace.searchButton}</span>
              </button>
              <Link
                href="/compare"
                data-testid="topbar-compare-pill"
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border-interactive bg-surface px-3 text-xs font-semibold text-foreground transition-colors hover:bg-card"
              >
                <Scale className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span>
                  {m.discovery.navCompare} ({shortlistedCount})
                </span>
              </Link>
              <StatusBadge tone="neutral" data-testid="discovery-mode-badge">
                {serviceMode === "mock" ? m.workspace.localPreviewBadge : "Live Mode"}
              </StatusBadge>
              <LocaleSwitcher />
              <ThemeToggle />
              <div
                data-testid="discovery-profile-pill"
                className="inline-flex h-9 items-center gap-2 rounded-full border border-border-interactive/80 bg-surface py-1 pr-3 pl-1.5 text-xs font-medium text-foreground"
              >
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
                  {getInitials(displayName)}
                </span>
                <span className="hidden max-w-[140px] truncate sm:inline">{displayName}</span>
              </div>
            </div>
          </header>

          {/* Main Workspace Region */}
          <main id="main-content" className="flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
            <div className="mx-auto max-w-6xl">{children}</div>
          </main>
        </div>
      </div>
      <CustomerGlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
