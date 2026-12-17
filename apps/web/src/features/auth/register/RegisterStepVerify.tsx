"use client";

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Clock,
  Info,
  Mail,
  Phone,
  RefreshCw,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { OtpCodeInput, maskContactDestination } from "./OtpCodeInput";
import type { OtpRequestResult, RegistrationContactChannel } from "./registerAuthAdapter";

export interface RegisterStepVerifyProps {
  fullName: string;
  contactChannel: RegistrationContactChannel;
  destination: string;
  supabaseLive: boolean;
  initialRequest: OtpRequestResult | null;
  onResendOtp: () => Promise<OtpRequestResult>;
  onVerifyOtp: (code: string) => Promise<{
    ok: boolean;
    code?: string;
    message?: string;
  }>;
  onSimulateConsentStep: () => void;
  onBackToAccount: () => void;
}

type FeedbackState = {
  tone: "error" | "warning" | "info";
  title: string;
  detail: string;
} | null;

export function RegisterStepVerify({
  fullName,
  contactChannel,
  destination,
  supabaseLive,
  initialRequest,
  onResendOtp,
  onVerifyOtp,
  onSimulateConsentStep,
  onBackToAccount,
}: RegisterStepVerifyProps) {
  const [otpCode, setOtpCode] = useState("");
  const [cooldown, setCooldown] = useState<number>(() =>
    initialRequest?.ok ? initialRequest.cooldownSeconds : (initialRequest?.cooldownSeconds ?? 0),
  );
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState>(() => {
    if (!initialRequest) return null;
    if (!initialRequest.ok) {
      return {
        tone: "error",
        title:
          initialRequest.code === "pre_consent_backend_required"
            ? "Pre-consent verification unavailable"
            : initialRequest.code === "provider_unavailable"
              ? "Verification channel unavailable"
              : "Verification delivery failed",
        detail: initialRequest.message,
      };
    }
    return null;
  });

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const maskedDestination = maskContactDestination(contactChannel, destination);
  const ChannelIcon = contactChannel === "email" ? Mail : Phone;

  const handleVerifySubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isVerifying) return;
    setFeedback(null);
    setIsVerifying(true);
    try {
      const res = await onVerifyOtp(otpCode);
      if (!res.ok) {
        setFeedback({
          tone:
            res.code === "expired_otp" || res.code === "provider_not_configured"
              ? "warning"
              : "error",
          title:
            res.code === "expired_otp"
              ? "Verification code expired"
              : res.code === "invalid_otp"
                ? "Invalid verification code"
                : res.code === "provider_not_configured"
                  ? "Local Preview — Live Provider Required"
                  : "Verification could not be completed",
          detail: res.message ?? "Unable to verify code.",
        });
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || isResending) return;
    setIsResending(true);
    setFeedback(null);
    try {
      const res = await onResendOtp();
      if (res.ok) {
        setCooldown(res.cooldownSeconds);
        setOtpCode("");
        setFeedback({
          tone: "info",
          title: res.otpDispatched
            ? "New verification code dispatched"
            : "Local Preview — Resend Checked",
          detail: res.message,
        });
      } else {
        if (res.cooldownSeconds) setCooldown(res.cooldownSeconds);
        setFeedback({
          tone: "error",
          title: "Could not resend code",
          detail: res.message,
        });
      }
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Masked Destination Summary + Edit Action */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-elevated/80 px-3 py-2.5 text-xs">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-surface text-primary dark:text-accent">
            <ChannelIcon className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div>
            <p className="font-semibold text-foreground">
              {contactChannel === "email" ? "Email OTP" : "Mobile OTP"} · {maskedDestination}
            </p>
            <p className="text-[11px] text-muted-foreground">Account holder: {fullName}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onBackToAccount}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-surface dark:text-accent"
        >
          <ArrowLeft className="h-3 w-3" aria-hidden="true" />
          <span>Edit details</span>
        </button>
      </div>

      {/* Clear Provider Honesty / Explanation Banner */}
      <div
        data-testid="register-local-preview-notice"
        className="flex items-start gap-2 rounded-lg border border-border-interactive/50 bg-surface/85 px-3 py-2.5 text-xs"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent" aria-hidden="true" />
        <p className="leading-relaxed text-muted-foreground">
          {supabaseLive
            ? "Enter the 6-digit verification code sent to your selected contact to confirm ownership before consent."
            : "Local Registration Preview is active (NEXT_PUBLIC_SERVICE_MODE=mock). No verification code was sent and no account was created. Verification requires a configured auth provider."}
        </p>
      </div>

      {/* 6-Digit OTP Form */}
      <form noValidate onSubmit={handleVerifySubmit} className="space-y-3.5">
        <OtpCodeInput
          value={otpCode}
          onChange={(next) => {
            setOtpCode(next);
            if (feedback) setFeedback(null);
          }}
          disabled={isVerifying}
          hasError={Boolean(feedback && feedback.tone !== "info")}
          describedBy={feedback ? "register-otp-feedback" : undefined}
        />

        {/* Resend Countdown & Action */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {cooldown > 0
                ? `Resend available in ${cooldown}s`
                : "Ready to request a fresh code"}
            </span>
          </span>
          <button
            type="button"
            disabled={cooldown > 0 || isResending}
            onClick={handleResend}
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-50 dark:text-accent"
          >
            <RefreshCw className={`h-3 w-3 ${isResending ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>{isResending ? "Checking..." : "Resend code"}</span>
          </button>
        </div>

        <Button type="submit" size="lg" disabled={isVerifying} className="w-full">
          <span>{isVerifying ? "Verifying code..." : "Verify & Continue"}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </form>

      {/* Honest Feedback Alert Banner (Invalid, Expired, Provider Unavailable/Failed) */}
      {feedback ? (
        <div
          id="register-otp-feedback"
          role={feedback.tone === "info" ? "status" : "alert"}
          aria-live="polite"
          data-testid="register-otp-feedback"
          className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${
            feedback.tone === "error"
              ? "border-[var(--nsr-error-text)]/35 bg-[var(--nsr-error-bg)] text-[var(--nsr-error-text)]"
              : feedback.tone === "warning"
                ? "border-[var(--nsr-warning-text)]/35 bg-[var(--nsr-warning-bg)] text-[var(--nsr-warning-text)]"
                : "border-border-interactive bg-elevated text-foreground"
          }`}
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="font-semibold">{feedback.title}</p>
            <p className="leading-relaxed">{feedback.detail}</p>
          </div>
        </div>
      ) : null}

      {/* Explicitly Labeled Simulated Preview Controls (Only in Local Preview Mode) */}
      {!supabaseLive ? (
        <div
          data-testid="register-simulated-controls"
          className="space-y-2 rounded-xl border border-dashed border-border-interactive/60 bg-elevated/60 p-3 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <StatusBadge tone="warning">Simulated UI Preview Only</StatusBadge>
            <span className="text-[11px] text-muted-foreground">
              Not real provider verification
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() =>
                setFeedback({
                  tone: "error",
                  title: "Simulated: Invalid verification code",
                  detail:
                    "Simulated preview only — real code matching requires configured provider verification.",
                })
              }
              className="rounded-md border border-border-interactive bg-surface px-2 py-1 text-[11px] font-medium text-foreground hover:bg-elevated"
            >
              Simulate Invalid OTP
            </button>
            <button
              type="button"
              onClick={() =>
                setFeedback({
                  tone: "warning",
                  title: "Simulated: Verification code expired",
                  detail:
                    "Simulated preview only — request a new verification code when an OTP expires.",
                })
              }
              className="rounded-md border border-border-interactive bg-surface px-2 py-1 text-[11px] font-medium text-foreground hover:bg-elevated"
            >
              Simulate Expired OTP
            </button>
            <button
              type="button"
              onClick={() =>
                setFeedback({
                  tone: "error",
                  title: "Simulated: Provider delivery failure",
                  detail:
                    "Simulated preview only — downstream SMS or email provider failed to respond.",
                })
              }
              className="rounded-md border border-border-interactive bg-surface px-2 py-1 text-[11px] font-medium text-foreground hover:bg-elevated"
            >
              Simulate Provider Failure
            </button>
            <button
              type="button"
              onClick={onSimulateConsentStep}
              className="rounded-md border border-primary/50 bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary hover:bg-primary/15 dark:border-accent/50 dark:bg-accent/15 dark:text-accent"
            >
              Preview Consent Step (Simulated)
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
