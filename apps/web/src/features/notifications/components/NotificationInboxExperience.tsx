"use client";

import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  CheckCheck,
  RefreshCw,
  Settings,
  Trash2,
} from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { DiscoveryHeroBanner } from "@/features/insurance-discovery/components/DiscoveryHeroBanner";
import { getLiveApiBaseUrl } from "@/services/live-adapter";
import type { NotificationCategory } from "../model/notificationTypes";
import { useNotificationStore } from "../store/useNotificationStore";

const CATEGORY_LABELS: Record<"all" | NotificationCategory, string> = {
  all: "All Alerts",
  appointment: "Appointments",
  recommendation: "Recommendations",
  financial_intelligence: "Financial Intelligence",
  policylens: "PolicyLens",
  consent: "Consent & Privacy",
};

export interface NotificationInboxExperienceProps {
  serviceMode: "mock" | "live";
}

export function NotificationInboxExperience({
  serviceMode,
}: NotificationInboxExperienceProps) {
  const { m } = useAppMessages();
  const {
    items,
    loading,
    feedError,
    preferences,
    loadNotifications,
    markAsRead,
    markAllAsRead,
    clearRead,
  } = useNotificationStore();

  const [categoryFilter, setCategoryFilter] = useState<"all" | NotificationCategory>("all");

  useEffect(() => {
    void loadNotifications({
      serviceMode,
      liveApiBaseUrl: getLiveApiBaseUrl(),
    });
  }, [loadNotifications, serviceMode]);

  const unreadCount = useMemo(() => items.filter((i) => !i.read).length, [items]);
  const readCount = items.length - unreadCount;

  const visibleItems = useMemo(() => {
    if (categoryFilter === "all") return items;
    return items.filter((item) => item.category === categoryFilter);
  }, [items, categoryFilter]);

  return (
    <div className="space-y-6 pb-12" data-testid="notification-inbox-experience">
      <DiscoveryHeroBanner
        badgeLabel={m.notifications.badge}
        title={m.notifications.title}
        description={m.notifications.subtitle}
        imageSrc="/branding/customer-workspace/hero-notifications-education.jpg"
        imageAlt="Linen family protection guidebook, brass fountain pen, and advisory correspondence envelopes on warm parchment"
        asideBadge={
          <StatusBadge tone={unreadCount > 0 ? "accent" : "success"} data-testid="inbox-unread-badge">
            {unreadCount} Unread
          </StatusBadge>
        }
        actions={
          <>
            <Link
              href="/settings/notifications"
              data-testid="inbox-to-notif-settings"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground shadow-xs hover:opacity-95"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{m.notifications.channelPreferences}</span>
            </Link>
            <Link
              href="/appointments"
              className="inline-flex items-center gap-2 rounded-xl border border-border-interactive bg-card/90 px-4 py-2.5 text-xs font-semibold text-foreground hover:bg-card"
            >
              <span>{m.notifications.manageAppointments}</span>
            </Link>
          </>
        }
      />

      {preferences.optedOutAll ? (
        <div
          role="status"
          data-testid="inbox-global-optout-banner"
          className="rounded-2xl border border-[var(--nsr-warning-border)]/45 bg-[var(--nsr-warning-bg)]/45 p-4 text-xs text-[var(--nsr-warning-text)]"
        >
          Global non-critical notifications are currently paused in{" "}
          <Link href="/settings/notifications" className="font-semibold underline">
            Notification Settings
          </Link>
          . Critical security, privacy, and statutory consent disclosures remain visible here.
        </div>
      ) : null}

      {/* Controls & Category Tabs */}
      <section
        aria-label="Notification category filters and bulk controls"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card/95 p-4 shadow-xs"
      >
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Notification categories">
          {(Object.keys(CATEGORY_LABELS) as Array<"all" | NotificationCategory>).map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                data-testid={`notif-filter-${cat}`}
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border-interactive bg-surface text-foreground hover:bg-elevated"
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={unreadCount === 0}
            data-testid="notif-mark-all-read"
            onClick={markAllAsRead}
          >
            <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mark All Read</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={readCount === 0}
            data-testid="notif-clear-read"
            onClick={clearRead}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear Read</span>
          </Button>
        </div>
      </section>

      {feedError ? (
        <div
          role="alert"
          data-testid="notif-live-error"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-interactive bg-[var(--nsr-error-bg)] p-4 text-xs text-[var(--nsr-error-text)]"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{feedError}</span>
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              void loadNotifications({
                serviceMode,
                liveApiBaseUrl: getLiveApiBaseUrl(),
              })
            }
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      ) : null}

      {loading ? (
        <div
          role="status"
          data-testid="notif-loading-skeleton"
          className="space-y-3"
        >
          {[1, 2, 3].map((k) => (
            <div
              key={k}
              className="h-24 animate-pulse rounded-2xl border border-border bg-card/75 motion-reduce:animate-none"
            />
          ))}
        </div>
      ) : visibleItems.length === 0 ? (
        <div
          data-testid="notif-empty-state"
          className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border-interactive bg-card/85 px-6 py-12 text-center"
        >
          <Bell className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
          <p className="font-display text-xl font-medium text-foreground">No notifications yet</p>
          <p className="max-w-md text-xs text-muted-foreground">
            There are no items under {CATEGORY_LABELS[categoryFilter]}. Explore calculations,
            PolicyLens, or Advisor bookings to generate session activity.
          </p>
        </div>
      ) : (
        <ul className="space-y-3" data-testid="notification-items-list">
          {visibleItems.map((item) => (
            <li
              key={item.notificationId}
              data-testid={`notif-item-${item.notificationId}`}
              className={`flex flex-wrap items-start justify-between gap-4 rounded-2xl border p-4 text-xs shadow-xs transition-colors ${
                item.read
                  ? "border-border bg-card/80"
                  : "border-[#713B4A]/45 bg-card dark:border-[#D8B991]/45"
              }`}
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  {!item.read ? (
                    <span
                      className="inline-block h-2 w-2 rounded-full bg-primary dark:bg-accent"
                      aria-label="Unread notification"
                    />
                  ) : null}
                  <StatusBadge tone={item.read ? "neutral" : "accent"}>
                    {CATEGORY_LABELS[item.category]}
                  </StatusBadge>
                  <StatusBadge tone="neutral">
                    {item.dataOrigin === "live_verified" ? "Live Event" : "Local Preview"}
                  </StatusBadge>
                  <span className="text-[11px] text-muted-foreground">
                    {new Date(item.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                  </span>
                </div>
                <h2 className="font-display text-lg font-medium text-foreground">{item.title}</h2>
                <p className="leading-relaxed text-muted-foreground">{item.summary}</p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {!item.read ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    data-testid={`mark-read-${item.notificationId}`}
                    onClick={() => markAsRead(item.notificationId)}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mark Read</span>
                  </Button>
                ) : null}
                {item.deepLinkHref ? (
                  <Link
                    href={item.deepLinkHref}
                    onClick={() => markAsRead(item.notificationId)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-surface px-3 py-1.5 text-xs font-semibold text-primary hover:bg-elevated dark:text-accent"
                  >
                    <span>{item.deepLinkLabel ?? "Open"}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
