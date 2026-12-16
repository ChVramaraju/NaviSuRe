"use client";

import { create } from "zustand";
import type { NotificationPreferences } from "@navisure/shared-types";
import { MOCK_NOTIFICATION_PREFERENCES } from "@/services/mock-data";
import { getServiceMode } from "@/services/service-provider";
import type { NotificationCategory, NotificationItem } from "../model/notificationTypes";
import {
  notificationService,
  SYNTHETIC_NOTIFICATION_FEED,
  type NotificationAdapterOptions,
} from "../services/notificationAdapter";

interface NotificationState {
  items: NotificationItem[];
  preferences: NotificationPreferences;
  loading: boolean;
  feedError: string | null;
  saveStatus: "idle" | "saving" | "saved" | "error";
  saveMessage: string | null;

  loadNotifications: (options: NotificationAdapterOptions) => Promise<void>;
  markAsRead: (notificationId: string) => void;
  markAllAsRead: () => void;
  clearRead: () => void;
  pushNotification: (input: {
    category: NotificationCategory;
    title: string;
    summary: string;
    deepLinkHref?: string;
    deepLinkLabel?: string;
    isCriticalSecurityOrConsent?: boolean;
  }) => void;
  updatePreferencesWithRollback: (
    next: NotificationPreferences,
    options: NotificationAdapterOptions,
  ) => Promise<boolean>;
  resetNotifications: () => void;
}

function cloneInitialItems(): NotificationItem[] {
  return SYNTHETIC_NOTIFICATION_FEED.map((item) => ({ ...item }));
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  items: getServiceMode() === "live" ? [] : cloneInitialItems(),
  preferences: { ...MOCK_NOTIFICATION_PREFERENCES },
  loading: false,
  feedError: null,
  saveStatus: "idle",
  saveMessage: null,

  loadNotifications: async (options) => {
    set({ loading: true, feedError: null });
    try {
      const result = await notificationService.loadFeed(options);
      set((state) => ({
        items: options.serviceMode === "mock" && state.items.length > 0 ? state.items : result.items,
        preferences:
          options.serviceMode === "mock" ? state.preferences : result.preferences,
        loading: false,
        feedError: null,
      }));
    } catch (err) {
      set({
        loading: false,
        feedError: err instanceof Error ? err.message : "Failed to load notifications.",
      });
    }
  },

  markAsRead: (notificationId) =>
    set((state) => ({
      items: state.items.map((item) =>
        item.notificationId === notificationId ? { ...item, read: true } : item,
      ),
    })),

  markAllAsRead: () =>
    set((state) => ({
      items: state.items.map((item) => ({ ...item, read: true })),
    })),

  clearRead: () =>
    set((state) => ({
      items: state.items.filter((item) => !item.read),
    })),

  pushNotification: (input) => {
    const { preferences } = get();
    // Respect global opt-out for non-critical items while honoring explicit critical consent/security alerts
    if (preferences.optedOutAll && !input.isCriticalSecurityOrConsent) {
      return;
    }
    const created: NotificationItem = {
      notificationId: `loc-notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: input.category,
      title: input.title,
      summary: input.summary,
      createdAt: new Date().toISOString(),
      read: false,
      deepLinkHref: input.deepLinkHref,
      deepLinkLabel: input.deepLinkLabel,
      isCriticalSecurityOrConsent: input.isCriticalSecurityOrConsent,
      dataOrigin: "mock_adapter",
    };
    set((state) => ({
      items: [created, ...state.items],
    }));
  },

  updatePreferencesWithRollback: async (next, options) => {
    const previous = { ...get().preferences };
    // Never allow WhatsApp activation when provider/template support is false
    const sanitizedNext: NotificationPreferences = {
      ...next,
      whatsappProviderSupported: previous.whatsappProviderSupported,
      whatsappEnabled: previous.whatsappProviderSupported ? next.whatsappEnabled : false,
    };

    set({ preferences: sanitizedNext, saveStatus: "saving", saveMessage: null });

    const outcome = await notificationService.savePreferences(sanitizedNext, options);
    if (outcome.status === "failed") {
      set({
        preferences: previous,
        saveStatus: "error",
        saveMessage: outcome.message,
      });
      return false;
    }

    set({
      preferences: sanitizedNext,
      saveStatus: "saved",
      saveMessage: outcome.message,
    });
    return true;
  },

  resetNotifications: () =>
    set({
      items: cloneInitialItems(),
      preferences: { ...MOCK_NOTIFICATION_PREFERENCES },
      loading: false,
      feedError: null,
      saveStatus: "idle",
      saveMessage: null,
    }),
}));
