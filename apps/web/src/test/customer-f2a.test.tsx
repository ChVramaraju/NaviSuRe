import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  accountDeletionRequestSchema,
  CONSENT_CATALOG_ITEMS,
  CONSENT_PLATFORM_BASELINES,
  consentSubmissionSchema,
  customerAccountProfileSchema,
  isConsentPurposeEnabledByCapability,
  reconcileConsentRecords,
  sanitizeConsentsForCapabilities,
} from "@/features/customer/model/customerSettingsSchemas";
import { CustomerWorkspaceNav } from "@/features/customer/components/CustomerWorkspaceNav";
import { useCustomerWorkspaceStore } from "@/features/customer/store/useCustomerWorkspaceStore";
import { MOCK_CONSENTS, MOCK_NOTIFICATION_PREFERENCES, MOCK_VOICE_STATUS } from "@/services/mock-data";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useCustomerWorkspaceStore.getState().resetCustomerWorkspace();
});

describe("Stage F2-A Customer Contracts, Consent Separation, Privacy Adapter & Sub-Nav", () => {
  it("exposes all 8 ConsentPurpose values and separates required acknowledgment from optional & capability-gated consents", () => {
    expect(MOCK_CONSENTS).toHaveLength(8);
    const mockPurposes = new Set(MOCK_CONSENTS.map((c) => c.purpose));
    const catalogPurposes = new Set(CONSENT_CATALOG_ITEMS.map((c) => c.purpose));
    expect(catalogPurposes).toEqual(mockPurposes);
    expect(CONSENT_PLATFORM_BASELINES).toHaveLength(2);
    expect(MOCK_CONSENTS.find((c) => c.purpose === "insurance_suitability_matching")?.granted).toBe(
      false,
    );
    expect(MOCK_CONSENTS.find((c) => c.purpose === "policy_document_intelligence")?.granted).toBe(
      false,
    );

    // Voice & WhatsApp must remain disabled whenever providers are unverified
    const voiceCap = isConsentPurposeEnabledByCapability("voice_calling", {
      voiceStatus: MOCK_VOICE_STATUS,
      notificationPreferences: MOCK_NOTIFICATION_PREFERENCES,
    });
    expect(voiceCap.allowed).toBe(false);

    const whatsappCap = isConsentPurposeEnabledByCapability("whatsapp_notifications", {
      voiceStatus: MOCK_VOICE_STATUS,
      notificationPreferences: MOCK_NOTIFICATION_PREFERENCES,
    });
    expect(whatsappCap.allowed).toBe(false);

    const sanitized = sanitizeConsentsForCapabilities(
      MOCK_CONSENTS.map((item) => ({ ...item, granted: true })),
      {
        voiceStatus: MOCK_VOICE_STATUS,
        notificationPreferences: MOCK_NOTIFICATION_PREFERENCES,
      },
    );
    expect(sanitized.find((c) => c.purpose === "voice_calling")?.granted).toBe(false);
    expect(sanitized.find((c) => c.purpose === "whatsapp_notifications")?.granted).toBe(false);
    expect(sanitized.find((c) => c.purpose === "financial_analysis")?.granted).toBe(true);
  });

  it("validates account profile bounds, consent acknowledgment, and account deletion phrase", () => {
    expect(
      customerAccountProfileSchema.safeParse({
        fullName: "Aarav Sharma",
        cityAndLocation: "Bengaluru",
        occupation: "Engineer",
        employmentStatus: "salaried",
        retirementAge: 60,
        preferredPolicyDurationYears: 25,
      }).success,
    ).toBe(true);

    expect(
      customerAccountProfileSchema.safeParse({
        fullName: "A",
        cityAndLocation: "Bengaluru",
        occupation: "Engineer",
        employmentStatus: "salaried",
        retirementAge: 25,
        preferredPolicyDurationYears: 2,
      }).success,
    ).toBe(false);

    expect(consentSubmissionSchema.safeParse({ platformAcknowledged: false }).success).toBe(false);
    expect(
      accountDeletionRequestSchema.safeParse({
        confirmationPhrase: "delete",
        reason: "Privacy preference",
        acknowledgedConsequences: true,
      }).success,
    ).toBe(false);
    expect(
      accountDeletionRequestSchema.safeParse({
        confirmationPhrase: "DELETE MY ACCOUNT",
        reason: "Privacy preference",
        acknowledgedConsequences: true,
      }).success,
    ).toBe(true);
  });

  it("enforces store consent capability blocks, honest Local Preview saves/exports/deletion, and safe live failures", async () => {
    const store = useCustomerWorkspaceStore.getState();

    // Blocked toggle for unavailable voice/WhatsApp providers
    expect(store.toggleConsentPurpose("voice_calling").changed).toBe(false);
    expect(store.toggleConsentPurpose("whatsapp_notifications").changed).toBe(false);
    expect(store.toggleConsentPurpose("sms_notifications").changed).toBe(true);

    // Must require platform acknowledgment before saving consents
    await store.saveConsents({ serviceMode: "mock" });
    expect(useCustomerWorkspaceStore.getState().consentSaveStatus).toBe("error");

    store.setPlatformAcknowledged(true);
    await store.saveConsents({ serviceMode: "mock" });
    expect(useCustomerWorkspaceStore.getState().consentSaveStatus).toBe("saved");
    expect(useCustomerWorkspaceStore.getState().consentSaveMessage).toContain("Local Preview");

    // Local Preview JSON export includes explicit preview disclaimer & timestamp
    const exported = await store.generatePrivacyExport({ serviceMode: "mock" });
    expect(exported?.dataOrigin).toBe("local_preview_only");
    expect(exported?.consents).toHaveLength(8);

    // Account deletion simulation works in mock mode and fails safely in unconfigured live mode
    await store.requestAccountDeletion(
      {
        confirmationPhrase: "DELETE MY ACCOUNT",
        reason: "Privacy preference",
        acknowledgedConsequences: true,
      },
      { serviceMode: "mock" },
    );
    expect(useCustomerWorkspaceStore.getState().deletionMode).toBe("local_preview_only");

    await store.requestAccountDeletion(
      {
        confirmationPhrase: "DELETE MY ACCOUNT",
        reason: "Privacy preference",
        acknowledgedConsequences: true,
      },
      { serviceMode: "live", liveApiBaseUrl: "" },
    );
    expect(useCustomerWorkspaceStore.getState().deletionStatus).toBe("error");
    expect(useCustomerWorkspaceStore.getState().deletionMode).toBe("failed");

    // Account profile save in unconfigured live mode fails safely without losing inputs
    await store.saveAccountProfile(
      {
        fullName: "Meera Nair",
        cityAndLocation: "Kochi",
        occupation: "Architect",
        employmentStatus: "self_employed",
        retirementAge: 62,
        preferredPolicyDurationYears: 22,
      },
      { serviceMode: "live", liveApiBaseUrl: "" },
    );
    expect(useCustomerWorkspaceStore.getState().accountSaveStatus).toBe("error");

    await store.saveAccountProfile(
      {
        fullName: "Meera Nair",
        cityAndLocation: "Kochi",
        occupation: "Architect",
        employmentStatus: "self_employed",
        retirementAge: 62,
        preferredPolicyDurationYears: 22,
      },
      { serviceMode: "mock" },
    );
    expect(useCustomerWorkspaceStore.getState().accountSaveStatus).toBe("saved");
    expect(useCustomerWorkspaceStore.getState().accountProfile.fullName).toBe("Meera Nair");
  });

  it("renders CustomerWorkspaceNav with live links for implemented routes only and zero dead href links for F2-C", () => {
    render(<CustomerWorkspaceNav activePath="/dashboard" />);

    const nav = screen.getByTestId("customer-workspace-nav");
    const links = nav.querySelectorAll("a");
    expect(links).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/dashboard");
    expect(screen.getByRole("link", { name: "Guided Onboarding" })).toHaveAttribute(
      "href",
      "/onboarding",
    );

    // Unimplemented F2-C items must render honestly with F2-C indicator rather than broken anchor hrefs
    expect(screen.getByText("Consent Checklist")).toBeInTheDocument();
    expect(screen.getByText("Privacy & Data")).toBeInTheDocument();
    expect(screen.getByText("Account Settings")).toBeInTheDocument();
  });

  it("D2 Option A preserves legacy granted consents while defaulting omitted suitability & PolicyLens purposes to false", () => {
    const legacySixItemSnapshot = MOCK_CONSENTS.filter(
      (item) =>
        item.purpose !== "insurance_suitability_matching" &&
        item.purpose !== "policy_document_intelligence",
    );
    expect(legacySixItemSnapshot).toHaveLength(6);

    const reconciled = reconcileConsentRecords(legacySixItemSnapshot, MOCK_CONSENTS);
    expect(reconciled).toHaveLength(8);
    expect(reconciled.find((c) => c.purpose === "ai_advisory")?.granted).toBe(true);
    expect(reconciled.find((c) => c.purpose === "insurance_suitability_matching")?.granted).toBe(
      false,
    );
    expect(reconciled.find((c) => c.purpose === "policy_document_intelligence")?.granted).toBe(
      false,
    );

    const aiDescriptor = CONSENT_CATALOG_ITEMS.find((c) => c.purpose === "ai_advisory");
    expect(aiDescriptor?.enablesSummary).toMatch(/per-recommendation customer Q&A/i);
  });
});
