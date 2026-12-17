"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { loginSchema, otpVerifySchema } from "@navisure/shared-schemas";
import type { AuthProviderCapabilities } from "@navisure/shared-types";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  Info,
  LockKeyhole,
  Mail,
  MessageSquareOff,
  Smartphone,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAppMessages } from "@/i18n/useAppMessages";
import { createSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  AccountStatusBlockedError,
  buildLiveApiUrl,
  persistBrowserLiveSessionTokens,
} from "@/services/live-adapter";
import { MOCK_AUTH_CAPABILITIES } from "@/services/mock-data";
import { getNaviSureService, getServiceMode } from "@/services/service-provider";

type PasswordFormValues = z.infer<typeof loginSchema>;
type OtpFormValues = z.infer<typeof otpVerifySchema>;
type AuthModeTab = "password" | "otp";
type OtpActiveChannel = "email_otp" | "mobile_otp";

interface AuthStatusFeedback {
  tone: "info" | "success" | "warning" | "error";
  title: string;
  detail: string;
}

function safeNextRedirectPath(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return null;
  }
  return trimmed;
}

export interface LoginAuthCardProps {
  initialAuthError?: string | null;
  initialNextPath?: string | null;
}

export function LoginAuthCard({
  initialAuthError = null,
  initialNextPath = null,
}: LoginAuthCardProps = {}) {
  const { locale, m } = useAppMessages();
  const [modeTab, setModeTab] = useState<AuthModeTab>("password");
  const [showPassword, setShowPassword] = useState(false);
  const [showRecoveryHint, setShowRecoveryHint] = useState(false);
  const [otpChannel, setOtpChannel] = useState<OtpActiveChannel>("email_otp");
  const [otpSentDestination, setOtpSentDestination] = useState<string | null>(null);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [capabilities, setCapabilities] = useState<AuthProviderCapabilities>(MOCK_AUTH_CAPABILITIES);
  const [feedback, setFeedback] = useState<AuthStatusFeedback | null>(() => {
    if (!initialAuthError) return null;
    const errorMessages: Record<string, string> = {
      oauth_cancelled:
        "Google sign-in was cancelled before completion. You can try again or use email sign-in below.",
      oauth_exchange_failed:
        "Google OAuth token exchange failed or expired. Please try signing in again.",
      oauth_state_invalid:
        "Security callback state was missing or expired. Please start Google sign-in again.",
      account_suspended:
        "This NaviSuRe account is currently suspended or deactivated. Contact support for assistance.",
    };
    return {
      tone: "error",
      title: "Authentication did not complete",
      detail:
        errorMessages[initialAuthError] ??
        "Unable to verify your login callback. Please sign in again.",
    };
  });
  const [oauthBusy, setOauthBusy] = useState(false);
  const nextPath = safeNextRedirectPath(initialNextPath);

  const supabaseLive = getServiceMode() === "live" && isSupabaseConfigured();

  useEffect(() => {
    let active = true;
    getNaviSureService()
      .getAuthCapabilities()
      .then((caps) => {
        if (active) setCapabilities(caps);
      })
      .catch(() => {
        // Safe static baseline MOCK_AUTH_CAPABILITIES stays active
      });
    return () => {
      active = false;
    };
  }, []);

  const passwordForm = useForm<PasswordFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const otpForm = useForm<OtpFormValues>({
    resolver: zodResolver(otpVerifySchema),
    defaultValues: {
      channel: "email_otp",
      destination: "",
      code: "",
    },
  });

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown]);

  const redirectByRole = async (loginHint?: {
    role?: "customer" | "advisor" | "admin" | "ops";
    available_roles?: Array<"customer" | "advisor" | "admin" | "ops">;
    default_redirect?: string;
  }) => {
    const { resolvePostAuthDestination } = await import("@/services/role-routing");
    let resolvedRole = loginHint?.role ?? null;
    let resolvedAvailableRoles = loginHint?.available_roles ?? null;

    try {
      const session = await getNaviSureService().getCurrentSession();
      if (session?.role) {
        resolvedRole = session.role;
        resolvedAvailableRoles = session.availableRoles ?? resolvedAvailableRoles;
      }
    } catch (err) {
      if (err instanceof AccountStatusBlockedError) {
        setFeedback({
          tone: "error",
          title: "Account access restricted",
          detail: err.message,
        });
        return;
      }
      // Fall back to verified loginHint role if getCurrentSession encounters transient network error
    }

    const targetPath = resolvedRole
      ? resolvePostAuthDestination({
          nextPath,
          role: resolvedRole,
          availableRoles: resolvedAvailableRoles,
        })
      : loginHint?.default_redirect ??
        (nextPath &&
        nextPath.startsWith("/") &&
        !nextPath.startsWith("//") &&
        !nextPath.startsWith("/\\")
          ? nextPath
          : "/dashboard");

    if (typeof window !== "undefined") {
      // Full navigation refreshes live session state cleanly without requiring AppRouterContext in unit tests.
      window.location.assign(targetPath);
    }
  };

  const handlePasswordSubmit = async (values: PasswordFormValues) => {
    setFeedback(null);
    const serviceMode = getServiceMode();
    if (!supabaseLive && serviceMode === "mock") {
      setFeedback({
        tone: "info",
        title: "Validated in Local Auth Preview",
        detail: `Input passed client schema checks for ${values.email}. Live Supabase session issuance activates once Supabase credentials are configured.`,
      });
      return;
    }

    if (serviceMode === "live") {
      try {
        const res = await fetch(buildLiveApiUrl("/api/v1/auth/login"), {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ email: values.email, password: values.password }),
        });
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as { detail?: string };
          setFeedback({
            tone: "error",
            title:
              res.status === 403
                ? "Account access restricted"
                : res.status === 429
                  ? "Too many sign-in attempts"
                  : "Unable to sign in",
            detail:
              errBody.detail ??
              (res.status === 401
                ? "Invalid email or password credentials."
                : `Sign-in blocked (${res.status}).`),
          });
          return;
        }
        const tok = (await res.json()) as {
          access_token?: string;
          refresh_token?: string;
          role?: "customer" | "advisor" | "admin" | "ops";
          available_roles?: Array<"customer" | "advisor" | "admin" | "ops">;
          default_redirect?: string;
        };
        if (tok.access_token) {
          await persistBrowserLiveSessionTokens({
            accessToken: tok.access_token,
            refreshToken: tok.refresh_token,
          });
          setFeedback({
            tone: "success",
            title: "Signed in",
            detail: "Your session has been verified. Redirecting to your workspace…",
          });
          await redirectByRole(tok);
          return;
        }
      } catch {
        // Fallback to direct Supabase client below
      }
    }

    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: values.email,
        password: values.password,
      });

      if (error || !data.session) {
        setFeedback({
          tone: "error",
          title: "Unable to sign in",
          detail: error?.message ?? "Please check your credentials or verify your email and try again.",
        });
        return;
      }

      await persistBrowserLiveSessionTokens({
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
      });
      setFeedback({
        tone: "success",
        title: "Signed in",
        detail: "Your session has been verified. Redirecting to your workspace…",
      });
      await redirectByRole();
      return;
    }

    setFeedback({
      tone: "warning",
      title: "Auth client unavailable",
      detail: "Supabase browser configuration was not detected.",
    });
  };

  const handleRequestOtp = async () => {
    setFeedback(null);
    const destination = otpForm.getValues("destination").trim();
    if (destination.length < 3) {
      otpForm.setError("destination", {
        type: "manual",
        message:
          otpChannel === "email_otp"
            ? "Enter a valid email address."
            : "Enter a valid mobile number with country code.",
      });
      return;
    }
    otpForm.clearErrors("destination");

    const serviceMode = getServiceMode();
    if (!supabaseLive && serviceMode === "mock") {
      setOtpSentDestination(destination);
      setFeedback({
        tone: "info",
        title: "Preview OTP Step Ready",
        detail: `Local validation accepted ${destination} (${otpChannel === "email_otp" ? "Email OTP" : "Mobile OTP"}). Enter any 6-digit format (e.g. 123456) to verify the form contract.`,
      });
      return;
    }

    if (serviceMode === "live" && otpChannel === "email_otp") {
      const isResend = otpSentDestination === destination;
      const endpoint = isResend ? "/api/v1/auth/otp/resend" : "/api/v1/auth/otp/send";
      try {
        const res = await fetch(buildLiveApiUrl(endpoint), {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            email: destination,
            flow: "login",
            consent_accepted: true,
            preferred_locale: locale,
          }),
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { detail?: string };
          if (res.status === 429) {
            setOtpCooldown(30);
          }
          setFeedback({
            tone: "error",
            title:
              res.status === 429
                ? "Please wait before resending"
                : res.status === 403
                  ? "Account access restricted"
                  : "Could not send code",
            detail: err.detail ?? "Email OTP dispatch failed.",
          });
          return;
        }
        const okBody = (await res.json().catch(() => ({}))) as { cooldown_seconds?: number };
        setOtpCooldown(Number(okBody.cooldown_seconds ?? 30));
        setOtpSentDestination(destination);
        setFeedback({
          tone: "success",
          title: "Verification code sent",
          detail: `Check ${destination} for your 6-digit verification code.`,
        });
        return;
      } catch {
        // Fallback to direct Supabase client below
      }
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    const { error } =
      otpChannel === "email_otp"
        ? await supabase.auth.signInWithOtp({ email: destination })
        : await supabase.auth.signInWithOtp({ phone: destination });

    if (error) {
      setFeedback({
        tone: "error",
        title: "Could not send code",
        detail: error.message,
      });
      return;
    }

    setOtpSentDestination(destination);
    setFeedback({
      tone: "success",
      title: "Verification code sent",
      detail: `Check ${destination} for your 6-digit verification code.`,
    });
  };

  const handleOtpSubmit = async (values: OtpFormValues) => {
    setFeedback(null);
    const serviceMode = getServiceMode();
    if (!supabaseLive && serviceMode === "mock") {
      setFeedback({
        tone: "info",
        title: "OTP Contract Validated (Preview Mode)",
        detail: `6-digit ${values.channel === "email_otp" ? "Email" : "Mobile"} OTP format verified locally for ${values.destination}. Live token verification connects in Stage F8.`,
      });
      return;
    }

    if (serviceMode === "live" && values.channel === "email_otp") {
      try {
        const res = await fetch(buildLiveApiUrl("/api/v1/auth/otp/verify"), {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            email: values.destination,
            token: values.code,
            verify_type: "email",
          }),
        });
        if (!res.ok) {
          setFeedback({
            tone: "error",
            title: "Invalid or expired verification code",
            detail: "Request a new 6-digit code and try again.",
          });
          return;
        }
        const data = (await res.json()) as {
          access_token?: string;
          refresh_token?: string;
          role?: "customer" | "advisor" | "admin" | "ops";
          available_roles?: Array<"customer" | "advisor" | "admin" | "ops">;
          default_redirect?: string;
        };
        if (data.access_token) {
          await persistBrowserLiveSessionTokens({
            accessToken: data.access_token,
            refreshToken: data.refresh_token,
          });
          setFeedback({
            tone: "success",
            title: "Verified & Signed In",
            detail: "Your one-time code was verified.",
          });
          await redirectByRole(data);
          return;
        }
      } catch {
        // Fall through to Supabase client
      }
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    const { data, error } =
      values.channel === "email_otp"
        ? await supabase.auth.verifyOtp({
            email: values.destination,
            token: values.code,
            type: "email",
          })
        : await supabase.auth.verifyOtp({
            phone: values.destination,
            token: values.code,
            type: "sms",
          });

    if (error) {
      setFeedback({
        tone: "error",
        title: "Invalid or expired verification code",
        detail: "Request a new 6-digit code and try again.",
      });
      return;
    }

    if (data.session?.access_token) {
      await persistBrowserLiveSessionTokens({
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
      });
    }
    setFeedback({
      tone: "success",
      title: "Verified & Signed In",
      detail: "Your one-time code was verified.",
    });
    await redirectByRole();
  };

  const handleGoogleSignIn = async () => {
    setFeedback(null);
    if (!supabaseLive) {
      setFeedback({
        tone: "info",
        title: "Google OAuth in Local Preview",
        detail:
          "Google OAuth is enabled in NaviSuRe's capability contract and triggers Supabase Auth when live project credentials are configured.",
      });
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    setOauthBusy(true);
    const callbackSuffix = nextPath ? `?next=${encodeURIComponent(nextPath)}` : "";
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo:
          typeof window !== "undefined"
            ? `${window.location.origin}/auth/callback${callbackSuffix}`
            : undefined,
      },
    });
    setOauthBusy(false);

    if (error) {
      setFeedback({
        tone: "error",
        title: "Google sign-in interrupted",
        detail: "Please try again or sign in with email.",
      });
    }
  };

  const switchOtpChannel = (channel: OtpActiveChannel) => {
    setOtpChannel(channel);
    setOtpSentDestination(null);
    setFeedback(null);
    otpForm.setValue("channel", channel);
    otpForm.clearErrors();
  };

  return (
    <Card
      data-testid="login-auth-card"
      className="w-full max-w-[440px] border-[#8E7977]/40 bg-[#F9F2EC]/93 backdrop-blur-md shadow-[0_26px_68px_-22px_rgba(48,12,26,0.34)] dark:border-border dark:bg-card/88 dark:shadow-[0_24px_60px_-24px_rgba(0,0,0,0.68)]"
    >
      <CardHeader className="space-y-2 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge tone={supabaseLive ? "success" : "accent"}>
            {supabaseLive ? "Live Auth Connected" : "Local Auth Preview"}
          </StatusBadge>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <LockKeyhole className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
            <span>SEC-001 · SEC-002</span>
          </span>
        </div>

        <h1 className="font-display text-2xl font-medium tracking-tight text-foreground sm:text-[1.75rem]">
          {m.auth.login.title}
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {m.auth.login.subtitle}
        </p>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Prominent Primary Social Sign-In Option (Google OAuth) */}
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={!capabilities.googleOAuth || oauthBusy}
          onClick={handleGoogleSignIn}
          data-testid="login-google-cta"
          className="w-full border-[#8E7977]/65 bg-surface/95 font-medium shadow-xs hover:border-primary/60 hover:bg-elevated dark:border-border-interactive dark:bg-surface dark:hover:border-accent/60"
        >
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.3-2.04 3l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.4-.18-2.06H12z"
            />
            <path
              fill="#34A853"
              d="M12 22c2.75 0 5.06-.91 6.75-2.46l-3.3-2.56c-.91.61-2.08.97-3.45.97-2.66 0-4.91-1.8-5.72-4.21H2.87v2.64C4.55 19.72 8 22 12 22z"
            />
            <path
              fill="#FBBC05"
              d="M6.28 13.74A5.95 5.95 0 0 1 5.97 12c0-.61.11-1.2.31-1.74V7.62H2.87A9.97 9.97 0 0 0 2 12c0 1.61.39 3.13 1.07 4.38l3.21-2.64z"
            />
            <path
              fill="#4285F4"
              d="M12 6.05c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 3.01 14.74 2 12 2 8 2 4.55 4.28 2.87 7.62l3.41 2.64C7.09 7.85 9.34 6.05 12 6.05z"
            />
          </svg>
          <span>{oauthBusy ? "Connecting to Google..." : m.auth.login.googleCta}</span>
        </Button>

        <div className="relative flex items-center py-0.5">
          <span className="h-px flex-1 bg-border" />
          <span className="px-2.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            or sign in with email
          </span>
          <span className="h-px flex-1 bg-border" />
        </div>

        {/* Segmented Auth Method Tabs */}
        <div
          role="tablist"
          aria-label="Sign-in method"
          className="grid grid-cols-2 rounded-lg border border-border-interactive bg-surface p-1"
        >
          <button
            type="button"
            role="tab"
            id="tab-password"
            aria-selected={modeTab === "password"}
            aria-controls="panel-password"
            onClick={() => {
              setModeTab("password");
              setFeedback(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              modeTab === "password"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {locale === "en" ? "Email & Password" : m.auth.login.passwordTab}
          </button>
          <button
            type="button"
            role="tab"
            id="tab-otp"
            aria-selected={modeTab === "otp"}
            aria-controls="panel-otp"
            onClick={() => {
              setModeTab("otp");
              setFeedback(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              modeTab === "otp"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {m.auth.login.otpTab}
          </button>
        </div>

        {/* Tab 1: Email & Password */}
        {modeTab === "password" ? (
          <form
            id="panel-password"
            role="tabpanel"
            aria-labelledby="tab-password"
            noValidate
            onSubmit={passwordForm.handleSubmit(handlePasswordSubmit)}
            className="space-y-3.5"
          >
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-xs font-medium text-foreground">
                {m.auth.login.emailLabel}
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="ananya.sharma@example.com"
                  aria-invalid={Boolean(passwordForm.formState.errors.email)}
                  aria-describedby={
                    passwordForm.formState.errors.email ? "login-email-error" : undefined
                  }
                  className="h-10 w-full rounded-lg border border-border-interactive bg-surface pr-3 pl-9 text-sm text-foreground placeholder:text-muted-foreground/75"
                  {...passwordForm.register("email")}
                />
              </div>
              {passwordForm.formState.errors.email ? (
                <p id="login-email-error" role="alert" className="text-xs text-[var(--nsr-error-text)]">
                  {passwordForm.formState.errors.email.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-foreground"
                >
                  {m.auth.login.passwordLabel}
                </label>
                <button
                  type="button"
                  onClick={() => setShowRecoveryHint((prev) => !prev)}
                  aria-expanded={showRecoveryHint}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline dark:text-accent"
                >
                  <HelpCircle className="h-3 w-3" aria-hidden="true" />
                  <span>{locale === "en" ? "Forgot password?" : m.auth.login.forgotLink}</span>
                </button>
              </div>
              <div className="relative">
                <LockKeyhole
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Minimum 8 characters"
                  aria-invalid={Boolean(passwordForm.formState.errors.password)}
                  aria-describedby={
                    passwordForm.formState.errors.password ? "login-password-error" : undefined
                  }
                  className="h-10 w-full rounded-lg border border-border-interactive bg-surface pr-10 pl-9 text-sm text-foreground placeholder:text-muted-foreground/75"
                  {...passwordForm.register("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {passwordForm.formState.errors.password ? (
                <p
                  id="login-password-error"
                  role="alert"
                  className="text-xs text-[var(--nsr-error-text)]"
                >
                  {passwordForm.formState.errors.password.message}
                </p>
              ) : null}
              {showRecoveryHint ? (
                <div className="rounded-lg border border-border bg-elevated px-3 py-2 text-xs text-muted-foreground space-y-1">
                  <p>
                    Password reset flows activate when Supabase email delivery is connected, or sign
                    in using the Verification Code tab.
                  </p>
                  <div className="flex flex-wrap gap-3 pt-0.5 font-semibold">
                    <Link
                      href="/forgot-password"
                      className="text-primary underline underline-offset-2 dark:text-accent"
                    >
                      Open Recovery Page →
                    </Link>
                    <Link
                      href="/verify-otp"
                      className="text-primary underline underline-offset-2 dark:text-accent"
                    >
                      Standalone OTP Verification →
                    </Link>
                  </div>
                </div>
              ) : null}
            </div>

            <Button
              type="submit"
              size="lg"
              disabled={passwordForm.formState.isSubmitting}
              className="w-full"
            >
              {passwordForm.formState.isSubmitting
                ? "..."
                : locale === "en"
                  ? "Sign In with Email"
                  : m.auth.login.submit}
            </Button>
          </form>
        ) : (
          /* Tab 2: Verification Code (Email OTP / Mobile OTP + Honest WhatsApp Gate) */
          <form
            id="panel-otp"
            role="tabpanel"
            aria-labelledby="tab-otp"
            noValidate
            onSubmit={otpForm.handleSubmit(handleOtpSubmit)}
            className="space-y-3.5"
          >
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-foreground">Delivery channel</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!capabilities.emailOtp}
                  onClick={() => switchOtpChannel("email_otp")}
                  aria-pressed={otpChannel === "email_otp"}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                    otpChannel === "email_otp"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border-interactive bg-surface text-foreground hover:bg-elevated"
                  }`}
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Email OTP</span>
                </button>
                <button
                  type="button"
                  disabled={!capabilities.mobileOtp}
                  onClick={() => switchOtpChannel("mobile_otp")}
                  aria-pressed={otpChannel === "mobile_otp"}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                    otpChannel === "mobile_otp"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border-interactive bg-surface text-foreground hover:bg-elevated"
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mobile OTP</span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="otp-destination" className="block text-xs font-medium text-foreground">
                {otpChannel === "email_otp" ? "Email address" : "Mobile number (+91)"}
              </label>
              <div className="flex gap-2">
                <input
                  id="otp-destination"
                  type={otpChannel === "email_otp" ? "email" : "tel"}
                  placeholder={otpChannel === "email_otp" ? "ananya@example.com" : "+91 98765 43210"}
                  aria-invalid={Boolean(otpForm.formState.errors.destination)}
                  className="h-10 min-w-0 flex-1 rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground/75"
                  {...otpForm.register("destination")}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  disabled={otpCooldown > 0}
                  onClick={handleRequestOtp}
                >
                  {otpCooldown > 0
                    ? `Resend (${otpCooldown}s)`
                    : otpSentDestination
                      ? "Resend"
                      : "Send Code"}
                </Button>
              </div>
              {otpForm.formState.errors.destination ? (
                <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
                  {otpForm.formState.errors.destination.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="otp-code" className="block text-xs font-medium text-foreground">
                6-digit verification code
              </label>
              <input
                id="otp-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                aria-invalid={Boolean(otpForm.formState.errors.code)}
                className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm tracking-[0.22em] text-foreground placeholder:tracking-normal placeholder:text-muted-foreground/75"
                {...otpForm.register("code")}
              />
              {otpForm.formState.errors.code ? (
                <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
                  {otpForm.formState.errors.code.message}
                </p>
              ) : null}
            </div>

            <Button
              type="submit"
              size="lg"
              disabled={otpForm.formState.isSubmitting}
              className="w-full"
            >
              Verify Code &amp; Sign In
            </Button>

            {/* Explicit unverified WhatsApp capability disclosure */}
            <div
              data-testid="whatsapp-otp-gate"
              className="flex items-start gap-2 rounded-lg border border-border bg-elevated px-3 py-2 text-xs text-muted-foreground"
            >
              <MessageSquareOff className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <div>
                <span className="font-medium text-foreground">WhatsApp OTP unavailable: </span>
                <span>{capabilities.whatsappOtp.reason}</span>
              </div>
            </div>
          </form>
        )}

        {/* Honest submission / capability status banner */}
        {feedback ? (
          <div
            role="status"
            aria-live="polite"
            className="space-y-2 rounded-lg border border-border-interactive bg-elevated p-3 text-xs"
          >
            <div className="flex items-start gap-2">
              {feedback.tone === "success" ? (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--nsr-success-text)]"
                  aria-hidden="true"
                />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent" aria-hidden="true" />
              )}
              <div className="space-y-1">
                <p className="font-semibold text-foreground">{feedback.title}</p>
                <p className="leading-relaxed text-muted-foreground">{feedback.detail}</p>
                {!supabaseLive ? (
                  <p className="pt-1">
                    <Link
                      href="/dashboard"
                      className="font-medium text-primary underline underline-offset-2 dark:text-accent"
                    >
                      Open Stage F0 Dashboard Preview
                    </Link>
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {/* Card Footer */}
        <div className="border-t border-border pt-3 text-center text-xs text-muted-foreground">
          <span>New to NaviSuRe? </span>
          <Link href="/register" className="font-semibold text-primary hover:underline dark:text-accent">
            {m.auth.login.registerLink}
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
