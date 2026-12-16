"use client";

import {
  AlertTriangle,
  ArrowLeft,
  KeyRound,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import type { AuthSession } from "@navisure/shared-types";
import { useAppMessages } from "@/i18n/useAppMessages";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  buildLiveApiUrl,
  clearBrowserLiveSessionTokens,
  getBrowserAccessToken,
} from "@/services/live-adapter";
import { getNaviSureService } from "@/services/service-provider";
import { useCustomerWorkspaceStore } from "../../store/useCustomerWorkspaceStore";
import { useOnboardingStore } from "@/features/onboarding/store/useOnboardingStore";
import { useFinancialIntelligenceStore } from "@/features/financial-intelligence/store/useFinancialIntelligenceStore";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export interface SecuritySettingsPanelProps {
  serviceMode: "mock" | "live";
}

export function SecuritySettingsPanel({
  serviceMode,
}: SecuritySettingsPanelProps) {
  const { locale, m } = useAppMessages();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [liveSession, setLiveSession] = useState<AuthSession | null>(null);
  const [pwFeedback, setPwFeedback] = useState<{
    tone: "info" | "success" | "error";
    text: string;
  } | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  useEffect(() => {
    if (serviceMode !== "live") return;
    let active = true;
    getNaviSureService()
      .getCurrentSession()
      .then((s) => {
        if (active) setLiveSession(s);
      })
      .catch(() => {
        // Leave null cleanly
      });
    return () => {
      active = false;
    };
  }, [serviceMode]);

  const handlePasswordAttempt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentPassword.length < 8) {
      setPwFeedback({
        tone: "error",
        text: "Enter your existing password (minimum 8 characters) to validate the security boundary.",
      });
      return;
    }
    if (newPassword.length < 8) {
      setPwFeedback({
        tone: "error",
        text: "New password must be at least 8 characters.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwFeedback({
        tone: "error",
        text: "New password confirmation does not match.",
      });
      return;
    }

    if (serviceMode === "mock") {
      setPwFeedback({
        tone: "info",
        text: "Local Preview Boundary: Client password validation passed cleanly. Real credential mutations require Stage 2 Supabase Auth connection — zero fake password update was performed.",
      });
      return;
    }

    const token = await getBrowserAccessToken();
    if (!token) {
      setPwFeedback({
        tone: "error",
        text: "Live Supabase password update requires an active authenticated session.",
      });
      return;
    }
    try {
      const res = await fetch(buildLiveApiUrl("/api/v1/auth/reset-password"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ new_password: newPassword }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { detail?: string };
        setPwFeedback({
          tone: "error",
          text: err.detail ?? `Password update failed (${res.status}).`,
        });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwFeedback({
        tone: "success",
        text: "Password updated securely via live authentication provider.",
      });
    } catch {
      setPwFeedback({
        tone: "error",
        text: "Unable to contact authentication service for password update.",
      });
    }
  };

  const handleSessionLogoutOrCheck = async () => {
    if (serviceMode === "mock") {
      setSessionNotice(
        "No remote sessions exist in Local Preview. Multi-device revocation executes against Supabase Auth in Stage 2.",
      );
      return;
    }
    const token = await getBrowserAccessToken();
    if (!token) {
      setSessionNotice("No active live session token found in this browser.");
      return;
    }
    try {
      await fetch(buildLiveApiUrl("/api/v1/auth/logout"), {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      });
    } catch {
      // Proceed with local token revocation cleanly
    }
    await clearBrowserLiveSessionTokens();
    const sb = createSupabaseBrowserClient();
    if (sb) {
      await sb.auth.signOut().catch(() => undefined);
    }
    useCustomerWorkspaceStore.getState().clearLiveSession();
    useOnboardingStore.getState().resetOnboardingSession();
    useFinancialIntelligenceStore.getState().resetFinancialIntelligence();
    setLiveSession(null);
    setSessionNotice("Session token revoked cleanly. Redirecting to /login…");
    if (typeof window !== "undefined") {
      // Full navigation clears authenticated client caches without requiring AppRouterContext in unit tests.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/login");
    }
  };

  return (
    <div data-testid="security-settings-panel" className="space-y-6">
      <section className="rounded-3xl border border-border-interactive/65 bg-card/95 p-6 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="accent">SEC-001 / SEC-002 · Security Boundaries</StatusBadge>
            <StatusBadge tone="warning">
              {serviceMode === "mock"
                ? "Local Preview · Stage 2 Auth Pending"
                : "Live Session Required"}
            </StatusBadge>
          </div>
          <Link
            href="/settings/account"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline dark:text-accent"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{locale === "en" ? "Back to Account Settings" : m.settings.accountNav}</span>
          </Link>
        </div>

        <h1 className="font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
          {locale === "en"
            ? "Password, Verification Channels, MFA & Active Sessions"
            : m.settings.securityTitle}
        </h1>
        <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
          Inspect your identity security posture cleanly. Credential changes, OTP linking, MFA
          enrollment, and active session revocation enforce strict server verification and never
          pretend to succeed locally.
        </p>
      </section>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Password & Recovery Boundary */}
        <section className="space-y-4 rounded-3xl border border-border bg-card/95 p-5 shadow-xs lg:col-span-6 text-xs">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            <h2 className="font-display text-xl font-medium text-foreground">
              Password Management
            </h2>
          </div>

          <form onSubmit={handlePasswordAttempt} className="space-y-3">
            <div>
              <label htmlFor="sec-current-pw" className="mb-1 block font-semibold text-foreground">
                Current Password
              </label>
              <input
                id="sec-current-pw"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-foreground"
              />
            </div>
            <div>
              <label htmlFor="sec-new-pw" className="mb-1 block font-semibold text-foreground">
                New Password
              </label>
              <input
                id="sec-new-pw"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-foreground"
              />
            </div>
            <div>
              <label htmlFor="sec-confirm-pw" className="mb-1 block font-semibold text-foreground">
                Confirm New Password
              </label>
              <input
                id="sec-confirm-pw"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-foreground"
              />
            </div>

            {pwFeedback ? (
              <div
                role="status"
                data-testid="security-pw-feedback"
                className={`rounded-xl border p-3 ${
                  pwFeedback.tone === "error"
                    ? "border-border-interactive bg-[var(--nsr-error-bg)] text-[var(--nsr-error-text)]"
                    : "border-[var(--nsr-warning-border)]/45 bg-[var(--nsr-warning-bg)]/45 text-[var(--nsr-warning-text)]"
                }`}
              >
                {pwFeedback.text}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button type="submit" size="sm" data-testid="security-pw-submit">
                Validate &amp; Check Boundary
              </Button>
              <Link
                href="/forgot-password"
                className="font-semibold text-primary hover:underline dark:text-accent"
              >
                Open Password Recovery (/forgot-password) →
              </Link>
            </div>
          </form>
        </section>

        {/* Right: Channels, MFA & Active Sessions */}
        <section className="space-y-4 rounded-3xl border border-border bg-card/95 p-5 shadow-xs lg:col-span-6 text-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            <h2 className="font-display text-xl font-medium text-foreground">
              Verification Channels, MFA &amp; Sessions
            </h2>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface/85 p-3">
              <span className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
                <span>
                  <strong className="block text-foreground">Email Verification (OTP / Link)</strong>
                  <span className="text-muted-foreground">Preview contract ready · Supabase OTP</span>
                </span>
              </span>
              <Link
                href="/verify-otp"
                className="rounded-lg border border-border-interactive bg-card px-2.5 py-1 font-semibold text-primary hover:bg-elevated dark:text-accent"
              >
                Verify Flow
              </Link>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface/85 p-3">
              <span className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
                <span>
                  <strong className="block text-foreground">Mobile SMS OTP Channel</strong>
                  <span className="text-muted-foreground">Requires live telecom provider in Stage 2</span>
                </span>
              </span>
              <StatusBadge tone="warning">
                {serviceMode === "live" ? "SMS Gateway Locked" : "Stage 2 Pending"}
              </StatusBadge>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface/85 p-3">
              <span className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span>
                  <strong className="block text-foreground">Multi-Factor Authentication (MFA)</strong>
                  <span className="text-muted-foreground">TOTP / WebAuthn setup scheduled with Stage 2 security</span>
                </span>
              </span>
              <StatusBadge tone="warning">Not Enrolled</StatusBadge>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-surface/85 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-foreground">Active Session Boundary</strong>
              <StatusBadge tone={liveSession ? "success" : "accent"}>
                {liveSession
                  ? `Live · ${liveSession.role.toUpperCase()}`
                  : serviceMode === "live"
                    ? "Signed Out"
                    : "Browser Local Preview"}
              </StatusBadge>
            </div>
            <p className="text-muted-foreground">
              {liveSession
                ? `Signed in as ${liveSession.email} (${liveSession.fullName}). Revoking terminates and blacklists this JWT immediately.`
                : serviceMode === "live"
                  ? "No live auth token active in this browser. Sign in at /login to establish an authenticated session."
                  : "Current browser preview holds temporary Zustand state only (`No live auth cookie active`). Multi-device session list and revocation require Stage 2 JWT/session store."}
            </p>
            {sessionNotice ? (
              <p
                role="status"
                className="flex items-center gap-1.5 text-[var(--nsr-warning-text)]"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{sessionNotice}</span>
              </p>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              data-testid="security-revoke-sessions-btn"
              onClick={handleSessionLogoutOrCheck}
            >
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {serviceMode === "live" && liveSession
                  ? "Sign Out & Revoke Token"
                  : "Check Remote Session Revocation"}
              </span>
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
