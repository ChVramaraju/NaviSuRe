import { apiFetchJson } from "@navisure/api-client";
import { resolveConfiguredLiveApiBaseUrl } from "@/services/live-adapter";
import { getServiceMode } from "@/services/service-provider";
import type { ExtractionProvenanceRecord, SharedOnboardingRecord } from "../model/onboardingState";

export type OnboardingPersistenceResult =
  | {
      ok: true;
      persistenceStatus: "local_preview_only" | "saved_live";
      confirmedAt: string;
      referenceId: string;
      nextRoute: "/dashboard";
      message: string;
    }
  | {
      ok: false;
      persistenceStatus: "failed";
      message: string;
    };

export interface OnboardingSubmissionPayload {
  record: SharedOnboardingRecord;
  extractions: ExtractionProvenanceRecord[];
  confirmedAt: string;
}

export interface OnboardingPersistenceOptions {
  serviceMode?: "mock" | "live";
  liveApiBaseUrl?: string;
}

/**
 * Isolated Stage F4-D submission & persistence boundary.
 * In Local Preview (`mock`), records explicit in-session confirmation (`local_preview_only`)
 * without ever claiming PostgreSQL persistence or touching frozen backend tables.
 * In `live` mode without a verified Stage 2 discovery endpoint, fails safely with data preserved.
 */
export async function submitConfirmedOnboarding(
  payload: OnboardingSubmissionPayload,
  options?: OnboardingPersistenceOptions,
): Promise<OnboardingPersistenceResult> {
  const serviceMode = options?.serviceMode ?? getServiceMode();

  if (serviceMode === "mock") {
    return {
      ok: true,
      persistenceStatus: "local_preview_only",
      confirmedAt: payload.confirmedAt,
      referenceId: `local-preview-${payload.confirmedAt.replace(/[:.]/g, "-")}`,
      nextRoute: "/dashboard",
      message:
        "Onboarding review confirmed in this Local Preview session (MOCK MODE). No live database record was written; Stage 2 PostgreSQL persistence connects once backend endpoints are deployed.",
    };
  }

  const baseUrl = resolveConfiguredLiveApiBaseUrl(options?.liveApiBaseUrl);
  if (!baseUrl) {
    return {
      ok: false,
      persistenceStatus: "failed",
      message:
        "Live onboarding persistence endpoint is not configured yet (Stage 2 backend integration pending). Your reviewed onboarding answers remain intact in this session.",
    };
  }

  try {
    const response = await apiFetchJson<{ snapshotId?: string; savedAt?: string }>(
      { baseUrl },
      "/api/v1/discovery/profile/confirm",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );

    return {
      ok: true,
      persistenceStatus: "saved_live",
      confirmedAt: response.savedAt ?? payload.confirmedAt,
      referenceId: response.snapshotId ?? "live-confirmed",
      nextRoute: "/dashboard",
      message: "Your reviewed onboarding profile has been saved and confirmed.",
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Unable to reach discovery persistence service.";
    return {
      ok: false,
      persistenceStatus: "failed",
      message: `Live persistence failed (${detail}). All your onboarding answers stay preserved — please retry or continue editing.`,
    };
  }
}
