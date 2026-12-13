import { apiFetchJson } from "@navisure/api-client";
import type {
  ConsentRecord,
  NotificationPreferences,
  VoiceProviderStatus,
} from "@navisure/shared-types";
import { getServiceMode } from "@/services/service-provider";
import {
  sanitizeConsentsForCapabilities,
  type AccountDeletionRequestInput,
  type CustomerAccountProfileInput,
} from "../model/customerSettingsSchemas";

export type CustomerMutationResult<T = undefined> =
  | {
      ok: true;
      mode: "local_preview_only" | "saved_live";
      updatedAt: string;
      message: string;
      data?: T;
    }
  | {
      ok: false;
      mode: "failed";
      message: string;
    };

export interface CustomerPreviewExportBundle {
  exportedAt: string;
  dataOrigin: "local_preview_only";
  disclaimer: string;
  accountProfile: CustomerAccountProfileInput;
  platformAcknowledged: boolean;
  consents: ConsentRecord[];
}

export interface AdapterOptions {
  serviceMode?: "mock" | "live";
  liveApiBaseUrl?: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

export async function saveCustomerAccountPreview(
  profile: CustomerAccountProfileInput,
  options?: AdapterOptions,
): Promise<CustomerMutationResult<CustomerAccountProfileInput>> {
  const mode = options?.serviceMode ?? getServiceMode();
  const updatedAt = nowIso();

  if (mode === "mock") {
    return {
      ok: true,
      mode: "local_preview_only",
      updatedAt,
      data: profile,
      message:
        "Account details updated in this Local Preview session only. No database record or identity credential was modified.",
    };
  }

  const baseUrl = (options?.liveApiBaseUrl ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "").trim();
  if (!baseUrl) {
    return {
      ok: false,
      mode: "failed",
      message:
        "Live account profile persistence endpoint is not available yet (Stage 2 backend integration pending). Your entered values remain preserved in this session.",
    };
  }

  try {
    await apiFetchJson({ baseUrl }, "/api/v1/customer/profile", {
      method: "PUT",
      body: JSON.stringify(profile),
    });
    return {
      ok: true,
      mode: "saved_live",
      updatedAt,
      data: profile,
      message: "Account details saved.",
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Request failed.";
    return {
      ok: false,
      mode: "failed",
      message: `Unable to save live profile (${detail}). Local session inputs stay intact so you can retry.`,
    };
  }
}

export async function saveCustomerConsents(
  payload: {
    platformAcknowledged: boolean;
    consents: ConsentRecord[];
    capabilities: {
      voiceStatus: VoiceProviderStatus;
      notificationPreferences: NotificationPreferences;
    };
  },
  options?: AdapterOptions,
): Promise<CustomerMutationResult<ConsentRecord[]>> {
  const mode = options?.serviceMode ?? getServiceMode();
  const updatedAt = nowIso();

  const sanitized = sanitizeConsentsForCapabilities(payload.consents, payload.capabilities).map(
    (entry) => ({
      ...entry,
      updatedAt,
    }),
  );

  if (mode === "mock") {
    return {
      ok: true,
      mode: "local_preview_only",
      updatedAt,
      data: sanitized,
      message:
        "Consent preferences recorded for this Local Preview session only. Server-side consent audit logging connects in Stage 2.",
    };
  }

  const baseUrl = (options?.liveApiBaseUrl ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "").trim();
  if (!baseUrl) {
    return {
      ok: false,
      mode: "failed",
      message:
        "Live consent service endpoint is not available yet (Stage 2 backend integration pending). Your consent selections remain preserved locally for review.",
    };
  }

  try {
    await apiFetchJson({ baseUrl }, "/api/v1/customer/consents", {
      method: "PUT",
      body: JSON.stringify({
        platformAcknowledged: payload.platformAcknowledged,
        consents: sanitized,
      }),
    });
    return {
      ok: true,
      mode: "saved_live",
      updatedAt,
      data: sanitized,
      message: "Your consent preferences have been saved.",
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Request failed.";
    return {
      ok: false,
      mode: "failed",
      message: `Live consent update failed (${detail}). Your selections remain unchanged so you can retry.`,
    };
  }
}

export async function buildCustomerPreviewExport(
  snapshot: {
    accountProfile: CustomerAccountProfileInput;
    platformAcknowledged: boolean;
    consents: ConsentRecord[];
  },
  options?: AdapterOptions,
): Promise<CustomerMutationResult<CustomerPreviewExportBundle>> {
  const mode = options?.serviceMode ?? getServiceMode();
  const exportedAt = nowIso();

  if (mode === "mock") {
    const bundle: CustomerPreviewExportBundle = {
      exportedAt,
      dataOrigin: "local_preview_only",
      disclaimer:
        "Transparent Local Preview JSON snapshot only. Not a live server database export or audited regulatory archive.",
      accountProfile: snapshot.accountProfile,
      platformAcknowledged: snapshot.platformAcknowledged,
      consents: snapshot.consents,
    };

    return {
      ok: true,
      mode: "local_preview_only",
      updatedAt: exportedAt,
      data: bundle,
      message:
        "Generated Local Preview JSON snapshot only (browser session data — no live server database export occurred).",
    };
  }

  const baseUrl = (options?.liveApiBaseUrl ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "").trim();
  if (!baseUrl) {
    return {
      ok: false,
      mode: "failed",
      message:
        "Live customer data export endpoint is not configured yet (Stage 2 backend integration pending).",
    };
  }

  try {
    const remote = await apiFetchJson<CustomerPreviewExportBundle>(
      { baseUrl },
      "/api/v1/customer/privacy/export",
      { method: "POST" },
    );
    return {
      ok: true,
      mode: "saved_live",
      updatedAt: exportedAt,
      data: remote,
      message: "Customer data export generated from live service.",
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Export failed.";
    return {
      ok: false,
      mode: "failed",
      message: `Live data export failed (${detail}). Please retry once backend connectivity is available.`,
    };
  }
}

export async function submitAccountDeletionRequest(
  input: AccountDeletionRequestInput,
  options?: AdapterOptions,
): Promise<CustomerMutationResult<{ referenceId: string }>> {
  const mode = options?.serviceMode ?? getServiceMode();
  const updatedAt = nowIso();

  if (mode === "mock") {
    return {
      ok: true,
      mode: "local_preview_only",
      updatedAt,
      data: { referenceId: `preview-del-${updatedAt.replace(/[:.]/g, "-")}` },
      message:
        "Account deletion request simulated in Local Preview only. No real authentication account or database record was deleted.",
    };
  }

  const baseUrl = (options?.liveApiBaseUrl ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "").trim();
  if (!baseUrl) {
    return {
      ok: false,
      mode: "failed",
      message:
        "Live account deletion endpoint is not available yet (Stage 2 backend integration pending). No deletion was executed.",
    };
  }

  try {
    const res = await apiFetchJson<{ referenceId?: string }>(
      { baseUrl },
      "/api/v1/customer/privacy/deletion-request",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
    return {
      ok: true,
      mode: "saved_live",
      updatedAt,
      data: { referenceId: res.referenceId ?? "del-submitted" },
      message: "Account deletion request queued.",
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Deletion request failed.";
    return {
      ok: false,
      mode: "failed",
      message: `Live account deletion request failed (${detail}). You may retry safely.`,
    };
  }
}
