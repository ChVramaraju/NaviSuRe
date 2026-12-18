import {
  ApiClientError,
  apiFetchJson,
  registerAccessTokenProvider,
  resolveApiEndpointUrl,
} from "@navisure/api-client";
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
} from "./mock-data";

const ACCESS_TOKEN_STORAGE_KEY = "navisure.live.access_token";
const REFRESH_TOKEN_STORAGE_KEY = "navisure.live.refresh_token";

export class AccountStatusBlockedError extends Error {
  constructor(message = "Your account is currently suspended or deactivated.") {
    super(message);
    this.name = "AccountStatusBlockedError";
  }
}

export function getLiveApiBaseUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").trim();
  if (configured) return configured;
  return process.env.NEXT_PUBLIC_APP_ENV === "production" ? "" : "http://127.0.0.1:58000/api/v1";
}

export function resolveConfiguredLiveApiBaseUrl(override?: string): string {
  if (override !== undefined) {
    return override.trim();
  }
  return getLiveApiBaseUrl();
}

export function buildLiveApiUrl(path: string): string {
  return resolveApiEndpointUrl(getLiveApiBaseUrl(), path);
}

export async function refreshBrowserLiveSession(): Promise<string | null> {
  if (typeof window === "undefined") return null;

  const supabase = createSupabaseBrowserClient();
  if (supabase) {
    try {
      const { data } = await supabase.auth.refreshSession();
      if (data.session?.access_token) {
        await persistBrowserLiveSessionTokens({
          accessToken: data.session.access_token,
          refreshToken: data.session.refresh_token,
        });
        return data.session.access_token;
      }
    } catch {
      // Fallback to direct API refresh below
    }
  }

  let refreshToken: string | null = null;
  try {
    refreshToken = window.localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
  if (!refreshToken) return null;

  try {
    const res = await fetch(buildLiveApiUrl("/api/v1/auth/refresh"), {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) {
      await clearBrowserLiveSessionTokens();
      return null;
    }
    const data = (await res.json()) as { access_token?: string; refresh_token?: string };
    if (data.access_token) {
      await persistBrowserLiveSessionTokens({
        accessToken: data.access_token,
        refreshToken: data.refresh_token ?? refreshToken,
      });
      return data.access_token;
    }
  } catch {
    // Ignore transient network errors
  }
  return null;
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
  const supabase = createSupabaseBrowserClient();
  if (supabase && tokens.accessToken && tokens.refreshToken) {
    try {
      await supabase.auth.setSession({
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
      });
      // Avoid duplicating refresh_token in localStorage when Supabase SSR session manages it
      try {
        window.localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
      } catch {
        // Ignore restricted storage
      }
      return;
    } catch {
      // Fall through to localStorage fallback only if Supabase setSession fails
    }
  }

  try {
    window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, tokens.accessToken);
    if (tokens.refreshToken) {
      window.localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, tokens.refreshToken);
    }
  } catch {
    // Ignore restricted storage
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
  role?: AuthSession["role"];
  active_role?: AuthSession["role"];
  available_roles?: Array<AuthSession["role"]>;
  advisor_verification_stage?: string | null;
  city_band?: string | null;
  preferred_locale?: SupportedLocale;
  verified_methods?: AuthSession["verifiedMethods"];
  platform_privacy_acknowledged?: boolean;
  has_customer_profile?: boolean;
  onboarding_completion_percent?: number | null;
  data_origin?: AuthSession["dataOrigin"];
  profile?: {
    email?: string;
    full_name?: string;
    city_band?: string | null;
    preferred_locale?: SupportedLocale;
    verified_methods?: AuthSession["verifiedMethods"];
    platform_privacy_acknowledged?: boolean;
    data_origin?: AuthSession["dataOrigin"];
  } | null;
}

export class LiveNaviSureServiceAdapter implements NaviSureServiceAdapter {
  readonly mode = "live" as const;
  private readonly tokenProvider: () => Promise<string | null>;
  private readonly timeoutMs?: number;

  constructor(options?: { getAccessToken?: () => Promise<string | null>; timeoutMs?: number }) {
    this.tokenProvider = options?.getAccessToken ?? getBrowserAccessToken;
    this.timeoutMs = options?.timeoutMs;
  }

  private config() {
    ensureBrowserAuthTokenProviderRegistered();
    return {
      baseUrl: getLiveApiBaseUrl(),
      getAccessToken: this.tokenProvider,
      timeoutMs: this.timeoutMs,
    };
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
    let token = await this.tokenProvider();
    if (!token) return null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const raw = await apiFetchJson<RawAuthMeResponse>(this.config(), "/api/v1/auth/me", {
          method: "GET",
          headers: { Authorization: `Bearer ${token}` },
        });
        const resolvedRole = raw.active_role ?? raw.role;
        if (!raw.user_id || !resolvedRole) return null;
        const email = raw.email ?? raw.profile?.email ?? "";
        const verifiedMethods =
          raw.verified_methods ?? raw.profile?.verified_methods ?? ["email_password"];
        const availableRoles = Array.isArray(raw.available_roles)
          ? raw.available_roles
          : [resolvedRole];
        return {
          userId: raw.user_id,
          email,
          fullName: raw.full_name ?? raw.profile?.full_name ?? (email || "NaviSuRe Member"),
          role: resolvedRole,
          availableRoles: availableRoles.includes(resolvedRole)
            ? availableRoles
            : [resolvedRole, ...availableRoles],
          advisorVerificationStage: raw.advisor_verification_stage ?? null,
          preferredLocale: raw.preferred_locale ?? raw.profile?.preferred_locale ?? "en",
          verifiedMethods: verifiedMethods.length > 0 ? verifiedMethods : ["email_password"],
          dataOrigin: raw.data_origin ?? raw.profile?.data_origin ?? "live_verified",
          cityBand: raw.city_band ?? raw.profile?.city_band ?? null,
          platformPrivacyAcknowledged: Boolean(
            raw.platform_privacy_acknowledged ?? raw.profile?.platform_privacy_acknowledged ?? false,
          ),
          hasCustomerProfile: Boolean(raw.has_customer_profile ?? false),
          onboardingCompletionPercent:
            typeof raw.onboarding_completion_percent === "number"
              ? raw.onboarding_completion_percent
              : null,
        };
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 403) {
          if (typeof window !== "undefined") {
            await clearBrowserLiveSessionTokens();
          }
          throw new AccountStatusBlockedError(err.message);
        }
        if (
          attempt === 0 &&
          typeof window !== "undefined" &&
          err instanceof ApiClientError &&
          err.status === 401
        ) {
          const refreshed = await refreshBrowserLiveSession();
          if (refreshed) {
            token = refreshed;
            continue;
          }
        }
        return null;
      }
    }
    return null;
  }

  async listConsents(): Promise<ConsentRecord[]> {
    const token = await this.tokenProvider();
    if (!token) return [];
    type RawConsentRow = {
      purpose: ConsentRecord["purpose"];
      granted: boolean;
      updated_at?: string | null;
      template_version?: string;
      version?: string;
      dpdp_summary?: string;
      explanation?: string;
    };
    const raw = await apiFetchJson<RawConsentRow[] | { consents?: RawConsentRow[] }>(
      this.config(),
      "/api/v1/consents",
      { method: "GET", headers: { Authorization: `Bearer ${token}` } },
    );
    const rows = Array.isArray(raw) ? raw : Array.isArray(raw?.consents) ? raw.consents : [];
    return rows.map((row) => ({
      purpose: row.purpose,
      granted: Boolean(row.granted),
      updatedAt: row.updated_at ?? "",
      version: row.template_version ?? row.version ?? "1.0",
      explanation: row.dpdp_summary ?? row.explanation ?? "",
    }));
  }

  async getDiscoveryProfile(): Promise<CustomerDiscoveryProfile | null> {
    const token = await this.tokenProvider();
    if (!token) return null;
    const raw = await apiFetchJson<{
      profile?: {
        profile_code?: string;
        profile_id?: string;
        age_years?: number | null;
        date_of_birth?: string | null;
        occupation?: string | null;
        employment_status?: CustomerDiscoveryProfile["employmentStatus"] | null;
        annual_income_inr?: number | string | null;
        monthly_income_inr?: number | string | null;
        monthly_household_expenses_inr?: number | string | null;
        monthly_expenses_inr?: number | string | null;
        monthly_personal_expenses_inr?: number | string | null;
        retirement_age?: number | null;
        preferred_policy_duration_years?: number | null;
        annual_premium_budget_inr?: number | string | null;
        tobacco_use?: boolean | null;
        completion_percent?: number | null;
        missing_fields?: string[] | null;
        updated_at?: string | null;
        dependents?: CustomerDiscoveryProfile["dependents"];
        assets?: CustomerDiscoveryProfile["assets"];
        liabilities?: CustomerDiscoveryProfile["liabilities"];
        goals?: CustomerDiscoveryProfile["goals"];
        existing_cover?: CustomerDiscoveryProfile["existingCovers"];
        existing_covers?: CustomerDiscoveryProfile["existingCovers"];
        snapshot_payload?: unknown;
      } | null;
    }>(this.config(), "/api/v1/onboarding/profile", {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    });
    const prof = raw.profile;
    if (!prof) {
      return null;
    }
    const annualIncome =
      prof.annual_income_inr !== null && prof.annual_income_inr !== undefined
        ? Number(prof.annual_income_inr)
        : 0;
    const monthlyIncome =
      prof.monthly_income_inr !== null && prof.monthly_income_inr !== undefined
        ? Number(prof.monthly_income_inr)
        : Math.round(annualIncome / 12);
    const householdExpenses =
      prof.monthly_household_expenses_inr !== null && prof.monthly_household_expenses_inr !== undefined
        ? Number(prof.monthly_household_expenses_inr)
        : prof.monthly_expenses_inr !== null && prof.monthly_expenses_inr !== undefined
          ? Number(prof.monthly_expenses_inr)
          : 0;
    return {
      profileId: prof.profile_code ?? prof.profile_id ?? "live-profile",
      ageYears: typeof prof.age_years === "number" ? prof.age_years : 0,
      dateOfBirth: prof.date_of_birth ?? undefined,
      occupation: prof.occupation ?? "",
      employmentStatus: prof.employment_status ?? "other",
      annualIncomeInr: annualIncome,
      monthlyIncomeInr: monthlyIncome,
      monthlyHouseholdExpensesInr: householdExpenses,
      monthlyPersonalExpensesInr:
        prof.monthly_personal_expenses_inr !== null && prof.monthly_personal_expenses_inr !== undefined
          ? Number(prof.monthly_personal_expenses_inr)
          : 0,
      retirementAge: typeof prof.retirement_age === "number" ? prof.retirement_age : 60,
      preferredPolicyDurationYears:
        typeof prof.preferred_policy_duration_years === "number"
          ? prof.preferred_policy_duration_years
          : 25,
      annualPremiumBudgetInr:
        prof.annual_premium_budget_inr !== null && prof.annual_premium_budget_inr !== undefined
          ? Number(prof.annual_premium_budget_inr)
          : 0,
      tobaccoUse: Boolean(prof.tobacco_use),
      dependents: prof.dependents ?? [],
      assets: prof.assets ?? [],
      liabilities: prof.liabilities ?? [],
      goals: prof.goals ?? [],
      existingCovers: prof.existing_covers ?? prof.existing_cover ?? [],
      completionPercent: typeof prof.completion_percent === "number" ? prof.completion_percent : 0,
      missingFields: Array.isArray(prof.missing_fields) ? prof.missing_fields : [],
      updatedAt: prof.updated_at ?? new Date().toISOString(),
      dataOrigin: "live_verified",
      onboardingRecordSnapshot: prof.snapshot_payload ?? undefined,
    };
  }

  async listCalculationRuns(): Promise<FinancialCalculationRun[]> {
    const token = await this.tokenProvider();
    if (!token) return [];
    try {
      const raw = await apiFetchJson<Array<Record<string, unknown>>>(
        this.config(),
        "/api/v1/financial-engine/runs",
        { method: "GET", headers: { Authorization: `Bearer ${token}` } },
      );
      if (!Array.isArray(raw)) return [];
      return raw.map((row) => {
        const assumptionsJson =
          row.assumptions_json && typeof row.assumptions_json === "object"
            ? (row.assumptions_json as Record<string, unknown>)
            : {};
        const rawAff = String(
          row.affordability_status ?? assumptionsJson.affordability_band ?? "budget_not_provided",
        );
        const aff: FinancialCalculationRun["affordabilityStatus"] =
          rawAff === "within_budget" ||
          rawAff === "stretched" ||
          rawAff === "exceeds_budget" ||
          rawAff === "budget_not_provided"
            ? rawAff
            : "budget_not_provided";
        const hlv = Number(row.hlv_recommended_cover_inr ?? row.hlv_cover_inr ?? 0);
        return {
          runId: String(row.id ?? row.run_code ?? "live-run"),
          profileSnapshotId: String(row.run_code ?? row.id ?? "live-snapshot"),
          hlvRecommendedCoverInr: hlv,
          needsApproachCoverInr: Number(row.needs_approach_cover_inr ?? 0),
          itemizedBreakdown: {
            incomeReplacementInr: Number(row.income_replacement_inr ?? hlv),
            liabilitiesToClearInr: Number(row.liabilities_to_clear_inr ?? 0),
            educationAndLongTermGoalsInr: Number(row.education_and_long_term_goals_inr ?? 0),
            eligibleLiquidAssetsOffsetInr: Number(row.eligible_liquid_assets_offset_inr ?? 0),
            existingLifeCoverOffsetInr: Number(row.existing_life_cover_offset_inr ?? 0),
          },
          netRequiredCoverInr: Number(row.net_required_cover_inr ?? 0),
          protectionGapInr: Number(row.protection_gap_inr ?? 0),
          recommendedTenureYears: Number(row.recommended_tenure_years ?? 25),
          estimatedAffordablePremiumInr: Number(row.estimated_affordable_premium_inr ?? 0),
          affordabilityStatus: aff,
          provenance: {
            engineVersion: String(row.engine_version ?? "navisure-fin-engine-2026.1"),
            computedBy:
              row.computed_by === "mock_deterministic_fixture"
                ? "mock_deterministic_fixture"
                : "python_deterministic_engine",
            computedAt: String(row.created_at ?? new Date().toISOString()),
            assumptions: {
              assumptionProfile: String(row.assumption_profile ?? "baseline"),
              illiquidRealEstateExcludedFromOffset: true,
              employerGroupCoverExcludedLongTermWarning: true,
            },
            missingInputs: Array.isArray(row.missing_inputs)
              ? (row.missing_inputs as string[])
              : [],
            limitations: Array.isArray(row.limitations) ? (row.limitations as string[]) : [],
            dataOrigin:
              row.data_origin === "synthetic_demo" || row.data_origin === "mock_adapter"
                ? row.data_origin
                : "live_verified",
          },
        };
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 403) {
        return [];
      }
      throw err;
    }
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
    const raw = await apiFetchJson<InsuranceProduct[] | { products?: InsuranceProduct[] }>(
      this.config(),
      "/api/v1/products",
      { method: "GET" },
    );
    if (Array.isArray(raw)) return raw;
    return Array.isArray(raw?.products) ? raw.products : [];
  }

  async getLatestRecommendationRun(): Promise<RecommendationRun | null> {
    const token = await this.tokenProvider();
    if (!token) return null;
    try {
      const payload = await apiFetchJson<{
        run?: {
          run_id?: string;
          run_code?: string;
          engine_version?: string;
          outcome_state?: RecommendationRun["outcomeState"];
          missing_information_reasons?: string[];
          created_at?: string | null;
          ranked_candidates?: Array<{
            product_code?: string;
            product_name?: string;
            insurer_name?: string;
            category?: InsuranceProduct["category"];
            rank_position?: number;
            suitability_summary?: string;
            why_recommended?: string[];
            exclusions_to_note?: string[];
            uncertainty_notices?: string[];
            is_synthetic_fixture?: boolean;
            data_origin?: RecommendationRun["dataOrigin"];
          }>;
        } | null;
      }>(this.config(), "/api/v1/recommendations/runs/latest", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
      });
      const raw = payload?.run;
      if (!raw) return null;
      const ranked = Array.isArray(raw.ranked_candidates) ? raw.ranked_candidates : [];
      return {
        runId: String(raw.run_id ?? raw.run_code ?? "live-rec"),
        outcomeState: raw.outcome_state ?? "insufficient_information",
        missingInformationReasons: Array.isArray(raw.missing_information_reasons)
          ? raw.missing_information_reasons
          : [],
        hardFilterAudit: [],
        recommendations: ranked.map((c, idx) => ({
          product: {
            productId: String(c.product_code ?? `prod-${idx}`),
            insurerName: String(c.insurer_name ?? "Verified Insurer"),
            productName: String(c.product_name ?? c.product_code ?? "Verified Plan"),
            category: c.category ?? "pure_term",
            minEntryAge: 18,
            maxEntryAge: 65,
            minSumAssuredInr: 0,
            maxSumAssuredInr: 0,
            minTenureYears: 5,
            maxTenureYears: 40,
            keyBenefits: c.why_recommended ?? [],
            keyExclusions: c.exclusions_to_note ?? [],
            limitations: c.uncertainty_notices ?? [],
            evidence: {
              publisher: String(c.insurer_name ?? "Verified Insurer"),
              sourceUrl: "https://navisure.local/catalog",
              documentTitle: String(c.product_name ?? "Verified Product Record"),
              productVersion: String(raw.engine_version ?? "live"),
              retrievalTimestamp: raw.created_at ?? new Date().toISOString(),
              checksum: String(raw.run_id ?? "live"),
              reviewStatus: "verified",
            },
            isSyntheticFixture: Boolean(c.is_synthetic_fixture),
            dataOrigin: c.data_origin ?? "live_verified",
          },
          rank: Number(c.rank_position ?? idx + 1),
          suitabilitySummary: String(c.suitability_summary ?? "Passed deterministic rules."),
          whyRecommended: c.why_recommended ?? [],
          exclusionsToNote: c.exclusions_to_note ?? [],
          uncertaintyNotices: c.uncertainty_notices ?? [],
        })),
        nonRecommendedSummary: [],
        createdAt: raw.created_at ?? new Date().toISOString(),
        dataOrigin: "live_verified",
      };
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        (err.status === 401 || err.status === 403 || err.status === 404 || err.status === 422)
      ) {
        return null;
      }
      throw err;
    }
  }

  async listPolicyLensAnalyses(): Promise<PolicyLensDocumentAnalysis[]> {
    const token = await this.tokenProvider();
    if (!token) return [];
    try {
      const rows = await apiFetchJson<PolicyLensDocumentAnalysis[]>(
        this.config(),
        "/api/v1/policylens/analyses",
        { method: "GET", headers: { Authorization: `Bearer ${token}` } },
      );
      return Array.isArray(rows) ? rows : [];
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 403) {
        return [];
      }
      throw err;
    }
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
    const token = await this.tokenProvider();
    if (!token) return fallback;
    try {
      const raw = await apiFetchJson<{ preferences?: Record<string, unknown> }>(
        this.config(),
        "/api/v1/notifications",
        { method: "GET", headers: { Authorization: `Bearer ${token}` } },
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

export function createLiveServiceAdapter(options?: {
  getAccessToken?: () => Promise<string | null>;
  timeoutMs?: number;
}): LiveNaviSureServiceAdapter {
  return new LiveNaviSureServiceAdapter(options);
}

export const liveServiceAdapter = new LiveNaviSureServiceAdapter();
export { MOCK_CALCULATION_RUN };
