import { apiFetchJson } from "@navisure/api-client";
import { notificationPreferencesSchema } from "@navisure/shared-schemas";
import type { NotificationPreferences } from "@navisure/shared-types";
import { resolveConfiguredLiveApiBaseUrl } from "@/services/live-adapter";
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
      const baseUrl = resolveConfiguredLiveApiBaseUrl(options.liveApiBaseUrl);
      if (!baseUrl) {
        throw new Error(
          "Live notifications API endpoint is not configured. Mock notification feed is disabled in live mode.",
        );
      }
      const raw = await apiFetchJson<{
        items?: Array<Record<string, unknown>>;
        preferences?: Record<string, unknown>;
        dataOrigin?: "live_verified" | "mock_adapter";
      }>({ baseUrl }, "/api/v1/notifications", { method: "GET" });

      const rawPrefs = raw.preferences ?? {};
      const preferences: NotificationPreferences = {
        emailEnabled: Boolean(rawPrefs.emailEnabled ?? rawPrefs.email_enabled ?? true),
        inAppEnabled: Boolean(rawPrefs.inAppEnabled ?? rawPrefs.in_app_enabled ?? true),
        smsFallbackEnabled: Boolean(
          rawPrefs.smsFallbackEnabled ?? rawPrefs.sms_fallback_enabled ?? false,
        ),
        whatsappEnabled: Boolean(rawPrefs.whatsappEnabled ?? rawPrefs.whatsapp_enabled ?? false),
        whatsappProviderSupported: Boolean(
          rawPrefs.whatsappProviderSupported ?? rawPrefs.whatsapp_provider_supported ?? false,
        ),
        quietHoursStart: String(rawPrefs.quietHoursStart ?? rawPrefs.quiet_hours_start ?? "22:00"),
        quietHoursEnd: String(rawPrefs.quietHoursEnd ?? rawPrefs.quiet_hours_end ?? "08:00"),
        maxPerWeek: Number(rawPrefs.maxPerWeek ?? rawPrefs.max_per_week ?? 7),
        optedOutAll: Boolean(rawPrefs.optedOutAll ?? rawPrefs.opted_out_all ?? false),
      };

      const items: NotificationItem[] = (raw.items ?? []).map((it) => ({
        notificationId: String(it.notificationId ?? it.id ?? ""),
        category: String(it.category ?? "platform_update") as NotificationItem["category"],
        title: String(it.title ?? "NaviSuRe Notification"),
        summary: String(it.summary ?? ""),
        createdAt: String(it.createdAt ?? it.created_at ?? new Date().toISOString()),
        read: Boolean(it.read ?? it.is_read ?? false),
        deepLinkHref: (it.deepLinkHref ?? it.deep_link_href ?? "/notifications") as string,
        deepLinkLabel: (it.deepLinkLabel ?? it.deep_link_label ?? "View details") as string,
        isCriticalSecurityOrConsent: Boolean(
          it.isCriticalSecurityOrConsent ?? it.is_critical_security_or_consent ?? false,
        ),
        dataOrigin: "live_verified",
      }));

      return {
        items,
        preferences,
        dataOrigin: "live_verified",
      };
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
      const baseUrl = resolveConfiguredLiveApiBaseUrl(options.liveApiBaseUrl);
      if (!baseUrl) {
        return {
          status: "failed",
          message:
            "Live notifications preference API is unconfigured. Your preferences were rolled back cleanly.",
        };
      }
      try {
        await apiFetchJson({ baseUrl }, "/api/v1/notifications/preferences", {
          method: "PUT",
          body: JSON.stringify(parsed.data),
        });
        return {
          status: "saved_live",
          message: "Notification preferences saved to live backend.",
          savedAt: new Date().toISOString(),
        };
      } catch (err) {
        return {
          status: "failed",
          message:
            err instanceof Error
              ? err.message
              : "Server rejected preference update; previous settings restored.",
        };
      }
    }

    return {
      status: "saved_local_preview",
      message:
        "Notification preferences updated in Local Preview (session-only; Stage 9 n8n/ARQ outbox pending).",
      savedAt: new Date().toISOString(),
    };
  },
};
