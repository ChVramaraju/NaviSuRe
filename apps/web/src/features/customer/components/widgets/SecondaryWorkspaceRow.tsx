"use client";

import { ArrowRight, Bell, Calendar, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/ui/status-badge";
import type {
  AdvisorDirectoryEntry,
  NotificationPreferences,
  VoiceProviderStatus,
} from "@navisure/shared-types";
import { useAppMessages } from "@/i18n/useAppMessages";
import { useNotificationStore } from "@/features/notifications/store/useNotificationStore";
import { useCustomerWorkspaceStore } from "../../store/useCustomerWorkspaceStore";
import type { FeaturePreviewTopic } from "../FeaturePreviewModal";

export interface SecondaryWorkspaceRowProps {
  advisors: AdvisorDirectoryEntry[];
  notificationPrefs: NotificationPreferences;
  voiceStatus: VoiceProviderStatus;
  serviceMode?: "mock" | "live";
  onSelectFeature: (topic: Exclude<FeaturePreviewTopic, null>) => void;
}

export function SecondaryWorkspaceRow({
  advisors,
  notificationPrefs,
  voiceStatus,
  serviceMode = "mock",
}: SecondaryWorkspaceRowProps) {
  const { m } = useAppMessages();
  const consents = useCustomerWorkspaceStore((s) => s.consents);
  const platformAcknowledged = useCustomerWorkspaceStore((s) => s.platformAcknowledged);
  const grantedCount = consents.filter((c) => c.granted).length;

  const liveNotificationItems = useNotificationStore((s) => s.items);
  const livePrefs = useNotificationStore((s) => s.preferences);
  const unreadCount = liveNotificationItems.filter((n) => !n.read).length;
  const effectivePrefs = livePrefs ?? notificationPrefs;

  return (
    <section
      aria-label="Advisors, notifications, and privacy summary"
      className="grid grid-cols-1 gap-4 md:grid-cols-3"
    >
      {/* Card 1: Advisors & Appointments */}
      <Link
        href="/advisors"
        data-testid="widget-advisors-appointments"
        className="group flex items-center justify-between gap-3 rounded-2xl border border-border-interactive/55 bg-card/95 p-4 text-left shadow-xs transition-all hover:border-primary/45 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nsr-focus-ring)]"
      >
        <div className="flex min-w-0 items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-elevated text-primary dark:text-accent">
            <Calendar className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-sm font-semibold text-foreground">
                {m.dashboard.secondary.advisorsTitle}
              </h3>
            </div>
            <p className="text-xs font-semibold text-foreground/90">
              {advisors.length} {serviceMode === "live" ? "Catalog Advisors" : "Synthetic Advisors"}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Filter specialists, review shared scope &amp; book IST slots.
            </p>
          </div>
        </div>
        <span
          aria-hidden="true"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border-interactive/80 bg-surface text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground dark:text-accent"
        >
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </Link>

      {/* Card 2: Notifications & Voice Readiness */}
      <Link
        href="/notifications"
        data-testid="widget-notifications-channels"
        className="group flex items-center justify-between gap-3 rounded-2xl border border-border-interactive/55 bg-card/95 p-4 text-left shadow-xs transition-all hover:border-primary/45 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nsr-focus-ring)]"
      >
        <div className="flex min-w-0 items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-elevated text-primary dark:text-accent">
            <Bell className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-sm font-semibold text-foreground">
                {m.dashboard.secondary.notificationsTitle}
              </h3>
              <StatusBadge tone="neutral">
                {unreadCount > 0
                  ? `${unreadCount} Unread`
                  : serviceMode === "live"
                    ? "Live Preferences"
                    : "Mock Preferences"}
              </StatusBadge>
            </div>
            <p className="text-xs font-medium text-foreground/90">
              Email: {effectivePrefs.emailEnabled ? "On" : "Off"} | WhatsApp:{" "}
              {effectivePrefs.whatsappProviderSupported ? "On" : "Off"}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {voiceStatus.providerConfigured
                ? "Voice AI ready"
                : "Voice AI provider is not connected yet · In-app inbox ready."}
            </p>
          </div>
        </div>
        <span
          aria-hidden="true"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border-interactive/80 bg-surface text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground dark:text-accent"
        >
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </Link>

      {/* Card 3: Privacy & Consent */}
      <Link
        href="/settings/privacy"
        data-testid="widget-quick-privacy"
        className="group flex items-center justify-between gap-3 rounded-2xl border border-border-interactive/55 bg-card/95 p-4 text-left shadow-xs transition-all hover:border-primary/45 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nsr-focus-ring)]"
      >
        <div className="flex min-w-0 items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-elevated text-primary dark:text-accent">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-sm font-semibold text-foreground">
                {m.dashboard.secondary.privacyTitle}
              </h3>
              <StatusBadge tone={platformAcknowledged ? "success" : "warning"}>
                {platformAcknowledged ? "Verified" : "Review Pending"}
              </StatusBadge>
            </div>
            <p className="text-xs font-medium text-foreground/90">
              {grantedCount} of {consents.length} Consents Granted
            </p>
            <p className="text-[11px] text-muted-foreground">
              Manage how your data is used in NaviSuRe.
            </p>
          </div>
        </div>
        <span
          aria-hidden="true"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border-interactive/80 bg-surface text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground dark:text-accent"
        >
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </Link>
    </section>
  );
}
