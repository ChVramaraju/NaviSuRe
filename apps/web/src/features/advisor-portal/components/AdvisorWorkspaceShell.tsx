"use client";

import {
  Activity,
  Bell,
  Lock,
  Menu,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import type { AuthSession } from "@navisure/shared-types";
import { LocaleSwitcher } from "@/components/navigation/locale-switcher";
import { ThemeToggle } from "@/components/navigation/theme-toggle";
import { BrandEmblem } from "@/components/shared/brand-emblem";
import { useAdvisorConnectionStore } from "@/features/advisor-connection/store/useAdvisorConnectionStore";
import { SidebarLighthouseVisual } from "@/features/customer/components/SidebarLighthouseVisual";
import { WorkspaceAmbientParticlesCanvas } from "@/features/customer/components/WorkspaceAmbientParticlesCanvas";
import { useAppMessages, useIsHydrated } from "@/i18n/useAppMessages";
import { cn } from "@/lib/cn";
import { getNaviSureService, getServiceMode } from "@/services/service-provider";
import { ADVISOR_NAV_GROUPS, ADVISOR_NAV_ITEMS } from "../config/advisorNavigation";
import type { AdvisorPersonaPreviewMode } from "../model/advisorPortalTypes";
import {
  isPersonaPreviewSwitcherEnabled,
  resolveAdvisorPortalAccess,
} from "../services/advisorPortalAdapter";
import { useAdvisorPortalStore } from "../store/useAdvisorPortalStore";
import { AdvisorAccessForbiddenState } from "./AdvisorAccessForbiddenState";
import { VerificationStatusBanner } from "./VerificationStatusBanner";

const GROUP_LABEL_MAP = {
  groupPractice: "navPractice",
  groupScheduling: "navScheduling",
  groupIntelligence: "navIntelligence",
  groupAccount: "navInsights",
} as const;

export function AdvisorWorkspaceShell({
  children,
  initialSession = null,
}: {
  children: ReactNode;
  initialSession?: AuthSession | null;
}) {
  const pathname = usePathname() ?? "/advisor/dashboard";
  const { m } = useAppMessages();
  const hydrated = useIsHydrated();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const serviceMode = getServiceMode();
  const previewSwitcherEnabled = isPersonaPreviewSwitcherEnabled(serviceMode);
  const [liveSession, setLiveSessionState] = useState<AuthSession | null>(initialSession);
  const [liveSessionChecked, setLiveSessionChecked] = useState(
    serviceMode !== "live" || Boolean(initialSession),
  );

  const personaMode = useAdvisorPortalStore((s) => s.personaMode);
  const setPersonaMode = useAdvisorPortalStore((s) => s.setPersonaMode);
  const activeAdvisorId = useAdvisorPortalStore((s) => s.activeAdvisorId);
  const advisorProfilesById = useAdvisorPortalStore((s) => s.advisorProfilesById);
  const notifications = useAdvisorPortalStore((s) => s.notifications);
  const lastError = useAdvisorPortalStore((s) => s.lastError);
  const lastActionNotice = useAdvisorPortalStore((s) => s.lastActionNotice);
  const clearFeedback = useAdvisorPortalStore((s) => s.clearFeedback);
  const syncCustomerBookingSnapshot = useAdvisorPortalStore((s) => s.syncCustomerBookingSnapshot);

  useEffect(() => {
    if (serviceMode !== "live") return;
    if (initialSession) {
      useAdvisorPortalStore.getState().setLiveSession(initialSession);
    }
    let active = true;
    getNaviSureService()
      .getCurrentSession()
      .then((session) => {
        if (!active) return;
        const resolved = session ?? initialSession;
        setLiveSessionState(resolved);
        setLiveSessionChecked(true);
        useAdvisorPortalStore.getState().setLiveSession(resolved);
      })
      .catch(() => {
        if (!active) return;
        if (!initialSession) {
          setLiveSessionState(null);
        }
        setLiveSessionChecked(true);
      });
    return () => {
      active = false;
    };
  }, [serviceMode, initialSession]);

  // Read-only snapshot sync from frozen Customer booking store — Local Preview only; live mode uses server API.
  useEffect(() => {
    if (serviceMode === "live") return;
    const syncNow = () => {
      const custAppointments = useAdvisorConnectionStore.getState().appointments;
      syncCustomerBookingSnapshot(custAppointments);
    };
    syncNow();
    const unsubscribe = useAdvisorConnectionStore.subscribe((state) => {
      syncCustomerBookingSnapshot(state.appointments);
    });
    return () => unsubscribe();
  }, [serviceMode, activeAdvisorId, syncCustomerBookingSnapshot]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [mobileMenuOpen]);

  const access = resolveAdvisorPortalAccess({
    serviceMode,
    personaMode,
    liveSessionRole:
      liveSession?.role === "ops" ? null : (liveSession?.role ?? null),
    liveAdvisorId: liveSession?.userId ?? null,
  });

  const activeProfile = advisorProfilesById[activeAdvisorId];
  const advisorNotifications = notifications.filter((n) => n.advisorId === activeAdvisorId);
  const unreadCount = advisorNotifications.filter((n) => !n.read).length;

  const getGroupLabel = (key: keyof typeof m.advisorPortal): string =>
    (m.advisorPortal[key] as string) ?? "";

  const activeNavItem =
    ADVISOR_NAV_ITEMS.find((item) => pathname.startsWith(item.href)) ?? ADVISOR_NAV_ITEMS[0]!;

  const renderNavContent = (onNavigate?: () => void) => (
    <div className="relative flex h-full flex-col overflow-hidden text-[#F7F1EB]">
      {/* Subtle Top Constellation Glow behind Brand Header */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 left-0 h-28 opacity-85"
        style={{
          background:
            "radial-gradient(ellipse 90% 80% at 75% 12%, rgba(216, 185, 145, 0.32) 0%, rgba(158, 86, 106, 0.14) 52%, transparent 100%)",
        }}
      />

      {/* Brand Lockup Header */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-4 pt-4 pb-3">
        <Link
          href="/advisor/dashboard"
          onClick={onNavigate}
          className="inline-flex min-w-0 items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C8A3]"
        >
          <span className="inline-flex shrink-0 items-center rounded-xl border border-[#D8B991]/55 bg-[#F7F1EB] p-1 shadow-xs">
            <BrandEmblem size="sm" priority className="[&_img]:h-7" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-semibold leading-tight tracking-tight text-[#FFFDFB]">
              NaviSuRe
            </p>
            <p className="truncate text-[10px] font-medium tracking-wider text-[#D8B991] uppercase">
              {m.advisorPortal.portalTitle}
            </p>
          </div>
        </Link>

        {mobileMenuOpen ? (
          <button
            type="button"
            aria-label="Close advisor navigation menu"
            onClick={() => setMobileMenuOpen(false)}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D8B991]/35 text-[#F7F1EB] transition-colors hover:bg-[#FFFDFB]/10 lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Scrollable Nav Groups with sleek transparent-track thin scrollbar */}
      <nav
        aria-label="Advisor workspace navigation"
        className="nsr-scrollbar-thin relative z-10 flex-1 space-y-2 overflow-y-auto px-3 py-1"
      >
        {ADVISOR_NAV_GROUPS.map((group, groupIndex) => {
          const items = ADVISOR_NAV_ITEMS.filter((item) => item.group === group.key);
          const groupMsgKey = GROUP_LABEL_MAP[group.titleKey];
          return (
            <div
              key={group.key}
              className={cn("space-y-0.5", groupIndex > 0 && "border-t border-[#D8B991]/15 pt-2")}
            >
              <p className="px-3 pb-0.5 text-[10px] font-semibold tracking-wider text-[#E9DCD5]/75 uppercase">
                {getGroupLabel(groupMsgKey)}
              </p>
              <ul className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const label = getGroupLabel(item.labelKey);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        aria-current={active ? "page" : undefined}
                        title={label}
                        className={cn(
                          "group flex min-w-0 items-center justify-between gap-2 rounded-xl px-3 py-1 text-xs font-medium transition-all motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C8A3]",
                          active
                            ? "border border-[#D8B991]/45 bg-[#F7F1EB]/16 text-[#FFFDFB] shadow-xs"
                            : "text-[#F7F1EB]/88 hover:bg-[#F7F1EB]/10 hover:text-[#FFFDFB]",
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Icon
                            className={cn(
                              "h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none",
                              active ? "text-[#D8B991]" : "text-[#E9DCD5]/85",
                            )}
                            aria-hidden="true"
                          />
                          <span className="truncate">{label}</span>
                        </span>
                        {item.href === "/advisor/notifications" && unreadCount > 0 && (
                          <span className="shrink-0 rounded-full bg-[#D8B991] px-1.5 py-0.5 text-[10px] font-semibold text-[#171213]">
                            {unreadCount}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Bottom Compact Consent Boundary Strip + Golden Trail Lighthouse */}
      <div className="relative z-10 shrink-0 px-3 pt-1.5">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#D8B991]/25 bg-[#171213]/35 px-2.5 py-1.5 text-[10px] text-[#E9DCD5]">
          <span className="inline-flex min-w-0 items-center gap-1 font-semibold text-[#D8B991]">
            <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {serviceMode === "live" ? m.advisorPortal.liveRoleLockedNote : "Privacy Active"}
            </span>
          </span>
          <div className="flex shrink-0 items-center gap-2">
            {serviceMode === "live" &&
              (liveSession?.role === "admin" ||
                liveSession?.role === "ops" ||
                liveSession?.availableRoles?.includes("admin") ||
                liveSession?.availableRoles?.includes("ops")) && (
                <Link
                  href="/admin"
                  onClick={onNavigate}
                  className="font-medium text-[#D8B991] underline-offset-4 hover:underline"
                >
                  Admin
                </Link>
              )}
            <Link
              href="/dashboard"
              onClick={onNavigate}
              className="font-medium text-[#F7F1EB] underline-offset-4 hover:text-[#D8B991] hover:underline"
            >
              Customer Portal →
            </Link>
          </div>
        </div>
      </div>

      {/* Bottom-Left Lighthouse & Golden Trail Visual (matching approved Customer Sanctuary) */}
      <div className="relative z-10 shrink-0 opacity-90">
        <SidebarLighthouseVisual />
      </div>
    </div>
  );

  return (
    <div
      data-testid="advisor-workspace-shell"
      className="relative flex min-h-screen w-full overflow-x-clip bg-background text-foreground"
    >
      {/* Unified Whole-Shell Seamless Atmospheric Backdrop (matching approved Customer Workspace) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        {/* Desktop Light Mode: Broad Burgundy -> Dusty Rose -> Illuminated Warm Ivory Sweep */}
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

        {/* Desktop Dark Mode: Seamless Burgundy/Plum -> Nocturnal Canvas (#171213) Sweep */}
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

        {/* Mobile/Tablet Dark Mode: Nocturnal Atmosphere */}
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
        href="#advisor-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground"
      >
        {m.advisorPortal.skipToContent}
      </a>

      {/* Desktop Seamless Sidebar (matches Customer w-[252px] proportion & transparent gradient blending) */}
      <aside
        aria-label="Advisor desktop navigation"
        className="relative z-20 hidden w-[252px] shrink-0 bg-transparent lg:block"
      >
        <div className="sticky top-0 h-screen">{renderNavContent()}</div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Advisor mobile navigation"
        >
          <div
            className="fixed inset-0 bg-[#171213]/65 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-gradient-to-b from-[#652C3D] via-[#4D1E2E] to-[#4B1D2C] shadow-2xl dark:from-[#2A151C] dark:via-[#221318] dark:to-[#1E1316]">
            {renderNavContent(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Workspace Surface + Restored Ambient Particle Layer */}
      <div className="relative flex min-w-0 flex-1 flex-col bg-transparent">
        <WorkspaceAmbientParticlesCanvas />

        <div className="relative z-10 flex min-h-full flex-1 flex-col">
          {/* Translucent Blended Top Utility Header */}
          <header className="sticky top-0 z-30 border-b border-border/50 bg-surface/65 px-4 py-2.5 backdrop-blur-md sm:px-6 lg:px-8">
            <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  aria-label="Open advisor navigation menu"
                  onClick={() => setMobileMenuOpen(true)}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border-interactive bg-card/90 text-foreground transition-colors hover:bg-elevated lg:hidden"
                >
                  <Menu className="h-4 w-4" aria-hidden="true" />
                </button>
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-medium text-muted-foreground">
                    {m.advisorPortal.portalTitle} /{" "}
                    <span className="font-semibold text-foreground">
                      {getGroupLabel(activeNavItem.labelKey as keyof typeof m.advisorPortal)}
                    </span>
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-border-interactive/80 bg-card/80 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                      <Activity
                        className="h-3 w-3 text-primary dark:text-accent"
                        aria-hidden="true"
                      />
                      <span>
                        {serviceMode === "live" ? "Live Mode" : "Local Preview · Synthetic Demo"}
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Mock/Preview-only Persona Switcher (ADV-Q3): completely hidden in live mode */}
                {previewSwitcherEnabled && (
                  <label
                    htmlFor="advisor-persona-switcher"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border-interactive bg-card/90 px-2.5 py-1 text-xs shadow-2xs"
                  >
                    <span className="hidden text-[11px] font-medium text-muted-foreground sm:inline">
                      {m.advisorPortal.localPreviewPersonaLabel}:
                    </span>
                    <select
                      id="advisor-persona-switcher"
                      data-testid="advisor-persona-switcher"
                      data-hydrated={hydrated ? "true" : "false"}
                      aria-label={m.advisorPortal.localPreviewPersonaLabel}
                      value={personaMode}
                      onChange={(e) => setPersonaMode(e.target.value as AdvisorPersonaPreviewMode)}
                      className="bg-transparent text-xs font-medium text-foreground focus:outline-none"
                    >
                      <option value="verified_advisor" className="bg-surface text-foreground">
                        Verified Advisor (syn-adv-01)
                      </option>
                      <option value="pending_advisor" className="bg-surface text-foreground">
                        Pending Verification (syn-adv-14)
                      </option>
                      <option value="unauthorized_customer" className="bg-surface text-foreground">
                        Unauthorized Customer (403 Test)
                      </option>
                    </select>
                  </label>
                )}

                <button
                  type="button"
                  onClick={() =>
                    syncCustomerBookingSnapshot(useAdvisorConnectionStore.getState().appointments)
                  }
                  title={m.advisorPortal.syncCustomerBookings}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border-interactive bg-card/90 px-2.5 py-1 text-xs font-medium text-foreground shadow-2xs transition-colors hover:bg-elevated"
                >
                  <RefreshCw
                    className="h-3.5 w-3.5 text-primary dark:text-accent"
                    aria-hidden="true"
                  />
                  <span className="hidden md:inline">{m.advisorPortal.syncCustomerBookings}</span>
                </button>

                <Link
                  href="/advisor/notifications"
                  className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-interactive bg-card/90 text-foreground shadow-2xs transition-colors hover:bg-elevated"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  <span className="sr-only">{m.advisorPortal.navNotifications}</span>
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                      <span className="sr-only">(</span>
                      {unreadCount}
                      <span className="sr-only">)</span>
                    </span>
                  )}
                </Link>

                <LocaleSwitcher />
                <ThemeToggle />
              </div>
            </div>
          </header>

          {/* Main Protected Workspace Region — Full Responsive Viewport Proportions */}
          <main
            id="advisor-main-content"
            className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 px-4 py-5 sm:px-6 lg:px-8 lg:py-6"
          >
            {lastError && (
              <div
                role="alert"
                data-testid="advisor-error-banner"
                className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-900 backdrop-blur-xs dark:text-rose-200"
              >
                <span>{lastError}</span>
                <button
                  type="button"
                  onClick={clearFeedback}
                  className="shrink-0 font-semibold underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {lastActionNotice && !lastError && (
              <div
                role="status"
                data-testid="advisor-status-banner"
                className="flex items-start justify-between gap-3 rounded-xl border border-primary/25 bg-card/90 px-4 py-2.5 text-xs text-foreground shadow-xs backdrop-blur-xs"
              >
                <span>{lastActionNotice}</span>
                <button
                  type="button"
                  onClick={clearFeedback}
                  className="shrink-0 font-semibold text-primary underline dark:text-accent"
                >
                  Dismiss
                </button>
              </div>
            )}

            {!liveSessionChecked ? (
              <div className="rounded-2xl border border-border bg-card/90 p-6 text-xs text-muted-foreground">
                Verifying advisor credentials and session…
              </div>
            ) : !access.allowed ? (
              <AdvisorAccessForbiddenState status={access.status} reason={access.reason} />
            ) : (
              <>
                {activeProfile && (
                  <VerificationStatusBanner
                    verificationStage={activeProfile.verificationStage}
                    advisorName={activeProfile.fullName}
                    credentialReference={activeProfile.credentialReference}
                  />
                )}
                <div className="[&_section]:bg-card/92 [&_section]:backdrop-blur-[2px] [&_form]:bg-card/92 [&_form]:backdrop-blur-[2px]">
                  {children}
                </div>
              </>
            )}
          </main>

          {/* Restrained Sanctuary Footer */}
          <footer className="border-t border-border/40 bg-transparent px-4 py-3 text-[11px] text-foreground/75 backdrop-blur-[2px] sm:px-6 lg:px-8">
            <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3 w-3 text-primary dark:text-accent" aria-hidden="true" />
                <span>
                  NaviSuRe Advisor Portal · Strictly Consent-Filtered Briefs · Deterministic Math
                  Protected
                </span>
              </span>
              <span className="text-muted-foreground">
                {serviceMode === "live" ? "Live Production Mode" : "Local Preview Environment"}
              </span>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
