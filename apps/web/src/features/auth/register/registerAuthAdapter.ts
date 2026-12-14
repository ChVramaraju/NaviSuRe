import { otpVerifySchema } from "@navisure/shared-schemas";
import type { AuthProviderCapabilities } from "@navisure/shared-types";
import { createSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { getLiveApiBaseUrl } from "@/services/live-adapter";
import { getNaviSureService, getServiceMode } from "@/services/service-provider";

export type RegistrationContactChannel = "email" | "mobile";

export type OtpRequestResult =
  | {
      ok: true;
      mode: "live_provider" | "local_preview";
      otpDispatched: boolean;
      cooldownSeconds: number;
      message: string;
    }
  | {
      ok: false;
      code:
        | "provider_unavailable"
        | "pre_consent_backend_required"
        | "delivery_failed"
        | "rate_limited";
      message: string;
      cooldownSeconds?: number;
    };

export type RegistrationCompletionResult =
  | {
      ok: true;
      mode: "live_provider" | "local_preview";
      accountCreated: boolean;
      completedAt: string;
      nextRoute: "/dashboard";
      message: string;
    }
  | {
      ok: false;
      code: "consent_required" | "provider_unavailable" | "provider_error";
      message: string;
    };

export type OtpVerifyResult =
  | {
      ok: true;
      mode: "live_provider";
      verifiedAt: string;
    }
  | {
      ok: false;
      code:
        | "invalid_format"
        | "invalid_otp"
        | "expired_otp"
        | "provider_not_configured"
        | "provider_unavailable"
        | "provider_error";
      message: string;
    };

export interface RegistrationOtpRequestInput {
  fullName: string;
  contactChannel: RegistrationContactChannel;
  destination: string;
}

export interface RegistrationOtpVerifyInput {
  contactChannel: RegistrationContactChannel;
  destination: string;
  code: string;
}

export interface RegistrationCompletionInput {
  fullName: string;
  contactChannel: RegistrationContactChannel;
  destination: string;
  password?: string;
  preferredLocale?: string;
  verificationMode: "live_provider" | "simulated_preview";
  consentAccepted: boolean;
}

function isChannelSupported(
  capabilities: AuthProviderCapabilities,
  channel: RegistrationContactChannel,
): boolean {
  return channel === "email"
    ? capabilities.emailPassword && capabilities.emailOtp
    : capabilities.mobileOtp;
}

export async function requestRegistrationVerification(
  input: RegistrationOtpRequestInput,
): Promise<OtpRequestResult> {
  let capabilities: AuthProviderCapabilities;
  try {
    capabilities = await getNaviSureService().getAuthCapabilities();
  } catch {
    return {
      ok: false,
      code: "delivery_failed",
      message: "Unable to reach authentication provider configuration. Please retry.",
    };
  }

  if (!isChannelSupported(capabilities, input.contactChannel)) {
    return {
      ok: false,
      code: "provider_unavailable",
      message: `${input.contactChannel === "email" ? "Email" : "Mobile"} OTP verification is currently disabled by provider configuration.`,
    };
  }

  if (!isSupabaseConfigured() || getServiceMode() === "mock") {
    return {
      ok: true,
      mode: "local_preview",
      otpDispatched: false,
      cooldownSeconds: 45,
      message:
        "Local Registration Preview is active (NEXT_PUBLIC_SERVICE_MODE=mock). No verification code was sent and no account was created.",
    };
  }

  /**
   * Lifecycle Audit Guard (Stage F3 Gate C/D):
   * Client-side `supabase.auth.signInWithOtp` defaults `shouldCreateUser` to `true`, which
   * inserts an `auth.users` row during Step 2 before OTP verification completes and before Step 3
   * Terms & Privacy consent is accepted. New-user pre-consent OTP verification must execute
   * through the Stage 2 `apps/api` ephemeral challenge service (never `shouldCreateUser: true`).
   */
  return {
    ok: false,
    code: "pre_consent_backend_required",
    message:
      "Pre-consent OTP verification requires the Stage 2 backend challenge service so no account is created prior to Terms & Privacy consent.",
  };
}

export async function verifyRegistrationOtp(
  input: RegistrationOtpVerifyInput,
): Promise<OtpVerifyResult> {
  const schemaChannel = input.contactChannel === "email" ? "email_otp" : "mobile_otp";
  const parsed = otpVerifySchema.safeParse({
    channel: schemaChannel,
    destination: input.destination,
    code: input.code,
  });

  if (!parsed.success) {
    return {
      ok: false,
      code: "invalid_format",
      message: parsed.error.issues[0]?.message ?? "Enter the 6-digit verification code.",
    };
  }

  let capabilities: AuthProviderCapabilities;
  try {
    capabilities = await getNaviSureService().getAuthCapabilities();
  } catch {
    return {
      ok: false,
      code: "provider_error",
      message: "Unable to check provider capabilities. Please try again.",
    };
  }

  if (!isChannelSupported(capabilities, input.contactChannel)) {
    return {
      ok: false,
      code: "provider_unavailable",
      message: "Selected verification channel is not enabled.",
    };
  }

  if (!isSupabaseConfigured() || getServiceMode() === "mock") {
    return {
      ok: false,
      code: "provider_not_configured",
      message:
        "Live OTP verification is unavailable in Local Preview (NEXT_PUBLIC_SERVICE_MODE=mock). Configure Supabase credentials for real verification, or inspect the simulated UI preview controls below.",
    };
  }

  return {
    ok: false,
    code: "provider_unavailable",
    message:
      "Pre-consent OTP verification requires the Stage 2 backend challenge endpoint so accounts are created only after explicit Step 3 consent.",
  };
}

export async function completeRegistrationWithConsent(
  input: RegistrationCompletionInput,
): Promise<RegistrationCompletionResult> {
  if (!input.consentAccepted) {
    return {
      ok: false,
      code: "consent_required",
      message:
        "Please accept the Terms of Service and Privacy Policy before completing registration.",
    };
  }

  if (
    input.verificationMode !== "live_provider" ||
    !isSupabaseConfigured() ||
    getServiceMode() === "mock"
  ) {
    return {
      ok: true,
      mode: "local_preview",
      accountCreated: false,
      completedAt: new Date().toISOString(),
      nextRoute: "/dashboard",
      message:
        "Simulated Registration Preview complete. No account, credential, or session was created because Local Preview (NEXT_PUBLIC_SERVICE_MODE=mock) is active.",
    };
  }

  if (
    getServiceMode() === "live" &&
    input.contactChannel === "email" &&
    (input.password || isSupabaseConfigured())
  ) {
    try {
      const supabase = createSupabaseBrowserClient();
      if (supabase && input.password) {
        const { data, error } = await supabase.auth.signUp({
          email: input.destination,
          password: input.password,
          options: {
            data: {
              full_name: input.fullName,
              preferred_locale: input.preferredLocale ?? "en",
            },
          },
        });
        if (error) {
          return {
            ok: false,
            code: "provider_error",
            message: error.message,
          };
        }
        if (data.session?.access_token) {
          await fetch(`${getLiveApiBaseUrl().replace(/\/+$/, "")}/api/v1/customer/consents`, {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${data.session.access_token}`,
            },
            body: JSON.stringify({
              consents: [
                { purpose: "financial_analysis", granted: true },
                { purpose: "email_notifications", granted: true },
              ],
            }),
          }).catch(() => undefined);
        }
        return {
          ok: true,
          mode: "live_provider",
          accountCreated: Boolean(data.user),
          completedAt: new Date().toISOString(),
          nextRoute: "/dashboard",
          message:
            "Consented account created via Supabase Auth. Check your email inbox to confirm verification.",
        };
      }

      const res = await fetch(`${getLiveApiBaseUrl().replace(/\/+$/, "")}/api/v1/auth/otp/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          email: input.destination,
          flow: "signup",
          consent_accepted: true,
          full_name: input.fullName,
          preferred_locale: input.preferredLocale ?? "en",
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { detail?: string };
        return {
          ok: false,
          code: "provider_error",
          message: err.detail ?? "Unable to dispatch post-consent registration OTP.",
        };
      }
      return {
        ok: true,
        mode: "live_provider",
        accountCreated: true,
        completedAt: new Date().toISOString(),
        nextRoute: "/dashboard",
        message:
          "Consent recorded and 6-digit verification code sent to your email. Verify via /verify-otp or your inbox to activate your session.",
      };
    } catch {
      return {
        ok: false,
        code: "provider_unavailable",
        message: "Live authentication service unreachable while finalizing consented registration.",
      };
    }
  }

  return {
    ok: false,
    code: "provider_unavailable",
    message:
      "Live account creation and consent persistence connect in Stage 2 / Stage F8 once the backend registration endpoint is active.",
  };
}
