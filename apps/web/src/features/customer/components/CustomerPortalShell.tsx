"use client";

import {
  ArrowLeft,
  ChevronRight,
  Home,
  Lock,
  Menu,
  Search,
  X,
} from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { AuthSession } from "@navisure/shared-types";
import { LocaleSwitcher } from "@/components/navigation/locale-switcher";
import { ThemeToggle } from "@/components/navigation/theme-toggle";
import { BrandEmblem } from "@/components/shared/brand-emblem";
import { useOnboardingStore } from "@/features/onboarding/store/useOnboardingStore";
import {
  MOCK_NOTIFICATION_PREFERENCES,
  MOCK_VOICE_STATUS,
  SYNTHETIC_CUSTOMER_ACTIVITY,
} from "@/services/mock-data";
import {
  CUSTOMER_PORTAL_NAV,
  resolveBreadcrumbTrail,
  type CustomerPortalNavEntry,
} from "../config/customerNavigation";
import { useLiveCustomerSessionSync } from "../hooks/useLiveCustomerSessionSync";
import { useCustomerWorkspaceStore } from "../store/useCustomerWorkspaceStore";
import { CustomerGlobalSearchModal } from "./CustomerGlobalSearchModal";
import { SidebarLighthouseVisual } from "./SidebarLighthouseVisual";
import { TopBarPopovers } from "./TopBarPopovers";
import { WorkspaceAmbientParticlesCanvas } from "./WorkspaceAmbientParticlesCanvas";

export interface CustomerPortalShellProps {
  children: ReactNode;
  serviceMode: "mock" | "live";
  session: AuthSession | null;
}

const GROUP_TITLES: Array<{
  key: CustomerPortalNavEntry["group"];
  label: string;
}> = [
  { key: "ai_voice_advisory", label: "AI, Voice & Advisory" },
  { key: "financial_and_discovery", label: "Financial & Discovery" },
  { key: "guidance_settings", label: "Guidance & Settings" },
];

export function CustomerPortalShell({
  children,
  serviceMode,
  session,
}: CustomerPortalShellProps) {
  const { m } = useAppMessages();
  const pathname = usePathname() ?? "/advisor-ai";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const { activeSession } = useLiveCustomerSessionSync({
    serviceMode,
    ssrSession: session,
  });

  const onboardingName = useOnboardingStore((s) => s.record.personal.fullName);
  const accountProfile = useCustomerWorkspaceStore((s) => s.accountProfile);
  const accountOrigin = useCustomerWorkspaceStore((s) => s.accountProfileOrigin);

  const displayName = activeSession?.fullName
    ? activeSession.fullName
    : activeSession?.email
      ? activeSession.email.split("@")[0] || "Customer"
      : accountOrigin === "local_preview_edited" || accountOrigin === "live_verified"
        ? accountProfile.fullName
        : onboardingName.status === "known" && onboardingName.value
          ? onboardingName.value
          : serviceMode === "live"
            ? "Customer"
            : accountProfile.fullName;

  const breadcrumbs = resolveBreadcrumbTrail(pathname);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape" && mobileOpen) {
        setMobileOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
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

      {/* Brand Header */}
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
            aria-label="Close portal navigation"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8B991]/30 text-[#F7F1EB] lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Scrollable Navigation */}
      <nav
        aria-label="Customer portal navigation"
        data-testid="customer-portal-nav"
        className="nsr-scrollbar-none relative z-10 flex-1 space-y-3 overflow-y-auto px-3 py-1"
      >
        <div className="space-y-1">
          <Link
            href="/dashboard"
            data-testid="portal-back-to-dashboard"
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

          <Link
            href="/onboarding"
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
              pathname === "/onboarding"
                ? "bg-[#F7F1EB]/18 text-[#FFFDFB]"
                : "text-[#F7F1EB]/88 hover:bg-[#F7F1EB]/10 hover:text-[#FFFDFB]"
            }`}
          >
            <span>{m.dashboard.sidebar.onboarding}</span>
          </Link>
        </div>

        {GROUP_TITLES.map((group) => {
          const items = CUSTOMER_PORTAL_NAV.filter((i) => i.group === group.key);
          const groupLabel =
            group.key === "ai_voice_advisory"
              ? m.workspace.groupAiVoice
              : group.key === "financial_and_discovery"
                ? m.workspace.groupFinancialDiscovery
                : m.workspace.groupGuidanceSettings;
          const navLabelById: Record<string, string> = {
            "advisor-ai": m.workspace.aiAdvisor,
            "voice-ai": m.workspace.voiceSessions,
            advisors: m.workspace.advisors,
            appointments: m.workspace.appointments,
            notifications: m.workspace.notifications,
            "financial-health": m.workspace.navMyFinancialHealth,
            scenarios: m.workspace.navScenarios,
            futureshield: m.workspace.navFutureShield,
            products: m.workspace.navCatalog,
            "find-insurance": m.workspace.navFindInsurance,
            compare: m.workspace.navComparePlans,
            policylens: m.workspace.navPolicyLens,
            "policy-compare": m.workspace.navComparePolicies,
            education: m.workspace.education,
            faq: m.workspace.faq,
            consent: m.settings.consentNav,
            privacy: m.dashboard.sidebar.consent,
            account: m.dashboard.sidebar.account,
            "notif-settings": m.settings.notifNav,
            security: m.settings.securityNav,
          };
          return (
            <div key={group.key} className="space-y-1 border-t border-[#D8B991]/15 pt-2.5">
              <p className="px-3 pb-0.5 text-[11px] font-medium tracking-wide text-[#E9DCD5]/75">
                {groupLabel}
              </p>
              <ul className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const isCurrent = pathname === item.href;
                  const translatedLabel = navLabelById[item.id] ?? item.label;
                  return (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        prefetch={false}
                        data-testid={`portal-nav-${item.id}`}
                        aria-current={isCurrent ? "page" : undefined}
                        onClick={() => setMobileOpen(false)}
                        title={translatedLabel}
                        className={`flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                          isCurrent
                            ? "border border-[#D8B991]/45 bg-[#F7F1EB]/18 text-[#FFFDFB] shadow-xs"
                            : "text-[#F7F1EB]/88 hover:bg-[#F7F1EB]/10 hover:text-[#FFFDFB]"
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isCurrent ? "text-[#D8B991]" : "text-[#E9DCD5]/80"
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{translatedLabel}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <SidebarLighthouseVisual />
    </div>
  );

  return (
    <div
      data-testid="customer-portal-shell"
      className="relative flex min-h-screen w-full overflow-x-clip bg-background text-foreground"
    >
      {/* Unified Burgundy-to-Ivory/Nocturnal Seamless Atmospheric Canvas */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        <div
          className="absolute inset-0 hidden lg:block dark:hidden"
          style={{
            backgroundImage: [
              "radial-gradient(ellipse 32% 64% at 19% 46%, rgba(216, 185, 145, 0.22) 0%, rgba(233, 220, 213, 0.16) 52%, transparent 100%)",
              "radial-gradient(ellipse 42% 54% at 68% 18%, rgba(216, 185, 145, 0.36) 0%, rgba(216, 185, 145, 0.14) 50%, transparent 100%)",
              "radial-gradient(ellipse 38% 50% at 32% 62%, rgba(128, 97, 124, 0.14) 0%, rgba(233, 220, 213, 0.22) 55%, transparent 100%)",
              "linear-gradient(102deg, #4D1D2C 0%, #5D2235 12.2%, #753848 15.4%, #AE828B 17.5%, #E7D6D1 19.6%, #EFE2DA 25%, #F5ECE4 38%, #F7F1EB 65%, #F7F1EB 100%)",
            ].join(", "),
          }}
        />
        <div
          className="absolute inset-0 block lg:hidden dark:hidden"
          style={{
            backgroundImage:
              "linear-gradient(180deg, #F4EAE2 0%, #F7F1EB 42%, #F3E8DF 100%)",
          }}
        />
        <div
          className="absolute inset-0 hidden dark:lg:block"
          style={{
            backgroundImage: [
              "radial-gradient(ellipse 40% 52% at 24% 36%, rgba(158, 86, 106, 0.18) 0%, rgba(75, 29, 44, 0.10) 56%, transparent 100%)",
              "radial-gradient(ellipse 42% 48% at 70% 22%, rgba(216, 185, 145, 0.13) 0%, rgba(216, 185, 145, 0.04) 52%, transparent 100%)",
              "linear-gradient(104deg, #27121A 0%, #2A141D 13%, #26141C 17.5%, #20151A 22%, #1C1417 31%, #181314 48%, #171213 100%)",
            ].join(", "),
          }}
        />
        <div
          className="absolute inset-0 hidden dark:block dark:lg:hidden"
          style={{
            backgroundImage:
              "linear-gradient(180deg, #1E1317 0%, #191315 44%, #171213 100%)",
          }}
        />
      </div>

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#FFFDFB] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-[#463A39]"
      >
        Skip to workspace content
      </a>

      {/* Desktop Sidebar */}
      <aside
        aria-label="Customer workspace navigation sidebar"
        data-testid="portal-desktop-sidebar"
        className="relative z-20 hidden w-[252px] shrink-0 bg-transparent lg:block"
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Customer portal mobile navigation"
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

      <div className="relative flex min-w-0 flex-1 flex-col bg-transparent">
        <WorkspaceAmbientParticlesCanvas />

        <div className="relative z-10 flex min-h-full flex-1 flex-col">
          {/* Header with Breadcrumbs, Global Search (Ctrl+K), Theme, Locale & Popovers */}
          <header className="relative z-30 flex flex-wrap items-center justify-between gap-3 border-b border-border/40 bg-transparent px-4 py-2.5 backdrop-blur-[2px] sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open customer portal menu"
                data-testid="portal-mobile-sidebar-toggle"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border-interactive bg-card text-foreground hover:bg-elevated lg:hidden"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>

              <nav
                aria-label="Breadcrumb"
                data-testid="portal-breadcrumbs"
                className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
              >
                <Link
                  href="/dashboard"
                  aria-label={m.dashboard.hero.badge}
                  className="inline-flex items-center gap-1 font-medium text-foreground/85 hover:text-foreground"
                >
                  <Home className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{m.dashboard.hero.badge}</span>
                </Link>
                {breadcrumbs.slice(1).map((crumb, idx) => (
                  <span key={idx} className="inline-flex items-center gap-1.5">
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    {crumb.href ? (
                      <Link
                        href={crumb.href}
                        className="font-medium text-foreground/85 hover:text-foreground"
                      >
                        {crumb.label}
                      </Link>
                    ) : (
                      <span className="font-semibold text-foreground">{crumb.label}</span>
                    )}
                  </span>
                ))}
              </nav>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="global-search-trigger"
                title="Search workspace (Ctrl+K)"
                onClick={() => setSearchOpen(true)}
                className="inline-flex h-9 items-center gap-2 rounded-full border border-border-interactive/80 bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-elevated"
              >
                <Search className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">{m.workspace.searchButton}</span>
              </button>
              <LocaleSwitcher />
              <ThemeToggle />
              <TopBarPopovers
                serviceMode={serviceMode}
                session={activeSession}
                displayName={displayName}
                notificationPrefs={MOCK_NOTIFICATION_PREFERENCES}
                voiceStatus={MOCK_VOICE_STATUS}
                syntheticActivity={SYNTHETIC_CUSTOMER_ACTIVITY}
              />
            </div>
          </header>

          <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
            {children}
          </main>

          <footer className="border-t border-border/40 bg-transparent px-4 py-3 text-[11px] text-foreground/80 backdrop-blur-[2px] sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3 w-3 text-primary dark:text-accent" aria-hidden="true" />
                <span>
                  {serviceMode === "live"
                    ? "NaviSuRe · Team SyNtRax · LIVE MODE (PostgreSQL RLS & FastAPI Backend)"
                    : "NaviSuRe · Team SyNtRax · MOCK MODE (Local Preview & Synthetic Fixtures)"}
                </span>
              </span>
              <span>
                {serviceMode === "live"
                  ? "WCAG 2.2 AA Target · Live Financial, PolicyLens & AI Services Active"
                  : "WCAG 2.2 AA Target · Live Backend, AI/ML & Advisory Endpoints Pending"}
              </span>
            </div>
          </footer>
        </div>
      </div>

      <CustomerGlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
