import { notificationPreferencesSchema } from "@navisure/shared-schemas";
import type { NotificationPreferences } from "@navisure/shared-types";
import { MOCK_NOTIFICATION_PREFERENCES } from "@/services/mock-data";
import type {
  NotificationFeedResult,
  NotificationItem,
  NotificationMutationResult,
} from "../model/notificationTypes";

export interface NotificationAdapterOptions {
  serviceMode: "mock" | "live";
  liveApiBaseUrl?: string;
}

export const SYNTHETIC_NOTIFICATION_FEED: NotificationItem[] = [
  {
    notificationId: "syn-notif-001",
    category: "financial_intelligence",
    title: "Needs Approach Gap Snapshot Ready",
    summary:
      "Synthetic fixture run syn-calc-001 highlights an estimated ₹1.83 Cr protection gap (ex-real-estate).",
    createdAt: "2026-12-13T09:15:00+05:30",
    read: false,
    deepLinkHref: "/needs-analysis",
    deepLinkLabel: "Review Needs Analysis",
    dataOrigin: "synthetic_demo",
  },
  {
    notificationId: "syn-notif-002",
    category: "policylens",
    title: "PolicyLens Excerpt Flagged Unknown / Review Required",
    summary:
      "synthetic-sample-term-policy.pdf has missing claim-settlement SLA wording and requires manual schedule check.",
    createdAt: "2026-12-13T08:40:00+05:30",
    read: false,
    deepLinkHref: "/policy-lens/syn-policylens-001",
    deepLinkLabel: "Open Workbench",
    dataOrigin: "synthetic_demo",
  },
  {
    notificationId: "syn-notif-003",
    category: "recommendation",
    title: "Suitability Filter Gate Requires Opt-In Consent",
    summary:
      "Grant insurance_suitability_matching in Consent & Privacy to run deterministic eligibility filtering on your profile.",
    createdAt: "2026-12-12T19:05:00+05:30",
    read: false,
    deepLinkHref: "/recommendations",
    deepLinkLabel: "Open Find My Insurance",
    dataOrigin: "synthetic_demo",
  },
  {
    notificationId: "syn-notif-004",
    category: "consent",
    title: "Granular D2 Option A Consents Available",
    summary:
      "You can independently toggle suitability matching, PolicyLens document analysis, AI explanations, and channel alerts anytime.",
    createdAt: "2026-12-12T16:30:00+05:30",
    read: true,
    deepLinkHref: "/settings/privacy",
    deepLinkLabel: "Manage Consents",
    isCriticalSecurityOrConsent: true,
    dataOrigin: "synthetic_demo",
  },
  {
    notificationId: "syn-notif-005",
    category: "appointment",
    title: "15 Synthetic Advisors Ready for Slot Preview",
    summary:
      "Explore verified demo advisors filtered by specialization and language, then pick an IST slot cleanly.",
    createdAt: "2026-12-11T14:20:00+05:30",
    read: true,
    deepLinkHref: "/advisors",
    deepLinkLabel: "Browse Advisors",
    dataOrigin: "synthetic_demo",
  },
];

export const notificationService = {
  async loadFeed(options: NotificationAdapterOptions): Promise<NotificationFeedResult> {
    if (options.serviceMode === "live") {
      const baseUrl = (options.liveApiBaseUrl ?? "").trim();
      if (!baseUrl) {
        throw new Error(
          "Live notifications API endpoint is not configured. Mock notification feed is disabled in live mode.",
        );
      }
      const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/notifications`, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        throw new Error(`Notifications API responded with HTTP ${res.status}`);
      }
      return (await res.json()) as NotificationFeedResult;
    }

    return {
      items: SYNTHETIC_NOTIFICATION_FEED.map((item) => ({ ...item })),
      preferences: { ...MOCK_NOTIFICATION_PREFERENCES },
      dataOrigin: "mock_adapter",
    };
  },

  async savePreferences(
    nextPrefs: NotificationPreferences,
    options: NotificationAdapterOptions,
  ): Promise<NotificationMutationResult> {
    const parsed = notificationPreferencesSchema.safeParse({
      emailEnabled: nextPrefs.emailEnabled,
      inAppEnabled: nextPrefs.inAppEnabled,
      smsFallbackEnabled: nextPrefs.smsFallbackEnabled,
      whatsappEnabled: nextPrefs.whatsappProviderSupported ? nextPrefs.whatsappEnabled : false,
      quietHoursStart: nextPrefs.quietHoursStart,
      quietHoursEnd: nextPrefs.quietHoursEnd,
      maxPerWeek: nextPrefs.maxPerWeek,
      optedOutAll: nextPrefs.optedOutAll,
    });

    if (!parsed.success) {
      return {
        status: "failed",
        message: parsed.error.issues[0]?.message ?? "Invalid notification preference bounds.",
      };
    }

    if (options.serviceMode === "live") {
      const baseUrl = (options.liveApiBaseUrl ?? "").trim();
      if (!baseUrl) {
        return {
          status: "failed",
          message:
            "Live notifications preference API is unconfigured. Your preferences were rolled back cleanly.",
        };
      }
      const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/notifications/preferences`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) {
        return {
          status: "failed",
          message: `Server rejected preference update (HTTP ${res.status}); previous settings restored.`,
        };
      }
      return {
        status: "saved_live",
        message: "Notification preferences saved to live backend.",
        savedAt: new Date().toISOString(),
      };
    }

    return {
      status: "saved_local_preview",
      message:
        "Notification preferences updated in Local Preview (session-only; Stage 9 n8n/ARQ outbox pending).",
      savedAt: new Date().toISOString(),
    };
  },
};
