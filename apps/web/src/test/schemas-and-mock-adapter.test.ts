import { describe, expect, it } from "vitest";
import { ApiConflictError } from "@navisure/api-client";
import {
  discoveryProfileInputSchema,
  futureShieldInputSchema,
  policyUploadMetadataSchema,
} from "@navisure/shared-schemas";
import { mockServiceAdapter } from "@/services/mock-adapter";

describe("Stage F0 Zod Schemas & Mock Service Adapter", () => {
  it("validates policy upload MIME types and file size limit", () => {
    expect(
      policyUploadMetadataSchema.safeParse({
        fileName: "policy.pdf",
        mimeType: "application/pdf",
        sizeBytes: 2_000_000,
      }).success,
    ).toBe(true);

    expect(
      policyUploadMetadataSchema.safeParse({
        fileName: "script.exe",
        mimeType: "application/x-msdownload",
        sizeBytes: 1024,
      }).success,
    ).toBe(false);
  });

  it("validates discovery and FutureShield input bounds", () => {
    expect(
      discoveryProfileInputSchema.safeParse({
        ageYears: 16,
        occupation: "Student",
        employmentStatus: "other",
        annualIncomeInr: 0,
        monthlyHouseholdExpensesInr: 0,
        monthlyPersonalExpensesInr: 0,
        retirementAge: 60,
        preferredPolicyDurationYears: 20,
        annualPremiumBudgetInr: 0,
        tobaccoUse: false,
      }).success,
    ).toBe(false);

    expect(
      futureShieldInputSchema.safeParse({
        incomeShockPercent: 30,
        expenseIncreasePercent: 20,
        tenureYears: 25,
        proposedCoverInr: 15_000_000,
      }).success,
    ).toBe(true);
  });

  it("exposes labelled synthetic fixtures and honest unverified provider states", async () => {
    const [products, advisors, authCaps, voice, models] = await Promise.all([
      mockServiceAdapter.listSyntheticProducts(),
      mockServiceAdapter.listSyntheticAdvisors(),
      mockServiceAdapter.getAuthCapabilities(),
      mockServiceAdapter.getVoiceProviderStatus(),
      mockServiceAdapter.listModelHealth(),
    ]);

    expect(products).toHaveLength(14);
    expect(products.every((p) => p.isSyntheticFixture && p.dataOrigin === "synthetic_demo")).toBe(
      true,
    );
    expect(advisors).toHaveLength(15);
    expect(advisors.every((a) => a.isSyntheticFixture)).toBe(true);
    expect(authCaps.whatsappOtp.enabled).toBe(false);
    expect(voice.providerConfigured).toBe(false);
    expect(models).toHaveLength(6);
    expect(models.every((m) => m.status === "not_deployed")).toBe(true);
  });

  it("enforces 409 double-booking conflict error on booked synthetic slot", async () => {
    await expect(
      mockServiceAdapter.bookAppointment({ advisorId: "syn-adv-01", slotId: "syn-slot-02" }),
    ).rejects.toBeInstanceOf(ApiConflictError);
  });
});
