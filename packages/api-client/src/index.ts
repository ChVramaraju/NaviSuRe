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
  getDiscoveryProfile(): Promise<CustomerDiscoveryProfile | null>;
  listCalculationRuns(): Promise<FinancialCalculationRun[]>;
  runFutureShieldScenario(input: FutureShieldScenarioInput): Promise<FutureShieldScenarioResult>;
  listSyntheticProducts(): Promise<InsuranceProduct[]>;
  getLatestRecommendationRun(): Promise<RecommendationRun | null>;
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
  timeoutMs?: number;
}

let defaultAccessTokenProvider: (() => Promise<string | null>) | null = null;

export function registerAccessTokenProvider(
  provider: (() => Promise<string | null>) | null,
): void {
  defaultAccessTokenProvider = provider;
}

export function resolveApiEndpointUrl(baseUrl: string, path: string): string {
  const cleanBase = baseUrl.trim().replace(/\/+$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  if (cleanBase.endsWith("/api/v1") && cleanPath.startsWith("/api/v1/")) {
    return `${cleanBase}${cleanPath.slice("/api/v1".length)}`;
  }
  return `${cleanBase}${cleanPath}`;
}

export async function apiFetchJson<T>(
  config: HttpClientConfig,
  path: string,
  init?: RequestInit,
): Promise<T> {
  const tokenProvider = config.getAccessToken ?? defaultAccessTokenProvider;
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  const isFormDataBody = typeof FormData !== "undefined" && init?.body instanceof FormData;
  if (init?.body && !isFormDataBody && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (!headers.has("Authorization") && tokenProvider) {
    const token = await tokenProvider();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  const effectiveTimeoutMs = config.timeoutMs ?? 30_000;
  const signal =
    init?.signal ??
    (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" && effectiveTimeoutMs > 0
      ? AbortSignal.timeout(effectiveTimeoutMs)
      : undefined);

  let response: Response;
  try {
    response = await fetch(resolveApiEndpointUrl(config.baseUrl, path), {
      ...init,
      headers,
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      throw new ApiClientError(
        `Request timed out after ${effectiveTimeoutMs} ms`,
        504,
        "TIMEOUT",
      );
    }
    throw err;
  }

  if (!response.ok) {
    let serverDetail = "";
    try {
      const errJson = (await response.json()) as { detail?: unknown; message?: unknown };
      if (typeof errJson.detail === "string") {
        serverDetail = errJson.detail;
      } else if (typeof errJson.message === "string") {
        serverDetail = errJson.message;
      }
    } catch {
      // Ignore non-JSON error payloads cleanly
    }

    if (response.status === 409) {
      throw new ApiConflictError(
        serverDetail || "Requested resource or slot is no longer available",
      );
    }
    if (response.status === 403) {
      throw new ApiForbiddenError(
        serverDetail || "You do not have permission to perform this action",
      );
    }
    throw new ApiClientError(
      serverDetail || `API error (${response.status})`,
      response.status,
      response.status === 401 ? "UNAUTHORIZED" : "HTTP_ERROR",
    );
  }
  return (await response.json()) as T;
}
