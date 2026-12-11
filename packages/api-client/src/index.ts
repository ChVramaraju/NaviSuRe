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

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

export class ApiConflictError extends ApiClientError {
  constructor(message = "Requested resource or slot is no longer available") {
    super(message, 409, "CONFLICT");
    this.name = "ApiConflictError";
  }
}

export class ApiForbiddenError extends ApiClientError {
  constructor(message = "You do not have permission to perform this action") {
    super(message, 403, "FORBIDDEN");
    this.name = "ApiForbiddenError";
  }
}

export interface NaviSureServiceAdapter {
  readonly mode: "mock" | "live";
  getAuthCapabilities(): Promise<AuthProviderCapabilities>;
  getCurrentSession(): Promise<AuthSession | null>;
  listConsents(): Promise<ConsentRecord[]>;
  getDiscoveryProfile(): Promise<CustomerDiscoveryProfile>;
  listCalculationRuns(): Promise<FinancialCalculationRun[]>;
  runFutureShieldScenario(input: FutureShieldScenarioInput): Promise<FutureShieldScenarioResult>;
  listSyntheticProducts(): Promise<InsuranceProduct[]>;
  getLatestRecommendationRun(): Promise<RecommendationRun>;
  listPolicyLensAnalyses(): Promise<PolicyLensDocumentAnalysis[]>;
  getVoiceProviderStatus(): Promise<VoiceProviderStatus>;
  listSyntheticAdvisors(): Promise<AdvisorDirectoryEntry[]>;
  listAdvisorSlots(advisorId: string): Promise<AvailabilitySlot[]>;
  bookAppointment(input: { advisorId: string; slotId: string }): Promise<AppointmentRecord>;
  getNotificationPreferences(): Promise<NotificationPreferences>;
  listModelHealth(): Promise<ModelHealthEntry[]>;
}

export interface HttpClientConfig {
  baseUrl: string;
  getAccessToken?: () => Promise<string | null>;
}

export async function apiFetchJson<T>(
  config: HttpClientConfig,
  path: string,
  init?: RequestInit,
): Promise<T> {
  const token = config.getAccessToken ? await config.getAccessToken() : null;
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${config.baseUrl.replace(/\/$/, "")}${path}`, {
    ...init,
    headers,
  });

  if (response.status === 409) {
    throw new ApiConflictError();
  }
  if (response.status === 403) {
    throw new ApiForbiddenError();
  }
  if (!response.ok) {
    throw new ApiClientError(`API error (${response.status})`, response.status, "HTTP_ERROR");
  }
  return (await response.json()) as T;
}
