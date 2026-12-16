"use client";

import {
  AlertCircle,
  ArrowLeft,
  Bell,
  CheckCircle2,
  Clock,
  Lock,
  Mail,
  MessageSquareOff,
  ShieldAlert,
  Smartphone,
} from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { getLiveApiBaseUrl } from "@/services/live-adapter";
import { useNotificationStore } from "../store/useNotificationStore";

export interface NotificationSettingsPanelProps {
  serviceMode: "mock" | "live";
}

export function NotificationSettingsPanel({
  serviceMode,
}: NotificationSettingsPanelProps) {
  const { m } = useAppMessages();
  const {
    preferences,
    saveStatus,
    saveMessage,
    updatePreferencesWithRollback,
  } = useNotificationStore();

  const [draft, setDraft] = useState(preferences);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await updatePreferencesWithRollback(draft, {
      serviceMode,
      liveApiBaseUrl: getLiveApiBaseUrl(),
    });
    if (!ok) {
      setDraft(useNotificationStore.getState().preferences);
    }
  };

  return (
    <div data-testid="notification-settings-panel" className="space-y-6">
      <section className="rounded-3xl border border-border-interactive/65 bg-card/95 p-6 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="accent">OPS-001 · Notification Channels</StatusBadge>
            <StatusBadge tone="neutral">
              {serviceMode === "mock" ? "Local Preview (Session Only)" : "Live Mode"}
            </StatusBadge>
          </div>
          <Link
            href="/notifications"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline dark:text-accent"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Notification Inbox</span>
          </Link>
        </div>

        <h1 className="font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
          {m.settings.notifSettingsTitle}
        </h1>
        <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
          Choose how NaviSuRe updates you on calculation snapshots, PolicyLens human-review checks,
          and advisor appointments. WhatsApp stays locked until official provider templates and
          compliance checks are verified.
        </p>
      </section>

      <form
        onSubmit={handleSave}
        className="grid gap-5 lg:grid-cols-12"
        data-testid="notification-preferences-form"
      >
        {/* Left: Channels & Global Opt-Out */}
        <section className="space-y-4 rounded-3xl border border-border bg-card/95 p-5 shadow-xs lg:col-span-7 text-xs">
          <h2 className="font-display text-xl font-medium text-foreground">Delivery Channels</h2>

          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl border border-border bg-surface/85 p-4">
            <span className="flex items-start gap-3">
              <Bell className="mt-0.5 h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
              <span>
                <strong className="block text-foreground">In-App Workspace Alerts</strong>
                <span className="text-muted-foreground">
                  Displays real-time activity alerts inside the top-bar Bell and /notifications inbox.
                </span>
              </span>
            </span>
            <input
              type="checkbox"
              data-testid="pref-inapp-toggle"
              checked={draft.inAppEnabled}
              disabled={draft.optedOutAll}
              onChange={(e) => setDraft({ ...draft, inAppEnabled: e.target.checked })}
              className="mt-1 h-4 w-4 accent-primary"
            />
          </label>

          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl border border-border bg-surface/85 p-4">
            <span className="flex items-start gap-3">
              <Mail className="mt-0.5 h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
              <span>
                <strong className="block text-foreground">Email Summaries &amp; Reminders</strong>
                <span className="text-muted-foreground">
                  Appointment confirmations and protection gap review reminders (Stage 9 SMTP/outbox).
                </span>
              </span>
            </span>
            <input
              type="checkbox"
              data-testid="pref-email-toggle"
              checked={draft.emailEnabled}
              disabled={draft.optedOutAll}
              onChange={(e) => setDraft({ ...draft, emailEnabled: e.target.checked })}
              className="mt-1 h-4 w-4 accent-primary"
            />
          </label>

          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl border border-border bg-surface/85 p-4">
            <span className="flex items-start gap-3">
              <Smartphone className="mt-0.5 h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
              <span>
                <strong className="block text-foreground">SMS Fallback Alerts</strong>
                <span className="text-muted-foreground">
                  Urgent slot changes or reschedule reminders when email delivery is unavailable.
                </span>
              </span>
            </span>
            <input
              type="checkbox"
              data-testid="pref-sms-toggle"
              checked={draft.smsFallbackEnabled}
              disabled={draft.optedOutAll}
              onChange={(e) => setDraft({ ...draft, smsFallbackEnabled: e.target.checked })}
              className="mt-1 h-4 w-4 accent-primary"
            />
          </label>

          {/* Capability-Gated WhatsApp Channel */}
          <div
            data-testid="pref-whatsapp-gate"
            className="flex items-start justify-between gap-4 rounded-2xl border border-border-interactive/50 bg-elevated/60 p-4 opacity-90"
          >
            <div className="flex items-start gap-3">
              <MessageSquareOff className="mt-0.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-foreground">WhatsApp Notifications</strong>
                  <StatusBadge tone="warning">Provider Unverified</StatusBadge>
                </div>
                <p className="mt-0.5 text-muted-foreground">
                  Disabled until approved WhatsApp Business templates and Indian compliance checks
                  complete in Stage 9.
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              aria-label="WhatsApp notifications disabled pending provider verification"
              checked={false}
              disabled
              readOnly
              className="mt-1 h-4 w-4"
            />
          </div>

          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl border border-[var(--nsr-warning-border)]/45 bg-[var(--nsr-warning-bg)]/35 p-4">
            <span className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-4 w-4 text-[var(--nsr-warning-text)]" aria-hidden="true" />
              <span>
                <strong className="block text-foreground">Global Non-Critical Opt-Out</strong>
                <span className="text-muted-foreground">
                  Pauses optional promotional and discovery alerts across all channels. Mandatory
                  security, consent revocation, and statutory receipts still record safely.
                </span>
              </span>
            </span>
            <input
              type="checkbox"
              data-testid="pref-global-optout-toggle"
              checked={draft.optedOutAll}
              onChange={(e) => setDraft({ ...draft, optedOutAll: e.target.checked })}
              className="mt-1 h-4 w-4 accent-primary"
            />
          </label>
        </section>

        {/* Right: Quiet Hours, Frequency Cap & Submit */}
        <section className="space-y-4 rounded-3xl border border-border bg-card/95 p-5 shadow-xs lg:col-span-5 text-xs">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            <h2 className="font-display text-xl font-medium text-foreground">
              Quiet Hours &amp; Frequency Cap
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="quiet-start" className="mb-1 block font-semibold text-foreground">
                Quiet Hours Start
              </label>
              <input
                id="quiet-start"
                data-testid="pref-quiet-start"
                type="time"
                value={draft.quietHoursStart}
                onChange={(e) => setDraft({ ...draft, quietHoursStart: e.target.value })}
                className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-foreground"
              />
            </div>
            <div>
              <label htmlFor="quiet-end" className="mb-1 block font-semibold text-foreground">
                Quiet Hours End
              </label>
              <input
                id="quiet-end"
                data-testid="pref-quiet-end"
                type="time"
                value={draft.quietHoursEnd}
                onChange={(e) => setDraft({ ...draft, quietHoursEnd: e.target.value })}
                className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-foreground"
              />
            </div>
          </div>

          <div>
            <label htmlFor="max-per-week" className="mb-1 block font-semibold text-foreground">
              Maximum Weekly Updates (0–21): <strong>{draft.maxPerWeek}</strong>
            </label>
            <input
              id="max-per-week"
              data-testid="pref-max-per-week"
              type="range"
              min={0}
              max={21}
              value={draft.maxPerWeek}
              onChange={(e) => setDraft({ ...draft, maxPerWeek: Number(e.target.value) })}
              className="w-full accent-primary"
            />
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>0 (Critical Only)</span>
              <span>21 / week max</span>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface/85 p-3.5 text-[11px] text-muted-foreground space-y-1">
            <p className="flex items-center gap-1.5 font-semibold text-foreground">
              <Lock className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              <span>Critical Statutory &amp; Security Alerts</span>
            </p>
            <p>
              Account deletion confirmations, OTP verifications, consent revocations, and double-booking
              conflict notices bypass frequency caps so critical user actions are never lost.
            </p>
          </div>

          {saveStatus === "error" && saveMessage ? (
            <div
              role="alert"
              data-testid="notif-prefs-error"
              className="flex items-start gap-2 rounded-xl border border-border-interactive bg-[var(--nsr-error-bg)] p-3 text-[var(--nsr-error-text)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{saveMessage}</span>
            </div>
          ) : null}

          {saveStatus === "saved" && saveMessage ? (
            <div
              role="status"
              data-testid="notif-prefs-saved"
              className="flex items-start gap-2 rounded-xl border border-emerald-700/25 bg-[var(--nsr-success-bg)]/45 p-3 text-[var(--nsr-success-text)]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{saveMessage}</span>
            </div>
          ) : null}

          <Button
            type="submit"
            disabled={saveStatus === "saving"}
            data-testid="notif-prefs-save-btn"
            className="w-full"
          >
            {saveStatus === "saving" ? "Saving..." : "Save Notification Preferences"}
          </Button>
        </section>
      </form>
    </div>
  );
}
