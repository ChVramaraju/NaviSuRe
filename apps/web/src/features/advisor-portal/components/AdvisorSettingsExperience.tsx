"use client";

import { Lock, RotateCcw, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { LOCALE_METADATA, SUPPORTED_LOCALES, type SupportedLocale } from "@navisure/shared-config";
import type { ThemePreference } from "@navisure/shared-types";
import { useIsHydrated } from "@/i18n/useAppMessages";
import { useUiStore } from "@/stores/ui-store";
import { useAdvisorPortalStore } from "../store/useAdvisorPortalStore";

export function AdvisorSettingsExperience() {
  const hydrated = useIsHydrated();
  const locale = useUiStore((s) => s.locale);
  const setLocale = useUiStore((s) => s.setLocale);
  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);
  const defaultDurationMinutes = useAdvisorPortalStore((s) => s.defaultDurationMinutes);
  const defaultMeetingMode = useAdvisorPortalStore((s) => s.defaultMeetingMode);
  const notifyEmailEnquiry = useAdvisorPortalStore((s) => s.notifyEmailEnquiry);
  const notifyInAppReminder = useAdvisorPortalStore((s) => s.notifyInAppReminder);
  const updateAdvisorSettings = useAdvisorPortalStore((s) => s.updateAdvisorSettings);
  const resetPortalPreviewState = useAdvisorPortalStore((s) => s.resetPortalPreviewState);

  const [duration, setDuration] = useState<30 | 45 | 60>(defaultDurationMinutes);
  const [meetingMode, setMeetingMode] = useState<
    "video_preview" | "phone_preview" | "in_person_preview"
  >(defaultMeetingMode);
  const [emailEnabled, setEmailEnabled] = useState(notifyEmailEnquiry);
  const [inAppEnabled, setInAppEnabled] = useState(notifyInAppReminder);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateAdvisorSettings({
      defaultDurationMinutes: duration,
      defaultMeetingMode: meetingMode,
      notifyEmailEnquiry: emailEnabled,
      notifyInAppReminder: inAppEnabled,
    });
  };

  return (
    <div data-testid="advisor-settings-page" className="space-y-6">
      <header className="rounded-2xl border border-border bg-card p-6 shadow-xs">
        <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
          Workspace Preferences, Channels & Security Boundaries
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
          Advisor Portal Settings
        </h1>
        <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
          Configure default IST consultation lengths, regional language, Light/Dark theme, and
          review security locks across WhatsApp and authentication.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-xs lg:col-span-7"
        >
          <h2 className="font-display text-base font-semibold text-foreground">
            Default IST Consultation Preferences
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs">
              <span className="block font-semibold text-foreground">Default Slot Duration</span>
              <select
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value) as 30 | 45 | 60)}
                className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs text-foreground"
              >
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
                <option value={60}>60 minutes</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="block font-semibold text-foreground">Preferred Consultation Mode</span>
              <select
                value={meetingMode}
                onChange={(e) =>
                  setMeetingMode(
                    e.target.value as "video_preview" | "phone_preview" | "in_person_preview",
                  )
                }
                className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs text-foreground"
              >
                <option value="video_preview">Video Call (Preview Label)</option>
                <option value="phone_preview">Phone Call (Preview Label)</option>
                <option value="in_person_preview">In-Person Meeting (Preview Label)</option>
              </select>
            </label>
          </div>

          <div className="space-y-2.5 border-t border-border pt-3">
            <p className="text-xs font-semibold text-foreground">Advisor Notification Channels</p>

            <label className="flex items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={inAppEnabled}
                onChange={(e) => setInAppEnabled(e.target.checked)}
                className="h-4 w-4 rounded accent-primary"
              />
              <span>In-app advisor inbox & follow-up alerts</span>
            </label>

            <label className="flex items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={emailEnabled}
                onChange={(e) => setEmailEnabled(e.target.checked)}
                className="h-4 w-4 rounded accent-primary"
              />
              <span>Email enquiry digest preference (Active in Stage 9 backend outbox)</span>
            </label>

            <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-muted-foreground">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-800 dark:text-amber-200" />
              <span>
                <strong className="text-foreground">WhatsApp Alerts Disabled:</strong> Pending Meta
                Business templates, n8n outbox webhook signature, and compliance check.
              </span>
            </div>
          </div>

          <button
            type="submit"
            className="rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Save Advisor Settings
          </button>
        </form>

        <div className="space-y-5 lg:col-span-5">
          <section className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-xs">
            <h2 className="font-display text-base font-semibold text-foreground">
              Language & Display Theme
            </h2>
            <div className="space-y-3">
              <label className="block space-y-1 text-xs">
                <span className="block font-semibold text-foreground">Workspace Language (9 Locales)</span>
                <select
                  id="advisor-settings-locale-select"
                  value={hydrated ? locale : "en"}
                  onChange={(e) => {
                    const next = e.target.value as SupportedLocale;
                    setLocale(next);
                    document.cookie = `nsr_locale=${next}; path=/; max-age=31536000; SameSite=Lax`;
                    document.documentElement.lang = next;
                  }}
                  className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs text-foreground"
                >
                  {SUPPORTED_LOCALES.map((code) => (
                    <option key={code} value={code}>
                      {LOCALE_METADATA[code].nativeName} ({LOCALE_METADATA[code].englishName})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1 text-xs">
                <span className="block font-semibold text-foreground">Appearance Mode</span>
                <select
                  id="advisor-settings-theme-select"
                  value={hydrated ? theme : "system"}
                  onChange={(e) => setTheme(e.target.value as ThemePreference)}
                  className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs text-foreground"
                >
                  <option value="light">Light Theme (Ivory & Burgundy)</option>
                  <option value="dark">Dark Theme (Nocturnal Burgundy)</option>
                  <option value="system">System Preference</option>
                </select>
              </label>
            </div>
          </section>

          <section className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-foreground">
                Role & Session Security Boundary
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Authentication and Role-Based Access Control (customer / advisor / admin) stay enforced
              server-side via Stage 2 FastAPI/Supabase RLS. Advisor accounts never self-escalate to
              Admin or Verified status.
            </p>
            <button
              type="button"
              onClick={resetPortalPreviewState}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs font-medium text-foreground hover:bg-background"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Local Preview Session Fixtures</span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
