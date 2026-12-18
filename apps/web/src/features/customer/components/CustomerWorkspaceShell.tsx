"use client";

import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  ClipboardCheck,
  Compass,
  FileSearch,
  Home,
  LayoutDashboard,
  ListChecks,
  Lock,
  Menu,
  Mic,
  Scale,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserCog,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { LocaleSwitcher } from "@/components/navigation/locale-switcher";
import { ThemeToggle } from "@/components/navigation/theme-toggle";
import { BrandEmblem } from "@/components/shared/brand-emblem";
import type {
  AuthSession,
  ConsentRecord,
  CustomerDiscoveryProfile,
  NotificationPreferences,
  VoiceProviderStatus,
} from "@navisure/shared-types";
import type { SyntheticCustomerActivityItem } from "@/services/mock-data";
import { useAppMessages } from "@/i18n/useAppMessages";
import { useOnboardingStore } from "@/features/onboarding/store/useOnboardingStore";
import { useLiveCustomerSessionSync } from "../hooks/useLiveCustomerSessionSync";
import { useCustomerWorkspaceStore } from "../store/useCustomerWorkspaceStore";
import type { FeaturePreviewTopic } from "./FeaturePreviewModal";
import { CustomerGlobalSearchModal } from "./CustomerGlobalSearchModal";
import { SidebarLighthouseVisual } from "./SidebarLighthouseVisual";
import { TopBarPopovers } from "./TopBarPopovers";
import { WorkspaceAmbientParticlesCanvas } from "./WorkspaceAmbientParticlesCanvas";

export interface SidebarNavEntry {
  id: string;
  label: string;
  icon: typeof LayoutDashboard;
  href?: string;
  badge?: string;
  topic?: Exclude<FeaturePreviewTopic, null>;
  active?: boolean;
}

const PRIMARY_SIDEBAR_LINKS: SidebarNavEntry[] = [
  { id: "dashboard", label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, active: true },
  { id: "onboarding", label: "Guided Onboarding", href: "/onboarding", icon: ClipboardCheck },
  {
    id: "consent",
    label: "Consent & Privacy",
    href: "/settings/privacy",
    icon: ShieldCheck,
  },
  {
    id: "post-auth-consent",
    label: "Post-Auth Consent",
    href: "/onboarding/consent",
    icon: ListChecks,
  },
  {
    id: "account",
    label: "Account Settings",
    href: "/settings/account",
    icon: UserCog,
  },
];

const EXPLORE_SIDEBAR_LINKS: SidebarNavEntry[] = [
  {
    id: "financial-health",
    label: "My Financial Health",
    icon: BarChart3,
    href: "/needs-analysis",
  },
  {
    id: "scenarios",
    label: "Scenarios & Affordability",
    icon: SlidersHorizontal,
    href: "/needs-analysis/scenarios",
  },
  {
    id: "futureshield",
    label: "FutureShield",
    icon: Activity,
    href: "/future-shield",
  },
  {
    id: "policylens",
    label: "PolicyLens",
    icon: FileSearch,
    href: "/policy-lens",
  },
  {
    id: "find-insurance",
    label: "Find My Insurance",
    icon: Compass,
    href: "/recommendations",
  },
  {
    id: "compare",
    label: "Compare Plans",
    icon: Scale,
    href: "/compare",
  },
];

const ADVISORY_AND_SUPPORT_LINKS: SidebarNavEntry[] = [
  {
    id: "advisors",
    label: "Advisors & Appointments",
    icon: Users,
    href: "/advisors",
  },
  {
    id: "ai-advisor",
    label: "Unified AI Advisor",
    icon: Sparkles,
    href: "/advisor-ai",
  },
  {
    id: "voice-ai",
    label: "Voice AI Sessions",
    icon: Mic,
    href: "/voice",
  },
  {
    id: "notifications",
    label: "Notifications",
    icon: Bell,
    href: "/notifications",
  },
  {
    id: "education",
    label: "Education & FAQ",
    icon: BookOpen,
    href: "/education",
  },
];

export interface CustomerWorkspaceShellProps {
  children: ReactNode;
  serviceMode: "mock" | "live";
  session: AuthSession | null;
  syntheticProfile: CustomerDiscoveryProfile | null;
  initialConsents?: ConsentRecord[];
  notificationPrefs: NotificationPreferences;
  voiceStatus: VoiceProviderStatus;
  syntheticActivity: SyntheticCustomerActivityItem[];
  onOpenFeatureModal?: (topic: Exclude<FeaturePreviewTopic, null>) => void;
}

function SidebarNavGroup({
  title,
  items,
  onSelectTopic,
  onNavigate,
}: {
  title?: string;
  items: SidebarNavEntry[];
  onSelectTopic?: (topic: Exclude<FeaturePreviewTopic, null>) => void;
  onNavigate?: () => void;
}) {
  return (
    <div className="space-y-0.5">
      {title ? (
        <p className="px-3 pb-0.5 text-[11px] font-medium tracking-wide text-[#E9DCD5]/75">
          {title}
        </p>
      ) : null}
      <ul className="space-y-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          if (item.href) {
            return (
              <li key={item.id}>
                <Link
                  href={item.href}
                  prefetch={
                    item.href === "/recommendations" ||
                    item.href === "/policy-lens" ||
                    item.href === "/needs-analysis"
                      ? undefined
                      : false
                  }
                  aria-current={item.active ? "page" : undefined}
                  onClick={onNavigate}
                  className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-xs font-medium transition-all motion-reduce:transition-none ${
                    item.active
                      ? "border border-[#D8B991]/40 bg-[#F7F1EB]/16 text-[#FFFDFB] shadow-xs"
                      : "text-[#F7F1EB]/90 hover:bg-[#F7F1EB]/10 hover:text-[#FFFDFB]"
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none ${
                        item.active ? "text-[#D8B991]" : "text-[#E9DCD5]/85"
                      }`}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </span>
                </Link>
              </li>
            );
          }

          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => {
                  if (item.topic && onSelectTopic) {
                    onSelectTopic(item.topic);
                    onNavigate?.();
                  }
                }}
                className="group flex w-full items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-left text-xs font-medium text-[#F7F1EB]/88 transition-colors hover:bg-[#F7F1EB]/10 hover:text-[#FFFDFB]"
              >
                <span className="inline-flex min-w-0 items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0 text-[#E9DCD5]/80" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge ? (
                  <span className="shrink-0 rounded-md border border-[#D8B991]/25 bg-[#1D0811]/45 px-1.5 py-0.5 text-[10px] font-semibold text-[#E9DCD5]">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function CustomerWorkspaceShell({
  children,
  serviceMode,
  session,
  syntheticProfile,
  initialConsents,
  notificationPrefs,
  voiceStatus,
  syntheticActivity,
  onOpenFeatureModal,
}: CustomerWorkspaceShellProps) {
  const { m } = useAppMessages();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const { activeSession } = useLiveCustomerSessionSync({
    serviceMode,
    ssrSession: session,
    initialConsents,
    initialProfile: syntheticProfile,
  });

  const primarySidebarLinks: SidebarNavEntry[] = PRIMARY_SIDEBAR_LINKS.map((item) => {
    const labelMap: Record<string, string> = {
      dashboard: m.dashboard.sidebar.dashboard,
      onboarding: m.dashboard.sidebar.onboarding,
      consent: m.dashboard.sidebar.consent,
      "post-auth-consent": m.settings.consentNav,
      account: m.dashboard.sidebar.account,
    };
    return { ...item, label: labelMap[item.id] ?? item.label };
  });

  const exploreSidebarLinks: SidebarNavEntry[] = EXPLORE_SIDEBAR_LINKS.map((item) => {
    const labelMap: Record<string, string> = {
      "financial-health": m.dashboard.sidebar.financialHealth,
      scenarios: m.financial.navScenarios,
      futureshield: m.dashboard.sidebar.futureshield,
      policylens: m.dashboard.sidebar.policylens,
      "find-insurance": m.dashboard.sidebar.findInsurance,
      compare: m.discovery.navCompare,
    };
    return { ...item, label: labelMap[item.id] ?? item.label };
  });

  const advisorySidebarLinks: SidebarNavEntry[] = ADVISORY_AND_SUPPORT_LINKS.map((item) => {
    const labelMap: Record<string, string> = {
      advisors: m.dashboard.sidebar.advisors,
      "ai-advisor": m.dashboard.sidebar.aiAdvisor,
      "voice-ai": m.dashboard.sidebar.voiceAi,
      notifications: m.dashboard.sidebar.notifications,
      education: m.dashboard.sidebar.education,
    };
    return { ...item, label: labelMap[item.id] ?? item.label };
  });

  const onboardingName = useOnboardingStore((s) => s.record.personal.fullName);
  const workspaceProfile = useCustomerWorkspaceStore((s) => s.accountProfile);
  const workspaceOrigin = useCustomerWorkspaceStore((s) => s.accountProfileOrigin);

  const displayName = activeSession?.fullName
    ? activeSession.fullName
    : activeSession?.email
      ? activeSession.email.split("@")[0] || "Customer"
      : onboardingName.status === "known" && onboardingName.value
        ? onboardingName.value
        : workspaceOrigin === "local_preview_edited" || workspaceOrigin === "live_verified"
          ? workspaceProfile.fullName
          : serviceMode === "live"
            ? "Customer"
            : "Aarav Sharma";

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape" && mobileOpen) {
        setMobileOpen(false);
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [mobileOpen]);

  const sidebarContent = (
    <div className="relative flex h-full flex-col overflow-hidden text-[#F7F1EB]">
      {/* Top Golden Constellation Trail Glow behind Brand Header */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 left-0 h-28 opacity-85"
        style={{
          background:
            "radial-gradient(ellipse 90% 80% at 75% 12%, rgba(216, 185, 145, 0.34) 0%, rgba(158, 86, 106, 0.14) 52%, transparent 100%)",
        }}
      />

      {/* Brand Lockup */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-4 pb-3">
        <Link
          href="/"
          aria-label="NaviSuRe public landing page"
          className="inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-[#E5C8A3]"
        >
          <span className="inline-flex items-center rounded-xl border border-[#D8B991]/55 bg-[#F7F1EB] p-1 shadow-xs">
            <BrandEmblem size="sm" priority className="[&_img]:h-7" />
          </span>
          <span className="font-display text-xl font-semibold tracking-tight text-[#FFFDFB]">
            NaviSuRe
          </span>
        </Link>

        {mobileOpen ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close customer sidebar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8B991]/30 text-[#F7F1EB] lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Scrollable Nav Groups (visual scrollbar hidden while preserving full scroll behavior) */}
      <nav
        aria-label="Customer workspace sidebar navigation"
        data-testid="customer-workspace-nav"
        className="nsr-scrollbar-none relative z-10 flex-1 space-y-2 overflow-y-auto px-3 py-1"
      >
        <SidebarNavGroup
          items={primarySidebarLinks}
          onSelectTopic={onOpenFeatureModal}
          onNavigate={() => setMobileOpen(false)}
        />
        <div className="border-t border-[#D8B991]/15 pt-2">
          <SidebarNavGroup
            title={m.dashboard.sidebar.groupExplore}
            items={exploreSidebarLinks}
            onSelectTopic={onOpenFeatureModal}
            onNavigate={() => setMobileOpen(false)}
          />
        </div>
        <div className="border-t border-[#D8B991]/15 pt-2">
          <SidebarNavGroup
            title={m.dashboard.sidebar.groupAdvisory}
            items={advisorySidebarLinks}
            onSelectTopic={onOpenFeatureModal}
            onNavigate={() => setMobileOpen(false)}
          />
        </div>
      </nav>

      {/* Bottom-Left Lighthouse & Golden Trail Visual */}
      <SidebarLighthouseVisual />
    </div>
  );

  return (
    <div
      data-testid="customer-workspace-shell"
      className="relative flex min-h-screen w-full overflow-x-clip bg-background text-foreground"
    >
      {/* Unified Whole-Shell Seamless Atmospheric Backdrop (z-0 behind sidebar + workspace) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        {/* Desktop Light Mode: Broad Multi-Stop Burgundy -> Dusty Rose -> Illuminated Warm Ivory Sweep */}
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

        {/* Mobile/Tablet Light Mode: Illuminated Warm Ivory Atmosphere */}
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

        {/* Desktop Dark Mode: Broad Seamless Burgundy/Plum -> Nocturnal Canvas (#171213) Sweep */}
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

        {/* Mobile/Tablet Dark Mode: Rich Nocturnal Atmosphere */}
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
        Skip to customer dashboard
      </a>

      {/* Desktop Seamless Sidebar (transparent over unified multi-layer shell gradient; nav stays sticky) */}
      <aside
        aria-label="Customer navigation sidebar"
        data-testid="customer-desktop-sidebar"
        className="relative z-20 hidden w-[252px] shrink-0 bg-transparent lg:block"
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile & Tablet Slide-Over Burgundy Drawer */}
      {mobileOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Customer mobile navigation"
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

      {/* Continuous Seamlessly Blended Workspace Canvas */}
      <div
        data-testid="customer-workspace-surface"
        className="relative flex min-w-0 flex-1 flex-col bg-transparent"
      >
        <WorkspaceAmbientParticlesCanvas />

        <div className="relative z-10 flex min-h-full flex-1 flex-col">
          {/* Top Utility Header */}
          <header className="relative z-30 flex flex-wrap items-center justify-between gap-3 border-b border-border/40 bg-transparent px-4 py-2.5 backdrop-blur-[2px] sm:px-6 lg:px-8">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open customer navigation menu"
                data-testid="mobile-sidebar-toggle"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border-interactive bg-card text-foreground hover:bg-elevated lg:hidden"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>

              <div className="flex items-center gap-2 lg:hidden">
                <BrandEmblem size="sm" className="[&_img]:h-6" />
                <span className="font-display text-base font-semibold text-foreground">
                  NaviSuRe
                </span>
              </div>

              <div className="hidden items-center gap-2 text-xs text-foreground/85 sm:flex">
                <Link
                  href="/"
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-foreground/85 hover:bg-elevated hover:text-foreground"
                >
                  <Home className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Public</span>
                </Link>
                <span aria-hidden="true">/</span>
                <span className="font-medium text-foreground">Customer Workspace</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="global-search-trigger"
                title="Search NaviSuRe workspace (Ctrl+K)"
                onClick={() => setSearchOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border-interactive/80 bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-elevated"
              >
                <Search className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">{m.workspace.searchButton}</span>
                <kbd
                  aria-hidden="true"
                  className="hidden rounded border border-border bg-card px-1.5 py-0.5 text-[10px] text-muted-foreground md:inline"
                >
                  Ctrl K
                </kbd>
              </button>
              <LocaleSwitcher />
              <ThemeToggle />
              <TopBarPopovers
                serviceMode={serviceMode}
                session={activeSession}
                displayName={displayName}
                notificationPrefs={notificationPrefs}
                voiceStatus={voiceStatus}
                syntheticActivity={syntheticActivity}
                onOpenModal={
                  onOpenFeatureModal ? (topic) => onOpenFeatureModal(topic) : undefined
                }
              />
            </div>
          </header>

          {/* Main Workspace Content */}
          <main id="main-content" className="flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
            {children}
          </main>

          {/* Subtle Compliance Footer */}
          <footer className="border-t border-border/40 bg-transparent px-4 py-3 text-[11px] text-foreground/80 backdrop-blur-[2px] sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3 w-3 text-primary dark:text-accent" aria-hidden="true" />
                <span>
                  {serviceMode === "live"
                    ? "NaviSuRe · Team SyNtRax · BFSI-02 · LIVE MODE (Authenticated Session · PostgreSQL Identity Active)"
                    : "NaviSuRe · Team SyNtRax · BFSI-02 · MOCK MODE (14 synthetic products, 200 synthetic profiles, 15 synthetic advisors)"}
                </span>
              </span>
              <span>
                {serviceMode === "live"
                  ? "WCAG 2.2 AA Target · Live Identity & Consent Active"
                  : "WCAG 2.2 AA Target · No Live Financial Engine or Database Active"}
              </span>
            </div>
          </footer>
        </div>
      </div>
      <CustomerGlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
