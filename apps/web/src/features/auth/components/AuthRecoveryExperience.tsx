"use client";

import { otpVerifySchema } from "@navisure/shared-schemas";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  LockKeyhole,
  Mail,
  RotateCcw,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BrandEmblem } from "@/components/shared/brand-emblem";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAppMessages } from "@/i18n/useAppMessages";
import { createSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  buildLiveApiUrl,
  clearBrowserLiveSessionTokens,
  getBrowserAccessToken,
  persistBrowserLiveSessionTokens,
} from "@/services/live-adapter";
import { getServiceMode } from "@/services/service-provider";

export type AuthRecoveryMode = "verify_otp" | "forgot_password" | "reset_password";

export interface AuthRecoveryExperienceProps {
  mode: AuthRecoveryMode;
}

export function AuthRecoveryExperience({ mode }: AuthRecoveryExperienceProps) {
  const { locale, m } = useAppMessages();
  const serviceMode = getServiceMode();
  const supabaseLive = isSupabaseConfigured();

  // Shared UI states
  const [channel, setChannel] = useState<"email_otp" | "mobile_otp">("email_otp");
  const [destination, setDestination] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [hasSentOtp, setHasSentOtp] = useState(false);
  const [recoveryReady, setRecoveryReady] = useState<boolean>(serviceMode !== "live");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "info" | "success" | "error";
    title: string;
    detail: string;
  } | null>(null);

  const [verifiedNextHref, setVerifiedNextHref] = useState<string>("/dashboard");
  const [verifiedRoleLabel, setVerifiedRoleLabel] = useState<string>("Customer Workspace");

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (mode !== "reset_password" || serviceMode !== "live" || typeof window === "undefined") {
      return;
    }
    let active = true;
    const initRecoverySession = async () => {
      const search = new URLSearchParams(window.location.search);
      const rawHash = window.location.hash.startsWith("#")
        ? window.location.hash.slice(1)
        : window.location.hash;
      const hash = new URLSearchParams(rawHash);

      const errCode = search.get("error_code") ?? hash.get("error_code");
      const errParam = search.get("error") ?? hash.get("error");
      const errDesc = search.get("error_description") ?? hash.get("error_description");
      if (errParam || errCode) {
        if (!active) return;
        setRecoveryReady(false);
        setFeedback({
          tone: "error",
          title:
            errCode === "otp_expired"
              ? "Recovery Link Expired"
              : "Invalid Password Recovery Link",
          detail:
            errDesc ??
            "Your recovery link has expired or already been used. Request a new password recovery email cleanly.",
        });
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const accessToken = hash.get("access_token");
      const refreshToken = hash.get("refresh_token");
      if (accessToken && refreshToken) {
        await persistBrowserLiveSessionTokens({ accessToken, refreshToken });
        window.history.replaceState({}, document.title, window.location.pathname);
        if (!active) return;
        setRecoveryReady(true);
        setFeedback({
          tone: "info",
          title: "Recovery Session Verified",
          detail: "Enter your new minimum 8-character password below.",
        });
        return;
      }

      const code = search.get("code");
      if (code && supabase) {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code);
        if (!active) return;
        if (error || !data.session) {
          setRecoveryReady(false);
          setFeedback({
            tone: "error",
            title: "Recovery Link Expired or Invalid",
            detail:
              error?.message ??
              "This recovery link has expired or was already consumed. Request a new one on /forgot-password.",
          });
          return;
        }
        await persistBrowserLiveSessionTokens({
          accessToken: data.session.access_token,
          refreshToken: data.session.refresh_token,
        });
        window.history.replaceState({}, document.title, window.location.pathname);
        setRecoveryReady(true);
        setFeedback({
          tone: "info",
          title: "Recovery Session Verified",
          detail: "Enter your new minimum 8-character password below.",
        });
        return;
      }

      const existing = await getBrowserAccessToken();
      if (!active) return;
      if (existing) {
        setRecoveryReady(true);
      } else {
        setRecoveryReady(false);
        setFeedback({
          tone: "error",
          title: "Recovery Token Required",
          detail:
            "Open the recovery link sent to your email address, or request a new recovery link on /forgot-password.",
        });
      }
    };
    void initRecoverySession();
    return () => {
      active = false;
    };
  }, [mode, serviceMode]);

  const handleRequestOtpOrReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const trimmed = destination.trim();
    if (trimmed.length < 3) {
      setFeedback({
        tone: "error",
        title: "Destination required",
        detail:
          channel === "email_otp" || mode === "forgot_password"
            ? "Enter a valid email address."
            : "Enter a mobile number with country code.",
      });
      return;
    }

    if (!supabaseLive && serviceMode === "mock") {
      setResendCooldown(30);
      setFeedback({
        tone: "info",
        title:
          mode === "forgot_password"
            ? "Local Recovery Preview Ready"
            : "Local Preview OTP Flow Validated",
        detail:
          mode === "forgot_password"
            ? `Email reset link & token dispatch requires Stage 2 Supabase SMTP for ${trimmed}. You may preview the Reset Password form cleanly below.`
            : `No SMS/email is dispatched in Local Preview for ${trimmed}. Live 6-digit OTP sends when Supabase Auth is connected.`,
      });
      return;
    }

    if (serviceMode === "live" && (mode === "forgot_password" || channel === "email_otp")) {
      setBusy(true);
      try {
        const endpoint =
          mode === "forgot_password"
            ? "/api/v1/auth/recover"
            : hasSentOtp
              ? "/api/v1/auth/otp/resend"
              : "/api/v1/auth/otp/send";
        const bodyPayload =
          mode === "forgot_password"
            ? {
                email: trimmed,
                redirect_to:
                  typeof window !== "undefined" ? `${window.location.origin}/reset-password` : undefined,
              }
            : { email: trimmed, flow: "login", consent_accepted: true, preferred_locale: locale };
        const res = await fetch(buildLiveApiUrl(endpoint), {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(bodyPayload),
        });
        setBusy(false);
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { detail?: string };
          if (res.status === 429) {
            setResendCooldown(30);
          }
          setFeedback({
            tone: "error",
            title:
              res.status === 429
                ? "Please wait before retrying"
                : res.status === 403
                  ? "Account access restricted"
                  : "Provider request error",
            detail: err.detail ?? `Request failed (${res.status}).`,
          });
          return;
        }
        const okBody = (await res.json().catch(() => ({}))) as { cooldown_seconds?: number };
        setResendCooldown(Number(okBody.cooldown_seconds ?? 30));
        if (mode !== "forgot_password") setHasSentOtp(true);
        setFeedback({
          tone: "success",
          title: mode === "forgot_password" ? "Recovery Email Sent" : "6-Digit Code Sent",
          detail: `Check ${trimmed} to complete verification.`,
        });
        return;
      } catch {
        setBusy(false);
      }
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(true);

    const { error } =
      mode === "forgot_password"
        ? await supabase.auth.resetPasswordForEmail(trimmed, {
            redirectTo:
              typeof window !== "undefined" ? `${window.location.origin}/reset-password` : undefined,
          })
        : channel === "email_otp"
          ? await supabase.auth.signInWithOtp({ email: trimmed })
          : await supabase.auth.signInWithOtp({ phone: trimmed });

    setBusy(false);

    if (error) {
      setFeedback({
        tone: "error",
        title: "Provider request error",
        detail: error.message,
      });
      return;
    }

    setResendCooldown(30);
    setFeedback({
      tone: "success",
      title: mode === "forgot_password" ? "Recovery Email Sent" : "6-Digit Code Sent",
      detail: `Check ${trimmed} to complete verification.`,
    });
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsed = otpVerifySchema.safeParse({
      channel,
      destination: destination.trim(),
      code: otpCode.trim(),
    });
    if (!parsed.success) {
      setFeedback({
        tone: "error",
        title: "Validation failed",
        detail: parsed.error.issues[0]?.message ?? "Enter destination and valid 6-digit OTP.",
      });
      return;
    }

    if (!supabaseLive && serviceMode === "mock") {
      setFeedback({
        tone: "info",
        title: "OTP Format Verified (Local Preview Only)",
        detail:
          "6-digit token format is valid. Live session creation stays locked until Stage 2 Supabase OTP verification connects.",
      });
      return;
    }

    if (serviceMode === "live" && parsed.data.channel === "email_otp") {
      setBusy(true);
      try {
        const res = await fetch(buildLiveApiUrl("/api/v1/auth/otp/verify"), {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            email: parsed.data.destination,
            token: parsed.data.code,
            verify_type: "email",
          }),
        });
        setBusy(false);
        if (!res.ok) {
          setFeedback({
            tone: "error",
            title: "Invalid or expired OTP",
            detail: "Verification code rejected or expired.",
          });
          return;
        }
        const data = (await res.json()) as {
          access_token?: string;
          refresh_token?: string;
          role?: string;
          default_redirect?: string;
        };
        if (data.access_token) {
          await persistBrowserLiveSessionTokens({
            accessToken: data.access_token,
            refreshToken: data.refresh_token,
          });
          if (data.role === "admin" || data.role === "ops") {
            setVerifiedNextHref(data.default_redirect || "/admin");
            setVerifiedRoleLabel("Admin Command Centre");
          } else if (data.role === "advisor") {
            setVerifiedNextHref(data.default_redirect || "/advisor/dashboard");
            setVerifiedRoleLabel("Advisor Portal");
          } else {
            setVerifiedNextHref("/dashboard");
            setVerifiedRoleLabel("Customer Workspace");
          }
        }
        setFeedback({
          tone: "success",
          title: "Verification Complete",
          detail: "Your identity was verified cleanly.",
        });
        return;
      } catch {
        setBusy(false);
      }
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(true);
    const { error } =
      parsed.data.channel === "email_otp"
        ? await supabase.auth.verifyOtp({
            email: parsed.data.destination,
            token: parsed.data.code,
            type: "email",
          })
        : await supabase.auth.verifyOtp({
            phone: parsed.data.destination,
            token: parsed.data.code,
            type: "sms",
          });
    setBusy(false);

    if (error) {
      setFeedback({
        tone: "error",
        title: "Invalid or expired OTP",
        detail: error.message,
      });
      return;
    }

    setFeedback({
      tone: "success",
      title: "Verification Complete",
      detail: "Your identity was verified cleanly.",
    });
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword.length < 8) {
      setFeedback({
        tone: "error",
        title: "Password too short",
        detail: "Password must be at least 8 characters.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({
        tone: "error",
        title: "Mismatch",
        detail: "Password confirmation does not match.",
      });
      return;
    }

    if (!supabaseLive && serviceMode === "mock") {
      setFeedback({
        tone: "info",
        title: "Password Format Checked (Local Preview Only)",
        detail:
          "Client validation succeeded. Actual password mutation requires an active Supabase recovery token in Stage 2.",
      });
      return;
    }

    if (serviceMode === "live") {
      const token = await getBrowserAccessToken();
      if (!token) {
        setFeedback({
          tone: "error",
          title: "Recovery Token Missing or Expired",
          detail:
            "Open a valid password reset link from your email, or request a new recovery link on /forgot-password.",
        });
        return;
      }
      setBusy(true);
      try {
        const res = await fetch(
          buildLiveApiUrl("/api/v1/auth/reset-password"),
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ new_password: newPassword }),
          },
        );
        setBusy(false);
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { detail?: string };
          setFeedback({
            tone: "error",
            title: "Recovery Session Expired or Invalid",
            detail:
              err.detail ??
              "Could not update password; request a fresh recovery link and try again.",
          });
          return;
        }
        await clearBrowserLiveSessionTokens();
        setRecoveryReady(false);
        setFeedback({
          tone: "success",
          title: "Password Updated",
          detail:
            "Your password has been updated and the recovery token was revoked. Sign in cleanly on /login.",
        });
        return;
      } catch {
        setBusy(false);
        setFeedback({
          tone: "error",
          title: "Authentication Service Unavailable",
          detail: "Unable to reach password reset service right now. Please try again.",
        });
        return;
      }
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setBusy(false);

    if (error) {
      setFeedback({
        tone: "error",
        title: "Could not reset password",
        detail: error.message,
      });
      return;
    }

    setFeedback({
      tone: "success",
      title: "Password Updated",
      detail: "You can now sign in with your updated credentials.",
    });
  };

  const title =
    mode === "verify_otp"
      ? m.auth.recovery.verifyOtpTitle
      : mode === "forgot_password"
        ? m.auth.recovery.forgotTitle
        : m.auth.recovery.resetTitle;

  return (
    <div
      data-testid={`auth-recovery-${mode}`}
      className="relative flex min-h-screen w-full flex-col overflow-x-clip bg-background text-foreground lg:flex-row"
    >
      {/* Left Brand Illustration Panel */}
      <div className="relative flex flex-col justify-between bg-gradient-to-br from-[#4D1D2C] via-[#713B4A] to-[#80617C] p-6 text-[#F7F1EB] lg:w-[46%] lg:p-10">
        <div className="flex items-center justify-between gap-2">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <span className="inline-flex items-center rounded-xl border border-[#D8B991]/55 bg-[#F7F1EB] p-1">
              <BrandEmblem size="sm" priority className="[&_img]:h-7" />
            </span>
            <span className="font-display text-xl font-semibold text-[#FFFDFB]">NaviSuRe</span>
          </Link>
          <StatusBadge tone={supabaseLive ? "success" : "accent"}>
            {supabaseLive ? "Live Auth" : "Local Preview"}
          </StatusBadge>
        </div>

        <div className="my-6 overflow-hidden rounded-2xl border border-[#D8B991]/25 shadow-xl">
          <Image
            src="/branding/guided-family-financial-journey.png"
            alt="A family looking along a golden financial navigation pathway framed by a protective shield crest"
            width={1536}
            height={1024}
            priority
            className="h-auto w-full object-contain"
          />
        </div>

        <p className="text-xs leading-relaxed text-[#E9DCD5]/90">
          Security notice: NaviSuRe enforces server-verified OTP tokens and never confirms password
          resets or identity verification without backend provider authorization.
        </p>
      </div>

      {/* Right Interactive Form Stage */}
      <main className="flex flex-1 items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-5 rounded-3xl border border-border-interactive/55 bg-card/95 p-6 shadow-xl sm:p-8">
          <div className="space-y-1.5">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline dark:text-accent"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{m.auth.recovery.backToSignIn}</span>
            </Link>
            <h1 className="font-display text-2xl font-medium text-foreground sm:text-3xl">
              {title}
            </h1>
            <p className="text-xs text-muted-foreground">
              {mode === "verify_otp"
                ? "Request and check a 6-digit verification token via Email OTP or Mobile OTP."
                : mode === "forgot_password"
                  ? "Enter your registered email to check recovery availability or open the reset boundary."
                  : "Enter and confirm a new minimum 8-character password after opening a valid recovery link."}
            </p>
          </div>

          {mode === "verify_otp" ? (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={channel === "email_otp"}
                  onClick={() => setChannel("email_otp")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 font-semibold ${
                    channel === "email_otp"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border-interactive bg-surface text-foreground"
                  }`}
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Email OTP</span>
                </button>
                <button
                  type="button"
                  aria-pressed={channel === "mobile_otp"}
                  onClick={() => setChannel("mobile_otp")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 font-semibold ${
                    channel === "mobile_otp"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border-interactive bg-surface text-foreground"
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mobile OTP</span>
                </button>
              </div>

              <form onSubmit={handleRequestOtpOrReset} className="space-y-2.5">
                <label htmlFor="recovery-dest" className="block font-semibold text-foreground">
                  {channel === "email_otp" ? "Email address" : "Mobile number"}
                </label>
                <div className="flex gap-2">
                  <input
                    id="recovery-dest"
                    data-testid="recovery-destination-input"
                    type="text"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder={
                      channel === "email_otp" ? "ananya.sharma@example.com" : "+91 98XXXXXX10"
                    }
                    className="h-10 flex-1 rounded-xl border border-border-interactive bg-surface px-3 text-foreground"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="secondary"
                    disabled={busy || resendCooldown > 0}
                    data-testid="recovery-send-code-btn"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{resendCooldown > 0 ? `${resendCooldown}s` : "Send Code"}</span>
                  </Button>
                </div>
              </form>

              <form onSubmit={handleVerifyOtp} className="space-y-3 border-t border-border pt-3">
                <label htmlFor="recovery-otp-code" className="block font-semibold text-foreground">
                  6-Digit Verification Code
                </label>
                <input
                  id="recovery-otp-code"
                  data-testid="recovery-otp-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 font-mono tracking-widest text-foreground"
                />
                <Button type="submit" disabled={busy} className="w-full" data-testid="recovery-verify-submit">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Verify 6-Digit Code</span>
                </Button>
              </form>
            </div>
          ) : null}

          {mode === "forgot_password" ? (
            <form onSubmit={handleRequestOtpOrReset} className="space-y-3 text-xs">
              <label htmlFor="forgot-email" className="block font-semibold text-foreground">
                Registered Email Address
              </label>
              <input
                id="forgot-email"
                data-testid="forgot-email-input"
                type="email"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="ananya.sharma@example.com"
                className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-foreground"
              />
              <Button
                type="submit"
                disabled={busy || resendCooldown > 0}
                data-testid="forgot-submit-btn"
                className="w-full"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                <span>
                  {resendCooldown > 0 ? `Retry in ${resendCooldown}s` : "Request Password Recovery"}
                </span>
              </Button>

              <div className="pt-2 text-center">
                <Link
                  href="/reset-password"
                  className="font-semibold text-primary underline underline-offset-2 dark:text-accent"
                >
                  Preview Reset Password Form (/reset-password)
                </Link>
              </div>
            </form>
          ) : null}

          {mode === "reset_password" ? (
            <form onSubmit={handleResetPassword} className="space-y-3 text-xs">
              <div>
                <label htmlFor="reset-pw" className="mb-1 block font-semibold text-foreground">
                  {m.auth.login.passwordLabel}
                </label>
                <input
                  id="reset-pw"
                  data-testid="reset-password-input"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-foreground"
                />
              </div>
              <div>
                <label htmlFor="reset-confirm" className="mb-1 block font-semibold text-foreground">
                  Confirm New Password
                </label>
                <input
                  id="reset-confirm"
                  data-testid="reset-confirm-input"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-foreground"
                />
              </div>
              <Button
                type="submit"
                disabled={busy || (serviceMode === "live" && !recoveryReady)}
                data-testid="reset-submit-btn"
                className="w-full"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>Update Password</span>
              </Button>
              {serviceMode === "live" && !recoveryReady ? (
                <div className="text-center pt-1">
                  <Link
                    href="/forgot-password"
                    className="font-semibold text-primary underline underline-offset-2 dark:text-accent"
                  >
                    Request a fresh password recovery email →
                  </Link>
                </div>
              ) : null}
            </form>
          ) : null}

          {feedback ? (
            <div
              role="status"
              data-testid="auth-recovery-feedback"
              className={`flex items-start gap-2 rounded-2xl border p-3.5 text-xs ${
                feedback.tone === "error"
                  ? "border-border-interactive bg-[var(--nsr-error-bg)] text-[var(--nsr-error-text)]"
                  : feedback.tone === "success"
                    ? "border-emerald-700/25 bg-[var(--nsr-success-bg)]/45 text-[var(--nsr-success-text)]"
                    : "border-[var(--nsr-warning-border)]/45 bg-[var(--nsr-warning-bg)]/45 text-[var(--nsr-warning-text)]"
              }`}
            >
              {feedback.tone === "error" ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              ) : feedback.tone === "success" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <div>
                <p className="font-semibold">{feedback.title}</p>
                <p className="mt-0.5 opacity-95">{feedback.detail}</p>
                {feedback.tone === "success" && (mode === "verify_otp" || mode === "reset_password") ? (
                  <p className="mt-2">
                    <Link
                      href={mode === "verify_otp" ? verifiedNextHref : "/login"}
                      className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                    >
                      {mode === "verify_otp"
                        ? `Continue to ${verifiedRoleLabel} →`
                        : "Sign in with new password →"}
                    </Link>
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
