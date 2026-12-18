"use client";

import {
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardList,
  HelpCircle,
  Info,
  KeyRound,
  ListChecks,
  LogIn,
  LogOut,
  Settings,
  ShieldCheck,
  UserCheck,
  UserCog,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { StatusBadge } from "@/components/ui/status-badge";
import type { AuthSession, NotificationPreferences, VoiceProviderStatus } from "@navisure/shared-types";
import { useNotificationStore } from "@/features/notifications/store/useNotificationStore";
import { useOnboardingStore } from "@/features/onboarding/store/useOnboardingStore";
import { useFinancialIntelligenceStore } from "@/features/financial-intelligence/store/useFinancialIntelligenceStore";
import { useCustomerWorkspaceStore } from "../store/useCustomerWorkspaceStore";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  buildLiveApiUrl,
  clearBrowserLiveSessionTokens,
  getBrowserAccessToken,
} from "@/services/live-adapter";
import { getWorkspaceLinksForRoles } from "@/services/role-routing";
import type { SyntheticCustomerActivityItem } from "@/services/mock-data";

export type OpenTopPopover = "notifications" | "help" | "preview" | "profile" | null;

export interface TopBarPopoversProps {
  serviceMode: "mock" | "live";
  session?: AuthSession | null;
  displayName: string;
  notificationPrefs: NotificationPreferences;
  voiceStatus: VoiceProviderStatus;
  syntheticActivity: SyntheticCustomerActivityItem[];
  onOpenModal?: (topic: "privacy" | "notifications" | "account" | "education") => void;
}

function getInitials(name: string): string {
  const cleaned = name.replace(/\(.*?\)/g, "").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "NS";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

export function TopBarPopovers({
  serviceMode,
  session = null,
  displayName,
  notificationPrefs,
  voiceStatus,
  syntheticActivity,
}: TopBarPopoversProps) {
  const [openMenu, setOpenMenu] = useState<OpenTopPopover>(null);
  const [signingOut, setSigningOut] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const notificationItems = useNotificationStore((s) => s.items);
  const storedPreferences = useNotificationStore((s) => s.preferences);
  const markAsRead = useNotificationStore((s) => s.markAsRead);
  const markAllAsRead = useNotificationStore((s) => s.markAllAsRead);
  const unreadCount = notificationItems.filter((item) => !item.read).length;
  const effectivePrefs = storedPreferences ?? notificationPrefs;

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  const toggle = (menu: Exclude<OpenTopPopover, null>) =>
    setOpenMenu((prev) => (prev === menu ? null : menu));

  const shortName =
    displayName.replace(/\(.*?\)/g, "").trim() ||
    (serviceMode === "live" ? "Customer" : "Aarav Sharma");
  const initials = getInitials(shortName);

  return (
    <div ref={containerRef} className="relative flex flex-wrap items-center gap-2">
      {/* Mode / Preview Info Pill */}
      <div className="relative">
        <button
          type="button"
          onClick={() => toggle("preview")}
          aria-expanded={openMenu === "preview"}
          aria-controls="topbar-preview-popover"
          data-testid="topbar-preview-trigger"
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border-interactive/80 bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-elevated"
        >
          <span>
            {serviceMode === "mock"
              ? "Local Preview (Mock Mode)"
              : session
                ? "Live Session"
                : "Live Mode"}
          </span>
          <Info className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
        </button>

        {openMenu === "preview" ? (
          <div
            id="topbar-preview-popover"
            role="dialog"
            aria-label="Synthetic environment disclosure"
            className="absolute right-0 z-50 mt-2 w-80 rounded-2xl border border-border-interactive bg-card p-4 text-xs shadow-lg"
          >
            <p className="font-semibold text-foreground">
              {serviceMode === "live"
                ? "Live Connected Environment (PostgreSQL + FastAPI)"
                : `Local Preview Environment (${serviceMode.toUpperCase()} MODE)`}
            </p>
            <p className="mt-1.5 leading-relaxed text-muted-foreground">
              {serviceMode === "live"
                ? "Connected to FastAPI deterministic financial engine, Supabase Auth/PostgreSQL RLS, PolicyLens OCR, and LangGraph AI. Synthetic fixtures remain labelled when displayed alongside verified data."
                : "Displays clearly labelled synthetic hackathon fixtures (14 fictional products, 200 synthetic profiles, 15 synthetic advisors) and in-session onboarding state. Not live insurer data, verified financial advice, or PostgreSQL persistence."}
            </p>
          </div>
        ) : null}
      </div>

      {/* Notification Bell Button */}
      <div className="relative">
        <button
          type="button"
          onClick={() => toggle("notifications")}
          aria-label={
            unreadCount > 0
              ? `Notifications and alerts (${unreadCount} unread)`
              : "Notifications and alerts (all read)"
          }
          aria-expanded={openMenu === "notifications"}
          aria-controls="topbar-notifications-popover"
          data-testid="topbar-notifications-trigger"
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-border-interactive/80 bg-surface text-foreground transition-colors hover:bg-elevated"
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
        </button>
        {unreadCount > 0 ? (
          <span
            aria-hidden="true"
            data-testid="topbar-unread-count-badge"
            className="pointer-events-none absolute -top-1 -right-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}

        {openMenu === "notifications" ? (
          <div
            id="topbar-notifications-popover"
            role="dialog"
            aria-label="Workspace notifications preview"
            className="absolute right-0 z-50 mt-2 w-80 rounded-2xl border border-border-interactive bg-card p-4 text-xs shadow-lg"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-foreground">Notifications &amp; Activity</p>
              <div className="flex items-center gap-1.5">
                <StatusBadge tone={unreadCount > 0 ? "accent" : "success"}>
                  {unreadCount} Unread
                </StatusBadge>
                {unreadCount > 0 ? (
                  <button
                    type="button"
                    data-testid="topbar-mark-all-read"
                    onClick={markAllAsRead}
                    className="text-[11px] font-semibold text-primary hover:underline dark:text-accent"
                  >
                    Mark read
                  </button>
                ) : null}
              </div>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Email: {effectivePrefs.emailEnabled ? (serviceMode === "live" ? "On" : "On (Mock)") : "Off"} · WhatsApp:{" "}
              {effectivePrefs.whatsappProviderSupported ? "On" : "Off (Compliance Locked)"} · Browser Voice:{" "}
              {voiceStatus.providerConfigured ? "Configured" : serviceMode === "live" ? "Unavailable" : "Preview"}
            </p>
            <ul className="mt-3 space-y-2">
              {(notificationItems.length > 0
                ? notificationItems.slice(0, 3)
                : serviceMode === "live"
                  ? []
                  : syntheticActivity.slice(0, 2).map((act) => ({
                      notificationId: act.id,
                      title: act.title,
                      summary: act.summary,
                      read: true,
                      deepLinkHref: "/notifications",
                    }))
              ).map((item) => (
                <li
                  key={item.notificationId}
                  className="rounded-xl border border-border bg-surface/90 p-2.5 text-[11px]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={item.deepLinkHref ?? "/notifications"}
                      onClick={() => {
                        markAsRead(item.notificationId);
                        setOpenMenu(null);
                      }}
                      className="font-medium text-foreground hover:underline"
                    >
                      {item.title}
                    </Link>
                    {!item.read ? (
                      <button
                        type="button"
                        aria-label={`Mark ${item.title} read`}
                        onClick={() => markAsRead(item.notificationId)}
                        className="shrink-0 rounded p-0.5 text-primary hover:bg-elevated dark:text-accent"
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-muted-foreground">{item.summary}</p>
                </li>
              ))}
            </ul>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link
                href="/notifications"
                onClick={() => setOpenMenu(null)}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-primary py-1.5 font-medium text-primary-foreground hover:opacity-95"
              >
                <span>View Inbox</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
              <Link
                href="/settings/notifications"
                onClick={() => setOpenMenu(null)}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-border-interactive bg-surface py-1.5 font-medium text-foreground hover:bg-elevated"
              >
                <Settings className="h-3 w-3" aria-hidden="true" />
                <span>Preferences</span>
              </Link>
            </div>
          </div>
        ) : null}
      </div>

      {/* Help / Support / Education Button */}
      <div className="relative">
        <button
          type="button"
          onClick={() => toggle("help")}
          aria-label="Help and insurance guidance"
          aria-expanded={openMenu === "help"}
          aria-controls="topbar-help-popover"
          data-testid="topbar-help-trigger"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border-interactive/80 bg-surface text-foreground transition-colors hover:bg-elevated"
        >
          <HelpCircle className="h-4 w-4" aria-hidden="true" />
        </button>

        {openMenu === "help" ? (
          <div
            id="topbar-help-popover"
            role="dialog"
            aria-label="NaviSuRe guidance and FAQ"
            className="absolute right-0 z-50 mt-2 w-80 rounded-2xl border border-border-interactive bg-card p-4 text-xs shadow-lg"
          >
            <p className="font-semibold text-foreground">Life Insurance Concepts &amp; Support</p>
            <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-muted-foreground">
              <li>
                <strong className="text-foreground">HLV vs. Needs Approach:</strong> Income
                replacement vs. itemized family obligations, goals, and eligible liquid assets.
              </li>
              <li>
                <strong className="text-foreground">Scope Distinction:</strong> Pure life protection
                does not replace health hospitalization or involuntary job-loss insurance.
              </li>
              <li>
                <strong className="text-foreground">Need Updates?</strong>{" "}
                <Link href="/onboarding" className="font-medium text-primary underline dark:text-accent">
                  Continue Guided Onboarding
                </Link>{" "}
                at any time.
              </li>
            </ul>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link
                href="/education"
                onClick={() => setOpenMenu(null)}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-primary py-1.5 font-medium text-primary-foreground hover:opacity-95"
              >
                <BookOpen className="h-3 w-3" aria-hidden="true" />
                <span>Education</span>
              </Link>
              <Link
                href="/faq"
                onClick={() => setOpenMenu(null)}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-border-interactive bg-surface py-1.5 font-medium text-foreground hover:bg-elevated"
              >
                <span>Open FAQ</span>
              </Link>
            </div>
          </div>
        ) : null}
      </div>

      {/* Customer Profile & Account Menu */}
      <div className="relative">
        <button
          type="button"
          onClick={() => toggle("profile")}
          aria-expanded={openMenu === "profile"}
          aria-controls="topbar-profile-menu"
          data-testid="topbar-profile-trigger"
          className="inline-flex h-9 items-center gap-2 rounded-full border border-border-interactive/80 bg-surface py-1 pr-3 pl-1.5 text-xs font-medium text-foreground transition-colors hover:bg-elevated"
        >
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
            {initials}
          </span>
          <span className="hidden max-w-[120px] truncate sm:inline">{shortName}</span>
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
        </button>

        {openMenu === "profile" ? (
          <div
            id="topbar-profile-menu"
            role="dialog"
            aria-label="Account and session menu"
            className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-border-interactive bg-card p-3.5 text-xs shadow-lg"
          >
            <div className="border-b border-border pb-2.5">
              <p className="font-semibold text-foreground">{shortName}</p>
              <p className="text-[11px] text-muted-foreground">
                {serviceMode === "live" && session
                  ? `Live Session · ${session.email}`
                  : serviceMode === "live"
                    ? "Live Mode · No Authenticated Session"
                    : "Local Preview Session · No Live Auth Cookie"}
              </p>
              {serviceMode === "live" && session ? (
                <p className="mt-1 text-[10px] font-medium uppercase tracking-wider text-primary dark:text-accent">
                  Role: {(session.availableRoles ?? [session.role]).join(" · ")}
                </p>
              ) : null}
            </div>

            {serviceMode === "live" &&
            session &&
            ((session.availableRoles?.length ?? 0) > 1 ||
              session.role === "admin" ||
              session.role === "ops" ||
              session.role === "advisor") ? (
              <div
                data-testid="authorized-workspaces-switcher"
                className="mt-2.5 rounded-xl border border-primary/25 bg-primary/8 p-2"
              >
                <p className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-primary dark:text-accent">
                  Authorized Workspaces
                </p>
                <div className="space-y-1">
                  {getWorkspaceLinksForRoles(session.availableRoles ?? [session.role]).map((ws) => (
                    <Link
                      key={ws.href}
                      href={ws.href}
                      onClick={() => setOpenMenu(null)}
                      data-testid={`switch-workspace-${ws.role}`}
                      className="flex items-center justify-between gap-2 rounded-lg bg-surface/90 px-2 py-1.5 text-[11px] font-semibold text-foreground transition-colors hover:bg-elevated"
                    >
                      <span>{ws.label}</span>
                      <ArrowRight className="h-3 w-3 text-primary dark:text-accent" aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="mt-2.5 space-y-1">
              <Link
                href="/onboarding"
                onClick={() => setOpenMenu(null)}
                className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-foreground hover:bg-elevated"
              >
                <ClipboardList className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span>Guided Onboarding (/onboarding)</span>
              </Link>
              <Link
                href="/onboarding/consent"
                onClick={() => setOpenMenu(null)}
                className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-foreground hover:bg-elevated"
              >
                <ListChecks className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span>Post-Auth Consent (/onboarding/consent)</span>
              </Link>
              <Link
                href="/settings/privacy"
                onClick={() => setOpenMenu(null)}
                className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-foreground hover:bg-elevated"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span>Consent &amp; Privacy (/settings/privacy)</span>
              </Link>
              <Link
                href="/settings/account"
                onClick={() => setOpenMenu(null)}
                className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-foreground hover:bg-elevated"
              >
                <UserCog className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span>Account Settings (/settings/account)</span>
              </Link>
              <Link
                href="/settings/security"
                onClick={() => setOpenMenu(null)}
                className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-foreground hover:bg-elevated"
              >
                <KeyRound className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span>Security Settings (/settings/security)</span>
              </Link>
              <Link
                href="/settings/notifications"
                onClick={() => setOpenMenu(null)}
                className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-foreground hover:bg-elevated"
              >
                <Bell className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span>Notification Settings</span>
              </Link>
              <Link
                href="/login"
                onClick={() => setOpenMenu(null)}
                className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-foreground hover:bg-elevated"
              >
                <LogIn className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span>Sign In Page (/login)</span>
              </Link>
              <Link
                href="/register"
                onClick={() => setOpenMenu(null)}
                className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-foreground hover:bg-elevated"
              >
                <UserPlus className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span>Create Account (/register)</span>
              </Link>
              {serviceMode === "live" && session ? (
                <button
                  type="button"
                  disabled={signingOut}
                  data-testid="topbar-signout-button"
                  onClick={async () => {
                    setSigningOut(true);
                    try {
                      const token = await getBrowserAccessToken();
                      if (token) {
                        await fetch(
                          buildLiveApiUrl("/api/v1/auth/logout"),
                          {
                            method: "POST",
                            headers: {
                              Authorization: `Bearer ${token}`,
                              Accept: "application/json",
                            },
                          },
                        ).catch(() => undefined);
                      }
                      await clearBrowserLiveSessionTokens();
                      const sb = createSupabaseBrowserClient();
                      if (sb) {
                        await sb.auth.signOut().catch(() => undefined);
                      }
                      useCustomerWorkspaceStore.getState().clearLiveSession();
                      useOnboardingStore.getState().resetOnboardingSession();
                      useFinancialIntelligenceStore.getState().resetFinancialIntelligence();
                    } finally {
                      setOpenMenu(null);
                      if (typeof window !== "undefined") {
                        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                        window.location.assign("/login");
                      }
                    }
                  }}
                  className="mt-1 flex w-full items-center gap-2 rounded-lg border border-border-interactive bg-surface px-2.5 py-2 text-left font-medium text-foreground hover:bg-elevated disabled:opacity-60"
                >
                  <LogOut className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                  <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
                </button>
              ) : (
                <div className="mt-1 flex items-center gap-2 rounded-lg bg-surface px-2.5 py-2 text-[11px] text-muted-foreground">
                  <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {serviceMode === "live"
                      ? "Sign in to link a live verified session"
                      : "Live password & RBAC connect in Stage 2"}
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
