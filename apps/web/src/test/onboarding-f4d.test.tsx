import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import enMessages from "../../messages/en.json";
import {
  evaluateOnboardingSubmissionReadiness,
  onboardingConfirmationSchema,
} from "@/features/onboarding/model/onboardingF4DSchemas";
import { createInitialOnboardingRecord } from "@/features/onboarding/model/onboardingState";
import { submitConfirmedOnboarding } from "@/features/onboarding/services/onboardingPersistenceAdapter";
import { OnboardingExperience } from "@/features/onboarding/OnboardingExperience";
import { useOnboardingStore } from "@/features/onboarding/store/useOnboardingStore";

function renderOnboarding() {
  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <OnboardingExperience />
    </NextIntlClientProvider>,
  );
}

function seedCorePersonalRecord() {
  const store = useOnboardingStore.getState();
  store.updateSectionFields("personal", {
    fullName: { value: "Aarav Sharma", status: "known" },
    dateOfBirth: { value: "1992-05-14", status: "known" },
    ageYears: { value: 34, status: "known" },
    cityAndLocation: { value: "Bengaluru", status: "known" },
    occupation: { value: "Software Engineer", status: "known" },
    employmentType: { value: "salaried", status: "known" },
    incomeSource: { value: "Monthly Salary", status: "known" },
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useOnboardingStore.getState().resetOnboardingSession();
});

describe("Stage F4-D Shared Review Confirmation & Persistence Gate", () => {
  it("validates Q1 minimum core readiness, discloses Not Provided fields honestly, and enforces explicit attestation", async () => {
    const emptyRecord = createInitialOnboardingRecord();
    const emptyReadiness = evaluateOnboardingSubmissionReadiness(emptyRecord, []);
    expect(emptyReadiness.minimumCoreMet).toBe(false);
    expect(emptyReadiness.canConfirm).toBe(false);

    expect(onboardingConfirmationSchema.safeParse({ customerAttested: false }).success).toBe(false);
    expect(onboardingConfirmationSchema.safeParse({ customerAttested: true }).success).toBe(true);

    // UI check on empty profile -> minimum core blocker displayed and confirm disabled
    const user = userEvent.setup({ delay: null });
    renderOnboarding();

    await user.click(screen.getByTestId("choose-text-onboarding"));
    await user.click(screen.getByRole("button", { name: "Shared Review Panel" }));
    expect(await screen.findByTestId("minimum-core-blocker")).toBeInTheDocument();
    expect(screen.getByTestId("confirm-submit-onboarding")).toBeDisabled();

    // Seed minimum core (Category A only = 7/26) while leaving B, C, D Not Provided (19 fields)
    act(() => {
      seedCorePersonalRecord();
    });
    expect(await screen.findByTestId("not-provided-disclosure")).toHaveTextContent(
      "Remaining Not Provided fields (19)",
    );
    expect(screen.queryByTestId("minimum-core-blocker")).not.toBeInTheDocument();
    expect(screen.getByTestId("confirm-submit-onboarding")).toBeEnabled();

    // Clicking confirm without checking attestation surfaces accessible validation alert
    await user.click(screen.getByTestId("confirm-submit-onboarding"));
    expect(await screen.findByTestId("attestation-error")).toBeInTheDocument();
    expect(useOnboardingStore.getState().record.confirmation.customerConfirmed).toBe(false);
  });

  it("blocks confirmation while pending AI extractions remain (Q2) and provides a direct resolution route", async () => {
    const user = userEvent.setup({ delay: null });
    seedCorePersonalRecord();

    const store = useOnboardingStore.getState();
    store.queuePendingExtractions([
      {
        id: "cand-pending-income",
        category: "responsibilities",
        fieldKey: "approximateMonthlyIncomeInr",
        fieldLabel: "Approximate monthly income",
        value: 75_000,
        extractedDisplay: "₹75,000",
        status: "known",
        sourceUtterance: "I earn seventy five thousand a month",
        confidence: "high",
        conflictsWithManual: false,
      },
    ]);
    store.setActiveView("review");

    renderOnboarding();

    const blocker = await screen.findByTestId("pending-extractions-blocker");
    expect(blocker).toHaveTextContent("1 pending AI suggestion");
    expect(screen.getByTestId("confirm-submit-onboarding")).toBeDisabled();

    // Route directly to Talk to NaviSuRe on Category C to resolve pending suggestion
    await user.click(screen.getByTestId("resolve-pending-extractions-btn"));
    expect(await screen.findByTestId("conversational-onboarding-shell")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /accept into record/i }));
    await user.click(screen.getByRole("button", { name: /preview identical review panel/i }));

    expect(screen.queryByTestId("pending-extractions-blocker")).not.toBeInTheDocument();
    expect(screen.getByTestId("confirm-submit-onboarding")).toBeEnabled();
  });

  it("persists honestly as local_preview_only in mock mode, navigates cleanly to /dashboard (Q3), and fails safely in unconfigured live mode", async () => {
    const user = userEvent.setup({ delay: null });
    seedCorePersonalRecord();
    useOnboardingStore.getState().updateSectionFields("protection", {
      hasIndividualLifeInsurance: { value: false, status: "known" },
      hasEmployerLifeInsurance: { value: true, status: "known" },
      approximateCoverageAmountInr: { value: null, status: "unknown" },
      policyStatus: { value: "Active", status: "known" },
    });
    useOnboardingStore.getState().setActiveView("review");

    // Live persistence without configured backend fails safely without claiming saved_live
    const liveFailResult = await submitConfirmedOnboarding(
      {
        record: useOnboardingStore.getState().record,
        extractions: [],
        confirmedAt: "2026-12-12T10:30:00.000Z",
      },
      { serviceMode: "live", liveApiBaseUrl: "" },
    );
    expect(liveFailResult.ok).toBe(false);
    expect(liveFailResult.persistenceStatus).toBe("failed");

    await useOnboardingStore
      .getState()
      .confirmAndSubmitOnboarding({ serviceMode: "live", liveApiBaseUrl: "" });
    expect(useOnboardingStore.getState().record.confirmation.persistenceStatus).toBe("failed");
    expect(useOnboardingStore.getState().record.confirmation.customerConfirmed).toBe(false);
    expect(useOnboardingStore.getState().record.personal.fullName.value).toBe("Aarav Sharma");

    // Mock mode confirms honestly as local_preview_only and displays /dashboard transition link
    useOnboardingStore.getState().resetSubmissionFeedback();
    renderOnboarding();

    await user.click(screen.getByTestId("confirmation-attestation-checkbox"));
    await user.click(screen.getByTestId("confirm-submit-onboarding"));

    const completeCard = await screen.findByTestId("onboarding-confirmation-complete");
    expect(completeCard).toHaveTextContent("Local Preview Only · No Live DB Write");
    expect(completeCard).toHaveTextContent("local_preview_only");
    expect(useOnboardingStore.getState().record.confirmation.customerConfirmed).toBe(true);
    expect(useOnboardingStore.getState().record.confirmation.confirmedAt).toBeTruthy();

    const dashboardLink = screen.getByTestId("continue-to-dashboard");
    expect(dashboardLink).toHaveAttribute("href", "/dashboard");
  });

  it("invalidates prior confirmation after any manual edit OR accepted AI extraction", async () => {
    seedCorePersonalRecord();
    await useOnboardingStore.getState().confirmAndSubmitOnboarding({ serviceMode: "mock" });
    expect(useOnboardingStore.getState().record.confirmation.customerConfirmed).toBe(true);
    expect(useOnboardingStore.getState().record.confirmation.persistenceStatus).toBe(
      "local_preview_only",
    );

    // 1. Manual field update clears confirmation
    useOnboardingStore.getState().updateManualField("personal", "cityAndLocation", "Mumbai", "known");
    expect(useOnboardingStore.getState().record.confirmation).toEqual({
      customerConfirmed: false,
      confirmedAt: null,
      persistenceStatus: "not_saved",
    });

    // Re-confirm, then accept an AI extraction -> must ALSO invalidate prior confirmation
    await useOnboardingStore.getState().confirmAndSubmitOnboarding({ serviceMode: "mock" });
    expect(useOnboardingStore.getState().record.confirmation.customerConfirmed).toBe(true);

    useOnboardingStore.getState().queuePendingExtractions([
      {
        id: "cand-invalidate-test",
        category: "family",
        fieldKey: "maritalStatus",
        fieldLabel: "Marital status",
        value: "married",
        extractedDisplay: "married",
        status: "known",
        sourceUtterance: "I am married",
        confidence: "high",
        conflictsWithManual: false,
      },
    ]);
    useOnboardingStore.getState().confirmPendingExtraction("cand-invalidate-test");

    await waitFor(() => {
      expect(useOnboardingStore.getState().record.confirmation).toEqual({
        customerConfirmed: false,
        confirmedAt: null,
        persistenceStatus: "not_saved",
      });
    });
  });
});
