import { apiFetchJson, registerAccessTokenProvider } from "@navisure/api-client";
import type {
  AdvisorDirectoryEntry,
  AppointmentRecord,
  AuthProviderCapabilities,
  AuthSession,
  AvailabilitySlot,
  ConsentRecord,
  CustomerDiscoveryProfile,
  FinancialCalculationRun,
  FutureShieldScenarioInput,
  FutureShieldScenarioResult,
  InsuranceProduct,
  ModelHealthEntry,
  NotificationPreferences,
  PolicyLensDocumentAnalysis,
  RecommendationRun,
  VoiceProviderStatus,
} from "@navisure/shared-types";
import type { NaviSureServiceAdapter } from "@navisure/api-client";
import type { SupportedLocale } from "@navisure/shared-config";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  MOCK_CALCULATION_RUN,
  MOCK_CONSENTS,
  MOCK_DISCOVERY_PROFILE,
  MOCK_RECOMMENDATION_RUN,
} from "./mock-data";

const ACCESS_TOKEN_STORAGE_KEY = "navisure.live.access_token";
const REFRESH_TOKEN_STORAGE_KEY = "navisure.live.refresh_token";

export function getLiveApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:58000").trim();
}

export async function getBrowserAccessToken(): Promise<string | null> {
  if (typeof window === "undefined") {
    return null;
  }

  const supabase = createSupabaseBrowserClient();
  if (supabase) {
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token) {
        return data.session.access_token;
      }
    } catch {
      // Fallback to stored API token cleanly
    }
  }

  try {
    return window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export async function persistBrowserLiveSessionTokens(tokens: {
  accessToken: string;
  refreshToken?: string | null;
}): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, tokens.accessToken);
    if (tokens.refreshToken) {
      window.localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, tokens.refreshToken);
    }
  } catch {
    // Ignore restricted storage
  }

  const supabase = createSupabaseBrowserClient();
  if (supabase && tokens.accessToken && tokens.refreshToken) {
    try {
      await supabase.auth.setSession({
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
      });
    } catch {
      // Token stays cached cleanly for Bearer calls
    }
  }
}

export async function clearBrowserLiveSessionTokens(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore
  }
  const supabase = createSupabaseBrowserClient();
  if (supabase) {
    try {
      await supabase.auth.signOut();
    } catch {
      // Ignore
    }
  }
}

let tokenProviderRegistered = false;
export function ensureBrowserAuthTokenProviderRegistered(): void {
  if (typeof window !== "undefined" && !tokenProviderRegistered) {
    registerAccessTokenProvider(getBrowserAccessToken);
    tokenProviderRegistered = true;
  }
}

if (typeof window !== "undefined") {
  ensureBrowserAuthTokenProviderRegistered();
}

interface RawCapabilitiesResponse {
  email_password?: boolean;
  email_otp?: boolean;
  resend_email?: boolean;
  google_oauth?: boolean;
  google_calendar?: boolean;
  mobile_otp?: boolean;
  whatsapp_otp?: boolean | { enabled?: boolean; reason?: string };
  voice_calling_enabled?: boolean;
  auth?: {
    email_password?: boolean;
    email_otp?: boolean;
    google_oauth?: boolean;
    mobile_otp?: boolean;
    whatsapp_otp?: { enabled?: boolean; reason?: string };
  };
  voice_telephony?: {
    provider_configured?: boolean;
    inbound_supported?: boolean;
    outbound_supported?: boolean;
    compliance_verified?: boolean;
    status_message?: string;
  };
}

interface RawAuthMeResponse {
  user_id?: string;
  email?: string;
  full_name?: string;
  active_role?: AuthSession["role"];
  preferred_locale?: SupportedLocale;
  verified_methods?: AuthSession["verifiedMethods"];
  data_origin?: AuthSession["dataOrigin"];
}

export class LiveNaviSureServiceAdapter implements NaviSureServiceAdapter {
  readonly mode = "live" as const;

  private config() {
    ensureBrowserAuthTokenProviderRegistered();
    return { baseUrl: getLiveApiBaseUrl(), getAccessToken: getBrowserAccessToken };
  }

  async getAuthCapabilities(): Promise<AuthProviderCapabilities> {
    const raw = await apiFetchJson<RawCapabilitiesResponse>(this.config(), "/api/v1/auth/capabilities", {
      method: "GET",
    });
    const waObj = typeof raw.whatsapp_otp === "object" ? raw.whatsapp_otp : raw.auth?.whatsapp_otp;
    const waEnabled =
      typeof raw.whatsapp_otp === "boolean" ? raw.whatsapp_otp : Boolean(waObj?.enabled ?? false);
    return {
      emailPassword: Boolean(raw.email_password ?? raw.auth?.email_password ?? true),
      emailOtp: Boolean(raw.email_otp ?? raw.auth?.email_otp ?? true),
      googleOAuth: Boolean(raw.google_oauth ?? raw.auth?.google_oauth ?? false),
      mobileOtp: Boolean(raw.mobile_otp ?? raw.auth?.mobile_otp ?? false),
      whatsappOtp: {
        enabled: waEnabled,
        reason: waObj?.reason ?? "WhatsApp Business WABA verification required.",
      },
    };
  }

  async getCurrentSession(): Promise<AuthSession | null> {
    const token = await getBrowserAccessToken();
    if (!token) return null;
    try {
      const raw = await apiFetchJson<RawAuthMeResponse>(this.config(), "/api/v1/auth/me", {
        method: "GET",
      });
      if (!raw.user_id || !raw.active_role) return null;
      return {
        userId: raw.user_id,
        email: raw.email ?? "",
        fullName: raw.full_name ?? raw.email ?? "NaviSuRe Member",
        role: raw.active_role,
        preferredLocale: raw.preferred_locale ?? "en",
        verifiedMethods: raw.verified_methods ?? ["email_password"],
        dataOrigin: raw.data_origin ?? "live_verified",
      };
    } catch {
      return null;
    }
  }

  async listConsents(): Promise<ConsentRecord[]> {
    const token = await getBrowserAccessToken();
    if (!token) return MOCK_CONSENTS;
    const rows = await apiFetchJson<
      Array<{
        purpose: ConsentRecord["purpose"];
        granted: boolean;
        updated_at?: string;
        version?: string;
        explanation?: string;
      }>
    >(this.config(), "/api/v1/consents", { method: "GET" });
    return rows.map((row) => ({
      purpose: row.purpose,
      granted: Boolean(row.granted),
      updatedAt: row.updated_at ?? new Date().toISOString(),
      version: row.version ?? "1.0",
      explanation: row.explanation ?? "",
    }));
  }

  async getDiscoveryProfile(): Promise<CustomerDiscoveryProfile> {
    const token = await getBrowserAccessToken();
    if (!token) return MOCK_DISCOVERY_PROFILE;
    const raw = await apiFetchJson<{
      profile_id?: string;
      age_years?: number;
      date_of_birth?: string;
      occupation?: string;
      employment_status?: CustomerDiscoveryProfile["employmentStatus"];
      annual_income_inr?: number;
      monthly_income_inr?: number;
      monthly_household_expenses_inr?: number;
      monthly_personal_expenses_inr?: number;
      retirement_age?: number;
      preferred_policy_duration_years?: number;
      annual_premium_budget_inr?: number;
      tobacco_use?: boolean;
      dependents?: CustomerDiscoveryProfile["dependents"];
      assets?: CustomerDiscoveryProfile["assets"];
      liabilities?: CustomerDiscoveryProfile["liabilities"];
      goals?: CustomerDiscoveryProfile["goals"];
      existing_cover?: CustomerDiscoveryProfile["existingCovers"];
      existing_covers?: CustomerDiscoveryProfile["existingCovers"];
    }>(this.config(), "/api/v1/onboarding/profile", { method: "GET" });
    return {
      ...MOCK_DISCOVERY_PROFILE,
      profileId: raw.profile_id ?? MOCK_DISCOVERY_PROFILE.profileId,
      ageYears: raw.age_years ?? MOCK_DISCOVERY_PROFILE.ageYears,
      dateOfBirth: raw.date_of_birth,
      occupation: raw.occupation ?? MOCK_DISCOVERY_PROFILE.occupation,
      employmentStatus: raw.employment_status ?? MOCK_DISCOVERY_PROFILE.employmentStatus,
      annualIncomeInr: raw.annual_income_inr ?? MOCK_DISCOVERY_PROFILE.annualIncomeInr,
      monthlyIncomeInr: raw.monthly_income_inr ?? MOCK_DISCOVERY_PROFILE.monthlyIncomeInr,
      monthlyHouseholdExpensesInr:
        raw.monthly_household_expenses_inr ?? MOCK_DISCOVERY_PROFILE.monthlyHouseholdExpensesInr,
      monthlyPersonalExpensesInr:
        raw.monthly_personal_expenses_inr ?? MOCK_DISCOVERY_PROFILE.monthlyPersonalExpensesInr,
      retirementAge: raw.retirement_age ?? MOCK_DISCOVERY_PROFILE.retirementAge,
      preferredPolicyDurationYears:
        raw.preferred_policy_duration_years ?? MOCK_DISCOVERY_PROFILE.preferredPolicyDurationYears,
      annualPremiumBudgetInr:
        raw.annual_premium_budget_inr ?? MOCK_DISCOVERY_PROFILE.annualPremiumBudgetInr,
      tobaccoUse: Boolean(raw.tobacco_use),
      dependents: raw.dependents ?? [],
      assets: raw.assets ?? [],
      liabilities: raw.liabilities ?? [],
      goals: raw.goals ?? [],
      existingCovers: raw.existing_covers ?? raw.existing_cover ?? [],
      dataOrigin: "live_verified",
    };
  }

  async listCalculationRuns(): Promise<FinancialCalculationRun[]> {
    const token = await getBrowserAccessToken();
    if (!token) return [];
    const raw = await apiFetchJson<FinancialCalculationRun[]>(
      this.config(),
      "/api/v1/financial-engine/runs",
      { method: "GET" },
    );
    return Array.isArray(raw) ? raw : [];
  }

  async runFutureShieldScenario(
    input: FutureShieldScenarioInput,
  ): Promise<FutureShieldScenarioResult> {
    return apiFetchJson<FutureShieldScenarioResult>(this.config(), "/api/v1/future-shield/simulate", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  async listSyntheticProducts(): Promise<InsuranceProduct[]> {
    return apiFetchJson<InsuranceProduct[]>(this.config(), "/api/v1/products", { method: "GET" });
  }

  async getLatestRecommendationRun(): Promise<RecommendationRun> {
    const token = await getBrowserAccessToken();
    if (!token) return MOCK_RECOMMENDATION_RUN;
    return apiFetchJson<RecommendationRun>(this.config(), "/api/v1/recommendations/evaluate", {
      method: "POST",
      body: JSON.stringify({}),
    });
  }

  async listPolicyLensAnalyses(): Promise<PolicyLensDocumentAnalysis[]> {
    const token = await getBrowserAccessToken();
    if (!token) return [];
    return apiFetchJson<PolicyLensDocumentAnalysis[]>(this.config(), "/api/v1/policylens/analyses", {
      method: "GET",
    });
  }

  async getVoiceProviderStatus(): Promise<VoiceProviderStatus> {
    try {
      const raw = await apiFetchJson<RawCapabilitiesResponse>(this.config(), "/api/v1/auth/capabilities", {
        method: "GET",
      });
      const voiceEnabled = Boolean(
        raw.voice_calling_enabled ?? raw.voice_telephony?.compliance_verified ?? false,
      );
      return {
        providerConfigured: Boolean(raw.voice_telephony?.provider_configured ?? voiceEnabled),
        inboundSupported: Boolean(raw.voice_telephony?.inbound_supported ?? voiceEnabled),
        outboundSupported: Boolean(raw.voice_telephony?.outbound_supported ?? voiceEnabled),
        complianceVerified: voiceEnabled,
        statusMessage:
          raw.voice_telephony?.status_message ??
          "Live Indian PSTN Voice AI telephony remains locked until provider & TRAI/DLT verification completes.",
      };
    } catch {
      return {
        providerConfigured: false,
        inboundSupported: false,
        outboundSupported: false,
        complianceVerified: false,
        statusMessage:
          "Live Indian PSTN Voice AI telephony remains locked until provider & TRAI/DLT verification completes.",
      };
    }
  }

  async listSyntheticAdvisors(): Promise<AdvisorDirectoryEntry[]> {
    const rows = await apiFetchJson<
      Array<{
        advisor_id?: string;
        advisorId?: string;
        full_name?: string;
        fullName?: string;
        verification_stage?: AdvisorDirectoryEntry["verificationStatus"];
        verificationStatus?: AdvisorDirectoryEntry["verificationStatus"];
        specializations?: string[];
        languages?: SupportedLocale[];
        years_experience?: number;
        yearsExperience?: number;
        is_synthetic_fixture?: boolean;
        isSyntheticFixture?: boolean;
        data_origin?: AdvisorDirectoryEntry["dataOrigin"];
        dataOrigin?: AdvisorDirectoryEntry["dataOrigin"];
      }>
    >(this.config(), "/api/v1/advisors", { method: "GET" });
    return rows.map((r) => ({
      advisorId: r.advisorId ?? r.advisor_id ?? "",
      fullName: r.fullName ?? r.full_name ?? "NaviSuRe Advisor",
      verificationStatus: r.verificationStatus ?? r.verification_stage ?? "verified",
      specializations: r.specializations ?? [],
      languages: r.languages ?? ["en"],
      yearsExperience: r.yearsExperience ?? r.years_experience ?? 0,
      isSyntheticFixture: Boolean(r.isSyntheticFixture ?? r.is_synthetic_fixture ?? true),
      dataOrigin: r.dataOrigin ?? r.data_origin ?? "synthetic_demo",
    }));
  }

  async listAdvisorSlots(advisorId: string): Promise<AvailabilitySlot[]> {
    const rows = await apiFetchJson<
      Array<{
        slot_id?: string;
        slotId?: string;
        advisor_id?: string;
        advisorId?: string;
        starts_at?: string;
        startsAt?: string;
        ends_at?: string;
        endsAt?: string;
        is_booked?: boolean;
        isBooked?: boolean;
      }>
    >(this.config(), `/api/v1/advisors/${encodeURIComponent(advisorId)}/slots`, {
      method: "GET",
    });
    return rows.map((r) => ({
      slotId: r.slotId ?? r.slot_id ?? "",
      advisorId: r.advisorId ?? r.advisor_id ?? advisorId,
      startsAt: r.startsAt ?? r.starts_at ?? "",
      endsAt: r.endsAt ?? r.ends_at ?? "",
      isBooked: Boolean(r.isBooked ?? r.is_booked ?? false),
    }));
  }

  async bookAppointment(input: { advisorId: string; slotId: string }): Promise<AppointmentRecord> {
    return apiFetchJson<AppointmentRecord>(this.config(), "/api/v1/appointments/book", {
      method: "POST",
      body: JSON.stringify({
        advisor_id: input.advisorId,
        slot_id: input.slotId,
      }),
    });
  }

  async getNotificationPreferences(): Promise<NotificationPreferences> {
    const fallback: NotificationPreferences = {
      emailEnabled: true,
      inAppEnabled: true,
      smsFallbackEnabled: false,
      whatsappEnabled: false,
      whatsappProviderSupported: false,
      quietHoursStart: "21:00",
      quietHoursEnd: "08:00",
      maxPerWeek: 7,
      optedOutAll: false,
    };
    const token = await getBrowserAccessToken();
    if (!token) return fallback;
    try {
      const raw = await apiFetchJson<{ preferences?: Record<string, unknown> }>(
        this.config(),
        "/api/v1/notifications",
        { method: "GET" },
      );
      const p = raw.preferences ?? {};
      return {
        emailEnabled: Boolean(p.email_enabled ?? true),
        inAppEnabled: Boolean(p.in_app_enabled ?? true),
        smsFallbackEnabled: Boolean(p.sms_fallback_enabled ?? false),
        whatsappEnabled: Boolean(p.whatsapp_enabled ?? false),
        whatsappProviderSupported: Boolean(p.whatsapp_provider_supported ?? false),
        quietHoursStart: String(p.quiet_hours_start ?? "21:00"),
        quietHoursEnd: String(p.quiet_hours_end ?? "08:00"),
        maxPerWeek: Number(p.max_per_week ?? 7),
        optedOutAll: Boolean(p.opted_out_all ?? false),
      };
    } catch {
      return fallback;
    }
  }

  async listModelHealth(): Promise<ModelHealthEntry[]> {
    const rows = await apiFetchJson<
      Array<{
        model_id?: string;
        purpose?: string;
        deployment_status?: ModelHealthEntry["status"];
        license_name?: string;
        notes?: string;
      }>
    >(this.config(), "/api/v1/admin/models", { method: "GET" });
    return rows.map((r) => ({
      modelId: r.model_id ?? "",
      purpose: r.purpose ?? "",
      status: r.deployment_status ?? "not_deployed",
      notes: r.notes ?? (r.license_name ? `License: ${r.license_name}` : ""),
    }));
  }
}

export const liveServiceAdapter = new LiveNaviSureServiceAdapter();
export { MOCK_CALCULATION_RUN };
