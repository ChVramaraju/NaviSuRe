"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAppMessages } from "@/i18n/useAppMessages";
import { createSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { getServiceMode } from "@/services/service-provider";
import { normalizeMobileNumber, registerAccountStepSchema, evaluatePasswordRequirements, type RegisterAccountStepValues } from "./registerAccountSchema";
import {
  completeRegistrationWithConsent,
  requestRegistrationVerification,
  verifyRegistrationOtp,
  type OtpRequestResult,
  type RegistrationCompletionResult,
  type RegistrationContactChannel,
} from "./registerAuthAdapter";
import { RegisterStepConsent, type VerificationStatusMode } from "./RegisterStepConsent";
import { RegisterStepSuccess } from "./RegisterStepSuccess";
import { RegisterStepVerify } from "./RegisterStepVerify";

const STEP_LABELS = ["Account", "Verify", "Consent", "Ready"] as const;

interface RegistrationFlowState {
  currentStep: 1 | 2 | 3 | 4;
  accountDetailsValidated: {
    fullName: string;
    contactChannel: RegistrationContactChannel;
    destination: string;
    password: string;
  } | null;
  verificationRequested: boolean;
  verificationRequestResult: OtpRequestResult | null;
  verificationCompleted: boolean;
  verificationMode: VerificationStatusMode | null;
  verificationProof: string | null;
  consentAccepted: boolean;
  registrationCompleted: boolean;
  completionResult: Extract<RegistrationCompletionResult, { ok: true }> | null;
}

const INITIAL_FLOW_STATE: RegistrationFlowState = {
  currentStep: 1,
  accountDetailsValidated: null,
  verificationRequested: false,
  verificationRequestResult: null,
  verificationCompleted: false,
  verificationMode: null,
  verificationProof: null,
  consentAccepted: false,
  registrationCompleted: false,
  completionResult: null,
};

/**
 * Stage F3 Registration Card (Gates A–D):
 * Maintains explicit separated flow states:
 * 1. accountDetailsValidated
 * 2. verificationRequested -> verificationCompleted (or simulated_preview)
 * 3. consentAccepted (strictly unchecked by default)
 * 4. registrationCompleted + completionResult (never creates accounts before consent or in mock preview)
 */
export function RegisterCardShell() {
  const { locale, m } = useAppMessages();
  const stepLabels = [
    m.auth.register.stepAccount,
    m.auth.register.stepVerify,
    m.auth.register.stepConsent,
    m.auth.register.stepReady,
  ];
  const [showPassword, setShowPassword] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [oauthBusy, setOauthBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [completionError, setCompletionError] = useState<string | null>(null);
  const [flowState, setFlowState] = useState<RegistrationFlowState>(INITIAL_FLOW_STATE);
  const supabaseLive = getServiceMode() === "live" && isSupabaseConfigured();

  const handleGoogleRegistration = async () => {
    setSubmitError(null);
    if (!supabaseLive) {
      setSubmitError(
        "Google OAuth registration requires live Supabase credentials (NEXT_PUBLIC_SERVICE_MODE=live). Continue via the email registration steps below for Local Preview.",
      );
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setSubmitError("Authentication browser client is unavailable.");
      return;
    }
    setOauthBusy(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo:
          typeof window !== "undefined"
            ? `${window.location.origin}/auth/callback?next=/onboarding/consent`
            : undefined,
        queryParams: { prompt: "select_account" },
      },
    });
    setOauthBusy(false);
    if (error) {
      setSubmitError(error.message || "Google sign-up could not be initiated. Please retry.");
    }
  };

  const form = useForm<RegisterAccountStepValues>({
    resolver: zodResolver(registerAccountStepSchema),
    mode: "onTouched",
    defaultValues: {
      fullName: "",
      contactChannel: "email",
      email: "",
      mobile: "",
      password: "",
    },
  });

  const contactChannel = useWatch({ control: form.control, name: "contactChannel" });
  const passwordValue = useWatch({ control: form.control, name: "password" }) ?? "";
  const passwordReq = evaluatePasswordRequirements(passwordValue);

  const handleChannelChange = (nextChannel: RegistrationContactChannel) => {
    if (nextChannel === contactChannel) return;
    form.setValue("contactChannel", nextChannel, { shouldValidate: false });
    form.clearErrors(["email", "mobile"]);
    setSubmitError(null);
  };

  const handleAccountSubmit = async (values: RegisterAccountStepValues) => {
    if (isChecking) return;
    setIsChecking(true);
    setSubmitError(null);

    try {
      const destination =
        values.contactChannel === "email"
          ? values.email.trim()
          : normalizeMobileNumber(values.mobile);

      const reqResult = await requestRegistrationVerification({
        fullName: values.fullName.trim(),
        contactChannel: values.contactChannel,
        destination,
        preferredLocale: locale,
      });

      setFlowState({
        currentStep: 2,
        accountDetailsValidated: {
          fullName: values.fullName.trim(),
          contactChannel: values.contactChannel,
          destination,
          password: values.password,
        },
        verificationRequested: reqResult.ok ? reqResult.otpDispatched : false,
        verificationRequestResult: reqResult,
        verificationCompleted: false,
        verificationMode: null,
        verificationProof: null,
        consentAccepted: false,
        registrationCompleted: false,
        completionResult: null,
      });
    } catch {
      setSubmitError(
        "Unable to check authentication provider capabilities right now. Please try again.",
      );
    } finally {
      setIsChecking(false);
    }
  };

  const handleResendOtp = async (): Promise<OtpRequestResult> => {
    const account = flowState.accountDetailsValidated;
    if (!account) {
      return {
        ok: false,
        code: "delivery_failed",
        message: "Account details are missing. Return to Step 1 and retry.",
      };
    }
    const result = await requestRegistrationVerification({
      fullName: account.fullName,
      contactChannel: account.contactChannel,
      destination: account.destination,
      preferredLocale: locale,
    });
    setFlowState((prev) => ({
      ...prev,
      verificationRequested: result.ok ? result.otpDispatched : prev.verificationRequested,
      verificationRequestResult: result,
    }));
    return result;
  };

  const handleVerifyOtp = async (code: string) => {
    const account = flowState.accountDetailsValidated;
    if (!account) {
      return { ok: false, code: "provider_error", message: "Missing account details." };
    }
    const res = await verifyRegistrationOtp({
      contactChannel: account.contactChannel,
      destination: account.destination,
      code,
    });
    if (res.ok) {
      setFlowState((prev) => ({
        ...prev,
        currentStep: 3,
        verificationCompleted: true,
        verificationMode: "live_provider",
        verificationProof: res.verificationProof ?? null,
      }));
      return { ok: true };
    }
    return { ok: false, code: res.code, message: res.message };
  };

  const handleSimulateConsentStep = () => {
    setFlowState((prev) => ({
      ...prev,
      currentStep: 3,
      verificationCompleted: false,
      verificationMode: "simulated_preview",
      verificationProof: null,
      consentAccepted: false,
    }));
  };

  const handleBackToAccount = () => {
    setFlowState((prev) => ({
      ...prev,
      currentStep: 1,
      verificationCompleted: false,
      verificationMode: null,
      verificationProof: null,
      consentAccepted: false,
    }));
  };

  const handleBackToVerify = () => {
    setCompletionError(null);
    setFlowState((prev) => ({
      ...prev,
      currentStep: 2,
      consentAccepted: false,
      registrationCompleted: false,
      completionResult: null,
    }));
  };

  const handleAcceptConsent = async () => {
    const account = flowState.accountDetailsValidated;
    if (!account || isCompleting) return;
    setCompletionError(null);
    setIsCompleting(true);
    try {
      const result = await completeRegistrationWithConsent({
        fullName: account.fullName,
        contactChannel: account.contactChannel,
        destination: account.destination,
        password: account.password,
        preferredLocale: locale,
        verificationProof: flowState.verificationProof ?? undefined,
        verificationMode: flowState.verificationMode ?? "simulated_preview",
        consentAccepted: true,
      });
      if (!result.ok) {
        setCompletionError(result.message);
        return;
      }
      setFlowState((prev) => ({
        ...prev,
        currentStep: 4,
        consentAccepted: true,
        registrationCompleted: true,
        completionResult: result,
      }));
    } catch {
      setCompletionError("Unable to finalize registration right now. Please try again.");
    } finally {
      setIsCompleting(false);
    }
  };

  const handleRestartPreview = () => {
    setCompletionError(null);
    setSubmitError(null);
    form.reset({
      fullName: "",
      contactChannel: "email",
      email: "",
      mobile: "",
      password: "",
    });
    setFlowState(INITIAL_FLOW_STATE);
  };

  const fullNameError = form.formState.errors.fullName?.message;
  const contactError =
    contactChannel === "email"
      ? form.formState.errors.email?.message
      : form.formState.errors.mobile?.message;
  const passwordError = form.formState.errors.password?.message;
  const isSubmitting = form.formState.isSubmitting || isChecking;

  const headingByStep: Record<1 | 2 | 3 | 4, { title: string; subtitle: string }> = {
    1: {
      title: m.auth.register.title,
      subtitle: m.auth.register.subtitle,
    },
    2: {
      title:
        locale === "en"
          ? flowState.accountDetailsValidated?.contactChannel === "mobile"
            ? "Verify your mobile number"
            : "Verify your email address"
          : `${m.auth.register.stepVerify} · ${m.auth.login.emailLabel}`,
      subtitle:
        locale === "en"
          ? "Confirm control of your chosen contact method before reviewing consent and completing setup."
          : m.auth.register.subtitle,
    },
    3: {
      title: locale === "en" ? "Privacy & Terms consent" : m.auth.register.stepConsent,
      subtitle:
        locale === "en"
          ? "Review how NaviSuRe handles your account data and explicitly accept terms before finalizing registration."
          : m.auth.register.subtitle,
    },
    4: {
      title:
        locale === "en"
          ? flowState.completionResult?.accountCreated === true
            ? "Your NaviSuRe account is ready"
            : "Registration preview complete"
          : m.auth.register.stepReady,
      subtitle:
        locale === "en"
          ? flowState.completionResult?.accountCreated === true
            ? "Your contact verification and explicit consent are recorded. Proceed safely to your workspace."
            : "You have completed all four setup steps in Local Preview. Explore the workspace preview without creating a live account."
          : m.auth.register.subtitle,
    },
  };

  const activeCopy = headingByStep[flowState.currentStep];

  return (
    <Card
      data-testid="register-auth-card"
      className="w-full max-w-[460px] border-[#8E7977]/40 bg-[#F9F2EC]/93 backdrop-blur-md shadow-[0_26px_68px_-22px_rgba(48,12,26,0.34)] dark:border-border dark:bg-card/90 dark:shadow-[0_24px_60px_-24px_rgba(0,0,0,0.68)]"
    >
      <CardHeader className="space-y-3 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge tone={supabaseLive ? "success" : "accent"}>
            {supabaseLive ? "Live Auth Connected" : "Local Registration Preview"}
          </StatusBadge>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <LockKeyhole className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
            <span>SEC-001 · SEC-003</span>
          </span>
        </div>

        {/* Concise 4-Step Progress Hierarchy */}
        <nav aria-label="Registration steps" className="grid grid-cols-4 gap-1.5 pt-0.5">
          {stepLabels.map((step, index) => {
            const stepNum = index + 1;
            const isCurrent = stepNum === flowState.currentStep;
            const isCompleted = stepNum < flowState.currentStep;
            return (
              <div
                key={STEP_LABELS[index] ?? stepNum}
                aria-current={isCurrent ? "step" : undefined}
                className={`flex min-w-0 items-center justify-center rounded-lg border px-1 py-1.5 text-center text-[10px] font-medium leading-tight sm:px-2 sm:text-[11px] ${
                  isCurrent
                    ? "border-primary bg-primary text-primary-foreground shadow-xs"
                    : isCompleted
                      ? "border-border-interactive bg-elevated text-foreground"
                      : "border-border bg-surface text-muted-foreground"
                }`}
              >
                <span className="sr-only">Step {stepNum}: </span>
                <span className="truncate">
                  {stepNum}. {step}
                </span>
              </div>
            );
          })}
        </nav>

        <div className="space-y-1 pt-0.5">
          <h1 className="font-display text-2xl font-medium tracking-tight text-foreground sm:text-[1.75rem]">
            {activeCopy.title}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">{activeCopy.subtitle}</p>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {flowState.currentStep === 1 ? (
          <>
            {/* Prominent Google Registration CTA (Step 1) */}
            <div className="space-y-2.5">
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={oauthBusy}
                onClick={handleGoogleRegistration}
                data-testid="register-google-cta"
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
                <span>{oauthBusy ? "Connecting to Google..." : "Continue with Google"}</span>
              </Button>
              <p className="text-center text-[11px] text-muted-foreground">
                First-time Google users review Privacy &amp; Terms consent before advisory access.
              </p>
            </div>

            <div className="relative flex items-center py-0.5">
              <span className="h-px flex-1 bg-border" />
              <span className="px-2.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                or register with email
              </span>
              <span className="h-px flex-1 bg-border" />
            </div>

            <form
              noValidate
              onSubmit={form.handleSubmit(handleAccountSubmit)}
              className="space-y-3.5"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="register-full-name"
                  className="block text-xs font-medium text-foreground"
                >
                  Full name
                </label>
                <div className="relative">
                  <UserRound
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <input
                    id="register-full-name"
                    type="text"
                    autoComplete="name"
                    placeholder="Aarav Sharma"
                    aria-invalid={Boolean(fullNameError)}
                    aria-describedby={fullNameError ? "register-full-name-error" : undefined}
                    className="h-10 w-full rounded-lg border border-border-interactive bg-surface pr-3 pl-9 text-sm text-foreground placeholder:text-muted-foreground/75 transition-colors focus:border-primary"
                    {...form.register("fullName")}
                  />
                </div>
                {fullNameError ? (
                  <p
                    id="register-full-name-error"
                    role="alert"
                    className="text-xs text-[var(--nsr-error-text)]"
                  >
                    {fullNameError}
                  </p>
                ) : null}
              </div>

              <fieldset className="space-y-1.5">
                <legend className="block text-xs font-medium text-foreground">
                  Preferred registration contact
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={contactChannel === "email"}
                    onClick={() => handleChannelChange("email")}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      contactChannel === "email"
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border-interactive bg-surface text-foreground hover:bg-elevated"
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Email address</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={contactChannel === "mobile"}
                    onClick={() => handleChannelChange("mobile")}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      contactChannel === "mobile"
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border-interactive bg-surface text-foreground hover:bg-elevated"
                    }`}
                  >
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mobile number</span>
                  </button>
                </div>
              </fieldset>

              {contactChannel === "email" ? (
                <div className="space-y-1.5">
                  <label
                    htmlFor="register-contact-input"
                    className="block text-xs font-medium text-foreground"
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <input
                      id="register-contact-input"
                      key="contact-email"
                      type="email"
                      autoComplete="email"
                      placeholder="aarav.sharma@example.com"
                      aria-invalid={Boolean(contactError)}
                      aria-describedby={contactError ? "register-contact-error" : undefined}
                      className="h-10 w-full rounded-lg border border-border-interactive bg-surface pr-3 pl-9 text-sm text-foreground placeholder:text-muted-foreground/75 transition-colors focus:border-primary"
                      {...form.register("email")}
                    />
                  </div>
                  {contactError ? (
                    <p
                      id="register-contact-error"
                      role="alert"
                      className="text-xs text-[var(--nsr-error-text)]"
                    >
                      {contactError}
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label
                    htmlFor="register-contact-input"
                    className="block text-xs font-medium text-foreground"
                  >
                    Mobile number (+91)
                  </label>
                  <div className="relative">
                    <Phone
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <input
                      id="register-contact-input"
                      key="contact-mobile"
                      type="tel"
                      autoComplete="tel"
                      placeholder="+91 98765 43210"
                      aria-invalid={Boolean(contactError)}
                      aria-describedby={
                        contactError
                          ? "register-contact-error register-mobile-hint"
                          : "register-mobile-hint"
                      }
                      className="h-10 w-full rounded-lg border border-border-interactive bg-surface pr-3 pl-9 text-sm text-foreground placeholder:text-muted-foreground/75 transition-colors focus:border-primary"
                      {...form.register("mobile")}
                    />
                  </div>
                  <p id="register-mobile-hint" className="text-[11px] text-muted-foreground">
                    Include your country code (for example, +91 98765 43210).
                  </p>
                  {contactError ? (
                    <p
                      id="register-contact-error"
                      role="alert"
                      className="text-xs text-[var(--nsr-error-text)]"
                    >
                      {contactError}
                    </p>
                  ) : null}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="register-password"
                  className="block text-xs font-medium text-foreground"
                >
                  Create password
                </label>
                <div className="relative">
                  <LockKeyhole
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <input
                    id="register-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    aria-invalid={Boolean(passwordError)}
                    aria-describedby={
                      passwordError
                        ? "register-password-error register-password-req"
                        : "register-password-req"
                    }
                    className="h-10 w-full rounded-lg border border-border-interactive bg-surface pr-10 pl-9 text-sm text-foreground placeholder:text-muted-foreground/75 transition-colors focus:border-primary"
                    {...form.register("password")}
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

                <div
                  id="register-password-req"
                  data-testid="register-password-requirements"
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]"
                >
                  <span
                    className={`inline-flex items-center gap-1 ${
                      passwordReq.minLength
                        ? "font-medium text-[var(--nsr-success-text)]"
                        : "text-muted-foreground"
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>At least 8 characters (required)</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 ${
                      passwordReq.hasLetterAndNumber
                        ? "font-medium text-[var(--nsr-success-text)]"
                        : "text-muted-foreground"
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Letters &amp; numbers recommended</span>
                  </span>
                </div>

                {passwordError ? (
                  <p
                    id="register-password-error"
                    role="alert"
                    className="text-xs text-[var(--nsr-error-text)]"
                  >
                    {passwordError}
                  </p>
                ) : null}
              </div>

              <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
                <span>
                  {isSubmitting ? "Checking account details..." : "Continue to Verification"}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </form>

            {submitError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[var(--nsr-error-text)]/35 bg-[var(--nsr-error-bg)] px-3 py-2 text-xs text-[var(--nsr-error-text)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p className="leading-relaxed">{submitError}</p>
              </div>
            ) : (
              <div className="flex items-start gap-2 rounded-lg border border-border bg-elevated/85 px-3 py-2 text-xs text-muted-foreground">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent"
                  aria-hidden="true"
                />
                <p className="leading-relaxed">
                  <span className="font-semibold text-foreground">Guided Setup Flow: </span>
                  Step 1 validates account fields; Step 2 verifies contact ownership; Step 3 records
                  explicit consent before Step 4 activation.
                </p>
              </div>
            )}
          </>
        ) : flowState.currentStep === 2 && flowState.accountDetailsValidated ? (
          <RegisterStepVerify
            fullName={flowState.accountDetailsValidated.fullName}
            contactChannel={flowState.accountDetailsValidated.contactChannel}
            destination={flowState.accountDetailsValidated.destination}
            supabaseLive={supabaseLive}
            initialRequest={flowState.verificationRequestResult}
            onResendOtp={handleResendOtp}
            onVerifyOtp={handleVerifyOtp}
            onSimulateConsentStep={handleSimulateConsentStep}
            onBackToAccount={handleBackToAccount}
          />
        ) : flowState.currentStep === 3 ? (
          <RegisterStepConsent
            verificationMode={flowState.verificationMode ?? "simulated_preview"}
            consentAccepted={flowState.consentAccepted}
            isSubmitting={isCompleting}
            completionError={completionError}
            onBackToVerify={handleBackToVerify}
            onAcceptConsent={handleAcceptConsent}
          />
        ) : flowState.accountDetailsValidated && flowState.completionResult ? (
          <RegisterStepSuccess
            fullName={flowState.accountDetailsValidated.fullName}
            contactChannel={flowState.accountDetailsValidated.contactChannel}
            destination={flowState.accountDetailsValidated.destination}
            verificationMode={flowState.verificationMode ?? "simulated_preview"}
            completionResult={flowState.completionResult}
            onRestartPreview={handleRestartPreview}
          />
        ) : null}

        <div className="border-t border-border pt-3 text-center text-xs text-muted-foreground">
          <span>Already have a NaviSuRe account? </span>
          <Link href="/login" className="font-semibold text-primary hover:underline dark:text-accent">
            {m.auth.register.signInLink}
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
