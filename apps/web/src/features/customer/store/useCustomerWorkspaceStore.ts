"use client";

import { create } from "zustand";
import type {
  AuthSession,
  ConsentPurpose,
  ConsentRecord,
  CustomerDiscoveryProfile,
  NotificationPreferences,
  VoiceProviderStatus,
} from "@navisure/shared-types";
import {
  MOCK_CONSENTS,
  MOCK_NOTIFICATION_PREFERENCES,
  MOCK_VOICE_STATUS,
} from "@/services/mock-data";
import {
  isConsentPurposeEnabledByCapability,
  reconcileConsentRecords,
  sanitizeConsentsForCapabilities,
  type AccountDeletionRequestInput,
  type CustomerAccountProfileInput,
} from "../model/customerSettingsSchemas";
import {
  buildCustomerPreviewExport,
  saveCustomerAccountPreview,
  saveCustomerConsents,
  submitAccountDeletionRequest,
  type AdapterOptions,
  type CustomerPreviewExportBundle,
} from "../services/customerWorkspaceAdapter";

export type MutationFeedbackStatus = "idle" | "saving" | "saved" | "error";

export interface WorkspaceCapabilities {
  voiceStatus: VoiceProviderStatus;
  notificationPreferences: NotificationPreferences;
}

const DEFAULT_ACCOUNT_PROFILE: CustomerAccountProfileInput = {
  fullName: "Aarav Sharma",
  cityAndLocation: "Bengaluru",
  occupation: "Software Engineer",
  employmentStatus: "salaried",
  retirementAge: 60,
  preferredPolicyDurationYears: 28,
};

const DEFAULT_CAPABILITIES: WorkspaceCapabilities = {
  voiceStatus: MOCK_VOICE_STATUS,
  notificationPreferences: MOCK_NOTIFICATION_PREFERENCES,
};

function createInitialConsents(capabilities: WorkspaceCapabilities): ConsentRecord[] {
  return sanitizeConsentsForCapabilities(
    reconcileConsentRecords(MOCK_CONSENTS, MOCK_CONSENTS),
    capabilities,
  );
}

interface CustomerWorkspaceState {
  accountProfile: CustomerAccountProfileInput;
  accountProfileOrigin: "synthetic_demo" | "local_preview_edited" | "live_verified";
  hydratedUserId: string | null;
  accountSaveStatus: MutationFeedbackStatus;
  accountSaveMessage: string | null;
  accountLastUpdatedAt: string | null;

  platformAcknowledged: boolean;
  consents: ConsentRecord[];
  capabilities: WorkspaceCapabilities;
  consentSaveStatus: MutationFeedbackStatus;
  consentSaveMessage: string | null;
  consentLastSavedAt: string | null;

  exportStatus: MutationFeedbackStatus;
  exportMessage: string | null;
  lastExportBundle: CustomerPreviewExportBundle | null;

  deletionStatus: MutationFeedbackStatus;
  deletionMode: "idle" | "local_preview_only" | "saved_live" | "failed";
  deletionMessage: string | null;
  deletionReferenceId: string | null;

  setCapabilities: (capabilities: WorkspaceCapabilities) => void;
  setPlatformAcknowledged: (acknowledged: boolean) => void;
  toggleConsentPurpose: (purpose: ConsentPurpose) => { changed: boolean; blockedReason?: string };
  saveAccountProfile: (
    nextProfile: CustomerAccountProfileInput,
    options?: AdapterOptions,
  ) => Promise<void>;
  saveConsents: (options?: AdapterOptions) => Promise<void>;
  generatePrivacyExport: (options?: AdapterOptions) => Promise<CustomerPreviewExportBundle | null>;
  requestAccountDeletion: (
    input: AccountDeletionRequestInput,
    options?: AdapterOptions,
  ) => Promise<void>;
  withdrawSimulatedDeletion: () => void;
  hydrateLiveSession: (params: {
    session: AuthSession;
    profile?: CustomerDiscoveryProfile | null;
    consents?: ConsentRecord[];
    capabilities?: WorkspaceCapabilities;
  }) => void;
  clearLiveSession: () => void;
  resetCustomerWorkspace: () => void;
}

export const useCustomerWorkspaceStore = create<CustomerWorkspaceState>((set, get) => ({
  accountProfile: { ...DEFAULT_ACCOUNT_PROFILE },
  accountProfileOrigin: "synthetic_demo",
  hydratedUserId: null,
  accountSaveStatus: "idle",
  accountSaveMessage: null,
  accountLastUpdatedAt: null,

  platformAcknowledged: false,
  capabilities: DEFAULT_CAPABILITIES,
  consents: createInitialConsents(DEFAULT_CAPABILITIES),
  consentSaveStatus: "idle",
  consentSaveMessage: null,
  consentLastSavedAt: null,

  exportStatus: "idle",
  exportMessage: null,
  lastExportBundle: null,

  deletionStatus: "idle",
  deletionMode: "idle",
  deletionMessage: null,
  deletionReferenceId: null,

  setCapabilities: (capabilities) =>
    set((state) => ({
      capabilities,
      consents: sanitizeConsentsForCapabilities(state.consents, capabilities),
    })),

  setPlatformAcknowledged: (acknowledged) =>
    set({
      platformAcknowledged: acknowledged,
      consentSaveStatus: "idle",
      consentSaveMessage: null,
    }),

  toggleConsentPurpose: (purpose) => {
    const current = get();
    const capability = isConsentPurposeEnabledByCapability(purpose, current.capabilities);
    if (!capability.allowed) {
      return { changed: false, blockedReason: capability.reason };
    }

    set((state) => ({
      consents: state.consents.map((item) =>
        item.purpose === purpose ? { ...item, granted: !item.granted } : item,
      ),
      consentSaveStatus: "idle",
      consentSaveMessage: null,
    }));
    return { changed: true };
  },

  saveAccountProfile: async (nextProfile, options) => {
    set({ accountSaveStatus: "saving", accountSaveMessage: null });
    const res = await saveCustomerAccountPreview(nextProfile, options);

    if (res.ok && res.data) {
      set({
        accountProfile: res.data,
        accountProfileOrigin:
          res.mode === "saved_live" ? "live_verified" : "local_preview_edited",
        accountSaveStatus: "saved",
        accountSaveMessage: res.message,
        accountLastUpdatedAt: res.updatedAt,
      });
      return;
    }

    set({
      accountSaveStatus: "error",
      accountSaveMessage: !res.ok ? res.message : "Unable to update profile.",
    });
  },

  saveConsents: async (options) => {
    const current = get();
    if (!current.platformAcknowledged) {
      set({
        consentSaveStatus: "error",
        consentSaveMessage:
          "Please accept the required platform & privacy acknowledgment before saving consent settings.",
      });
      return;
    }

    set({ consentSaveStatus: "saving", consentSaveMessage: null });
    const res = await saveCustomerConsents(
      {
        platformAcknowledged: current.platformAcknowledged,
        consents: current.consents,
        capabilities: current.capabilities,
      },
      options,
    );

    if (res.ok && res.data) {
      set({
        consents: res.data,
        consentSaveStatus: "saved",
        consentSaveMessage: res.message,
        consentLastSavedAt: res.updatedAt,
      });
      return;
    }

    set({
      consentSaveStatus: "error",
      consentSaveMessage: !res.ok ? res.message : "Unable to save consents.",
    });
  },

  generatePrivacyExport: async (options) => {
    const current = get();
    set({ exportStatus: "saving", exportMessage: null });

    const res = await buildCustomerPreviewExport(
      {
        accountProfile: current.accountProfile,
        platformAcknowledged: current.platformAcknowledged,
        consents: current.consents,
      },
      options,
    );

    if (res.ok && res.data) {
      set({
        exportStatus: "saved",
        exportMessage: res.message,
        lastExportBundle: res.data,
      });
      return res.data;
    }

    set({
      exportStatus: "error",
      exportMessage: !res.ok ? res.message : "Unable to export customer data.",
    });
    return null;
  },

  requestAccountDeletion: async (input, options) => {
    set({ deletionStatus: "saving", deletionMessage: null });

    const res = await submitAccountDeletionRequest(input, options);
    if (res.ok && res.data) {
      set({
        deletionStatus: "saved",
        deletionMode: res.mode,
        deletionMessage: res.message,
        deletionReferenceId: res.data.referenceId,
      });
      return;
    }

    set({
      deletionStatus: "error",
      deletionMode: "failed",
      deletionMessage: !res.ok ? res.message : "Account deletion request failed.",
    });
  },

  withdrawSimulatedDeletion: () =>
    set({
      deletionStatus: "idle",
      deletionMode: "idle",
      deletionMessage: null,
      deletionReferenceId: null,
    }),

  hydrateLiveSession: ({ session, profile, consents, capabilities }) =>
    set((state) => {
      const effectiveCapabilities = capabilities ?? state.capabilities;
      const sanitizedConsents =
        consents !== undefined
          ? sanitizeConsentsForCapabilities(consents, effectiveCapabilities)
          : state.hydratedUserId === session.userId
            ? state.consents
            : [];
      return {
        hydratedUserId: session.userId,
        accountProfile: {
          fullName: session.fullName,
          cityAndLocation: session.cityBand ?? "",
          occupation: profile?.occupation ?? "",
          employmentStatus: profile?.employmentStatus ?? "other",
          retirementAge: profile?.retirementAge ?? 60,
          preferredPolicyDurationYears: profile?.preferredPolicyDurationYears ?? 25,
        },
        accountProfileOrigin: "live_verified",
        platformAcknowledged: Boolean(session.platformPrivacyAcknowledged),
        capabilities: effectiveCapabilities,
        consents: sanitizedConsents,
        accountSaveStatus: "idle",
        accountSaveMessage: null,
      };
    }),

  clearLiveSession: () =>
    set({
      hydratedUserId: null,
      accountProfile: {
        fullName: "",
        cityAndLocation: "",
        occupation: "",
        employmentStatus: "other",
        retirementAge: 60,
        preferredPolicyDurationYears: 25,
      },
      accountProfileOrigin: "live_verified",
      accountSaveStatus: "idle",
      accountSaveMessage: null,
      accountLastUpdatedAt: null,
      platformAcknowledged: false,
      consents: [],
      consentSaveStatus: "idle",
      consentSaveMessage: null,
      consentLastSavedAt: null,
      exportStatus: "idle",
      exportMessage: null,
      lastExportBundle: null,
      deletionStatus: "idle",
      deletionMode: "idle",
      deletionMessage: null,
      deletionReferenceId: null,
    }),

  resetCustomerWorkspace: () =>
    set({
      hydratedUserId: null,
      accountProfile: { ...DEFAULT_ACCOUNT_PROFILE },
      accountProfileOrigin: "synthetic_demo",
      accountSaveStatus: "idle",
      accountSaveMessage: null,
      accountLastUpdatedAt: null,
      platformAcknowledged: false,
      capabilities: DEFAULT_CAPABILITIES,
      consents: createInitialConsents(DEFAULT_CAPABILITIES),
      consentSaveStatus: "idle",
      consentSaveMessage: null,
      consentLastSavedAt: null,
      exportStatus: "idle",
      exportMessage: null,
      lastExportBundle: null,
      deletionStatus: "idle",
      deletionMode: "idle",
      deletionMessage: null,
      deletionReferenceId: null,
    }),
}));
