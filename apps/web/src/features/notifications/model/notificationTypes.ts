import type { DataOrigin, NotificationPreferences } from "@navisure/shared-types";

export type NotificationCategory =
  | "appointment"
  | "recommendation"
  | "financial_intelligence"
  | "policylens"
  | "consent";

export interface NotificationItem {
  notificationId: string;
  category: NotificationCategory;
  title: string;
  summary: string;
  createdAt: string;
  read: boolean;
  deepLinkHref?: string;
  deepLinkLabel?: string;
  isCriticalSecurityOrConsent?: boolean;
  dataOrigin: DataOrigin;
}

export interface NotificationFeedResult {
  items: NotificationItem[];
  preferences: NotificationPreferences;
  dataOrigin: DataOrigin;
}

export interface NotificationMutationResult {
  status: "saved_local_preview" | "saved_live" | "failed";
  message: string;
  savedAt?: string;
}
