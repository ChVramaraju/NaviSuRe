"use client";

import {
  Activity,
  Lock,
  Menu,
  ScrollText,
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
import { SidebarLighthouseVisual } from "@/features/customer/components/SidebarLighthouseVisual";
import { WorkspaceAmbientParticlesCanvas } from "@/features/customer/components/WorkspaceAmbientParticlesCanvas";
import { useAppMessages, useIsHydrated } from "@/i18n/useAppMessages";
import { cn } from "@/lib/cn";
import { getNaviSureService, getServiceMode } from "@/services/service-provider";
import { ADMIN_NAV_GROUPS, ADMIN_NAV_ITEMS } from "../config/adminNavigation";
import type { AdminPersonaPreviewMode } from "../model/adminPortalTypes";
import {
  isAdminPersonaPreviewEnabled,
  resolveAdminPortalAccess,
} from "../services/adminPortalAdapter";
import { useAdminPortalStore } from "../store/useAdminPortalStore";
import { AdminAccessForbiddenState } from "./AdminAccessForbiddenState";

export function AdminWorkspaceShell({
  children,
  initialSession = null,
}: {
  children: ReactNode;
  initialSession?: AuthSession | null;
}) {
  const pathname = usePathname() ?? "/admin";
  const { m } = useAppMessages();
  const hydrated = useIsHydrated();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const serviceMode = getServiceMode();
  const previewEnabled = isAdminPersonaPreviewEnabled(serviceMode);
  const [liveSession, setLiveSessionState] = useState<AuthSession | null>(initialSession);
  const [liveSessionChecked, setLiveSessionChecked] = useState(
    serviceMode !== "live" || Boolean(initialSession),
  );

  const personaMode = useAdminPortalStore((s) => s.personaMode);
  const setPersonaMode = useAdminPortalStore((s) => s.setPersonaMode);
  const auditLogs = useAdminPortalStore((s) => s.auditLogs);
  const platformConfig = useAdminPortalStore((s) => s.platformConfig);
  const lastError = useAdminPortalStore((s) => s.lastError);
  const lastActionNotice = useAdminPortalStore((s) => s.lastActionNotice);
  const clearFeedback = useAdminPortalStore((s) => s.clearFeedback);

  useEffect(() => {
    if (serviceMode !== "live") return;
    if (initialSession) {
      useAdminPortalStore.getState().setLiveSession(initialSession);
    }
    let active = true;
    getNaviSureService()
      .getCurrentSession()
      .then((session) => {
        if (!active) return;
        const resolved = session ?? initialSession;
        setLiveSessionState(resolved);
        setLiveSessionChecked(true);
        useAdminPortalStore.getState().setLiveSession(resolved);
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

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileMenuOpen]);

  const access = resolveAdminPortalAccess({
    serviceMode,
    personaMode,
    liveSessionRole: liveSession?.role ?? null,
    liveActorId: liveSession?.userId ?? null,
    liveActorName: liveSession?.fullName ?? null,
  });

  const getMsg = (key: keyof typeof m.adminPortal): string => (m.adminPortal[key] as string) ?? "";

  const activeNavItem =
    ADMIN_NAV_ITEMS.find((item) =>
      item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href),
    ) ?? ADMIN_NAV_ITEMS[0]!;

  const renderSidebarContent = (onNavigate?: () => void) => (
    <div className="relative flex h-full flex-col overflow-hidden text-[#F7F1EB]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 left-0 h-28 opacity-85"
        style={{
          background:
            "radial-gradient(ellipse 90% 80% at 75% 12%, rgba(216, 185, 145, 0.32) 0%, rgba(158, 86, 106, 0.14) 52%, transparent 100%)",
        }}
      />

      {/* Brand Lockup */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-4 pt-3.5 pb-2.5">
        <Link
          href="/admin"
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
              {m.adminPortal.portalTitle}
            </p>
          </div>
        </Link>

        {mobileMenuOpen ? (
          <button
            type="button"
            aria-label="Close admin navigation menu"
            onClick={() => setMobileMenuOpen(false)}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D8B991]/35 text-[#F7F1EB] hover:bg-[#FFFDFB]/10 lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Scrollable Nav Groups with sleek thin scrollbar */}
      <nav
        aria-label="Admin portal navigation"
        className="nsr-scrollbar-thin relative z-10 flex-1 space-y-2 overflow-y-auto px-3 py-1"
      >
        {ADMIN_NAV_GROUPS.map((group, idx) => {
          const items = ADMIN_NAV_ITEMS.filter((i) => i.group === group.key);
          return (
            <div
              key={group.key}
              className={cn("space-y-0.5", idx > 0 && "border-t border-[#D8B991]/15 pt-2")}
            >
              <p className="px-3 pb-0.5 text-[10px] font-semibold tracking-wider text-[#E9DCD5]/75 uppercase">
                {getMsg(group.labelKey)}
              </p>
              <ul className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/admin"
                      ? pathname === "/admin"
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const label = getMsg(item.labelKey);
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
                        {item.adminOnlyMutation && (
                          <Lock
                            className="h-2.5 w-2.5 shrink-0 text-[#D8B991]/75"
                            aria-hidden="true"
                          />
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

      {/* Bottom Compact RBAC Strip + Lighthouse Path */}
      <div className="relative z-10 shrink-0 px-3 pt-1.5">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#D8B991]/25 bg-[#171213]/35 px-2.5 py-1.5 text-[10px] text-[#E9DCD5]">
          <span className="inline-flex min-w-0 items-center gap-1 font-semibold text-[#D8B991]">
            <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {access.allowed
                ? access.role === "admin"
                  ? "Admin Scope"
                  : "Ops Triage"
                : "403 Boundary"}
            </span>
          </span>
          <div className="flex shrink-0 items-center gap-2">
            {serviceMode === "live" && liveSession?.availableRoles?.includes("advisor") && (
              <Link
                href="/advisor/dashboard"
                onClick={onNavigate}
                className="font-medium text-[#E9DCD5] underline-offset-4 hover:text-[#D8B991] hover:underline"
              >
                Advisor
              </Link>
            )}
            {(serviceMode !== "live" ||
              liveSession?.availableRoles?.includes("customer") ||
              liveSession?.role === "admin") && (
              <Link
                href="/dashboard"
                onClick={onNavigate}
                className="font-medium text-[#F7F1EB] underline-offset-4 hover:text-[#D8B991] hover:underline"
              >
                Customer Portal →
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="relative z-10 shrink-0 opacity-90">
        <SidebarLighthouseVisual />
      </div>
    </div>
  );

  return (
    <div
      data-testid="admin-workspace-shell"
      className="relative flex min-h-screen w-full overflow-x-clip bg-background text-foreground"
    >
      {/* Unified Whole-Shell Seamless Atmospheric Backdrop (matching frozen Customer Sanctuary) */}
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
              "linear-gradient(104deg, #27121A 0%, #2A141D 13%, #26141C 17.5%, #20151A 22%, #1C1417 31%, #181314 48%, #171213 100%)",
            ].join(", "),
          }}
        />
        <div
          className="absolute inset-0 hidden dark:block dark:lg:hidden"
          style={{
            backgroundImage: [
              "radial-gradient(ellipse 84% 42% at 50% 18%, rgba(158, 86, 106, 0.15) 0%, transparent 72%)",
              "linear-gradient(180deg, #1E1317 0%, #191315 44%, #171213 100%)",
            ].join(", "),
          }}
        />
      </div>

      <a
        href="#admin-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground"
      >
        {m.adminPortal.skipToContent}
      </a>

      {/* Sticky Balanced Sidebar */}
      <aside
        aria-label="Admin desktop navigation"
        className="relative z-20 hidden w-[252px] shrink-0 bg-transparent lg:block"
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent()}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Admin mobile navigation"
        >
          <div
            className="fixed inset-0 bg-[#171213]/65 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-gradient-to-b from-[#652C3D] via-[#4D1E2E] to-[#4B1D2C] shadow-2xl dark:from-[#2A151C] dark:via-[#221318] dark:to-[#1E1316]">
            {renderSidebarContent(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Workspace Surface + Global Ambient Particles (Layer 1) */}
      <div className="relative flex min-w-0 flex-1 flex-col bg-transparent">
        <WorkspaceAmbientParticlesCanvas />

        <div className="relative z-10 flex min-h-full flex-1 flex-col">
          {/* Translucent Header */}
          <header className="sticky top-0 z-30 border-b border-border/50 bg-surface/65 px-4 py-2.5 backdrop-blur-md sm:px-6 lg:px-8">
            <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  aria-label="Open admin navigation menu"
                  onClick={() => setMobileMenuOpen(true)}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border-interactive bg-card/90 text-foreground hover:bg-elevated lg:hidden"
                >
                  <Menu className="h-4 w-4" aria-hidden="true" />
                </button>
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-medium text-muted-foreground">
                    {m.adminPortal.portalTitle} /{" "}
                    <span className="font-semibold text-foreground">
                      {getMsg(activeNavItem.labelKey)}
                    </span>
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-border-interactive/80 bg-card/85 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                      <Activity
                        className="h-3 w-3 text-primary dark:text-accent"
                        aria-hidden="true"
                      />
                      <span>
                        {serviceMode === "live"
                          ? "Live Mode (Server RBAC Enforced)"
                          : "Local Preview · Synthetic Governance"}
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Mock/Preview-only RBAC Role Switcher: 100% disabled in live mode */}
                {previewEnabled && (
                  <label
                    htmlFor="admin-persona-switcher"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border-interactive bg-card/90 px-2.5 py-1 text-xs shadow-2xs"
                  >
                    <span className="hidden text-[11px] font-medium text-muted-foreground sm:inline">
                      {m.adminPortal.previewSwitcherLabel}:
                    </span>
                    <select
                      id="admin-persona-switcher"
                      data-testid="admin-persona-switcher"
                      data-hydrated={hydrated ? "true" : "false"}
                      aria-label={m.adminPortal.previewSwitcherLabel}
                      value={personaMode}
                      onChange={(e) => setPersonaMode(e.target.value as AdminPersonaPreviewMode)}
                      className="bg-transparent text-xs font-medium text-foreground focus:outline-none"
                    >
                      <option value="platform_admin" className="bg-surface text-foreground">
                        Platform Admin (admin)
                      </option>
                      <option value="ops_reviewer" className="bg-surface text-foreground">
                        Operations Reviewer (ops)
                      </option>
                      <option value="unauthorized_advisor" className="bg-surface text-foreground">
                        Advisor Role (403 Test)
                      </option>
                      <option value="unauthorized_customer" className="bg-surface text-foreground">
                        Customer Role (403 Test)
                      </option>
                    </select>
                  </label>
                )}

                <Link
                  href="/admin/audit"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border-interactive bg-card/90 px-2.5 py-1 text-xs font-medium text-foreground shadow-2xs hover:bg-elevated"
                >
                  <ScrollText
                    className="h-3.5 w-3.5 text-primary dark:text-accent"
                    aria-hidden="true"
                  />
                  <span className="sr-only">{m.adminPortal.navAudit}</span>
                  <span>
                    <span aria-hidden="true">Audit ({auditLogs.length})</span>
                    <span className="sr-only"> ({auditLogs.length})</span>
                  </span>
                </Link>

                <LocaleSwitcher />
                <ThemeToggle />
              </div>
            </div>
          </header>

          {/* Main Admin Workspace Region */}
          <main
            id="admin-main-content"
            className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 px-4 py-5 sm:px-6 lg:px-8 lg:py-6"
          >
            {platformConfig.maintenanceBannerEnabled && (
              <div
                role="status"
                className="rounded-xl border border-amber-500/40 bg-amber-500/12 px-4 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-200"
              >
                Platform Notice: {platformConfig.maintenanceBannerMessage}
              </div>
            )}

            {lastError && (
              <div
                role="alert"
                data-testid="admin-error-banner"
                className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-900 dark:text-rose-200"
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
                data-testid="admin-status-banner"
                className="flex items-start justify-between gap-3 rounded-xl border border-primary/25 bg-card/90 px-4 py-2.5 text-xs text-foreground shadow-xs"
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
                Verifying administrative RBAC session…
              </div>
            ) : !access.allowed ? (
              <AdminAccessForbiddenState
                status={access.status}
                reason={access.reason}
                blockedRole={access.blockedRole}
              />
            ) : (
              <>
                {access.role === "ops" && (
                  <div
                    data-testid="ops-readonly-banner"
                    className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-foreground"
                  >
                    {m.adminPortal.opsRestrictedNote}
                  </div>
                )}
                {children}
              </>
            )}
          </main>

          <footer className="border-t border-border/40 bg-transparent px-4 py-3 text-[11px] text-foreground/75 backdrop-blur-[2px] sm:px-6 lg:px-8">
            <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2">
              <span>{m.adminPortal.syntheticBannerNotice}</span>
              <span className="text-muted-foreground">{m.adminPortal.auditScopeNotice}</span>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
