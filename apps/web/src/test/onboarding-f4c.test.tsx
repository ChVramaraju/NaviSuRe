import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import enMessages from "../../messages/en.json";
import { extractOnboardingCandidates } from "@/features/onboarding/ai/mockExtractionAdapter";
import {
  existingProtectionFormSchema,
  financialResponsibilitiesFormSchema,
  parseNonNegativeInr,
} from "@/features/onboarding/model/onboardingF4CSchemas";
import {
  countSharedFieldPopulation,
  createInitialOnboardingRecord,
} from "@/features/onboarding/model/onboardingState";
import { OnboardingExperience } from "@/features/onboarding/OnboardingExperience";
import { useOnboardingStore } from "@/features/onboarding/store/useOnboardingStore";

function renderOnboarding() {
  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <OnboardingExperience />
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useOnboardingStore.getState().resetOnboardingSession();
});

describe("Stage F4-C Financial Responsibilities & Existing Protection", () => {
  it("validates INR inputs cleanly, preserves combined loan summary (Q1), and rejects negative or impossible values", () => {
    expect(parseNonNegativeInr("₹20,00,000")).toBe(2_000_000);
    expect(parseNonNegativeInr("-500")).toBeNull();

    const invalidIncome = financialResponsibilitiesFormSchema.safeParse({
      incomeMode: "known",
      monthlyIncomeInput: "",
      incomeFrequency: "monthly",
      expensesMode: "known",
      monthlyExpensesInput: "25000",
      loanStatus: "no",
      loanType: "",
      outstandingBalanceMode: "unknown",
      outstandingBalanceInput: "",
      emiMode: "unknown",
      monthlyEmiInput: "",
      futureGoalsMode: "none",
      futureResponsibilitiesSummary: "",
      horizonMode: "not_applicable",
      futureGoalHorizonInput: "",
    });
    expect(invalidIncome.success).toBe(false);

    const validLoanUnknownEmi = financialResponsibilitiesFormSchema.safeParse({
      incomeMode: "known",
      monthlyIncomeInput: "60000",
      incomeFrequency: "monthly",
      expensesMode: "known",
      monthlyExpensesInput: "30000",
      loanStatus: "yes",
      loanType: "Home loan",
      outstandingBalanceMode: "known",
      outstandingBalanceInput: "2000000",
      emiMode: "unknown",
      monthlyEmiInput: "",
      futureGoalsMode: "known",
      futureResponsibilitiesSummary: "Child education",
      horizonMode: "known",
      futureGoalHorizonInput: "12",
    });
    expect(validLoanUnknownEmi.success).toBe(true);
  });

  it("allows employer cover with Unknown sum assured (Q2) and blocks falsely marking active cover as Explicitly Zero (₹0)", () => {
    const employerUnknownAllowed = existingProtectionFormSchema.safeParse({
      individualCoverStatus: "no",
      employerCoverStatus: "yes",
      coverageAmountMode: "unknown",
      approximateCoverageInput: "",
      policyStatusMode: "known",
      policyStatus: "Active via employer group cover",
    });
    expect(employerUnknownAllowed.success).toBe(true);

    const falseZeroRejected = existingProtectionFormSchema.safeParse({
      individualCoverStatus: "no",
      employerCoverStatus: "yes",
      coverageAmountMode: "zero",
      approximateCoverageInput: "0",
      policyStatusMode: "unknown",
      policyStatus: "",
    });
    expect(falseZeroRejected.success).toBe(false);
  });

  it("extracts Indian INR phrases (sixty thousand, twenty lakhs) and Unknown coverage cleanly without inventing values", () => {
    const initial = createInitialOnboardingRecord();
    const cands = extractOnboardingCandidates(
      "I earn sixty thousand every month and have a home loan. Around twenty lakhs are remaining. I have employer life cover and don't know how much insurance coverage I have.",
      initial,
    );

    expect(
      cands.some(
        (c) =>
          c.fieldKey === "approximateMonthlyIncomeInr" &&
          c.value === 60_000 &&
          c.extractedDisplay === "₹60,000",
      ),
    ).toBe(true);
    expect(
      cands.some(
        (c) =>
          c.fieldKey === "outstandingLoanBalanceInr" &&
          c.value === 2_000_000 &&
          c.extractedDisplay === "₹20,00,000",
      ),
    ).toBe(true);
    expect(cands.some((c) => c.fieldKey === "monthlyEmiInr")).toBe(false);
    expect(
      cands.some(
        (c) =>
          c.fieldKey === "hasEmployerLifeInsurance" && c.value === true,
      ),
    ).toBe(true);
    expect(
      cands.some(
        (c) =>
          c.fieldKey === "approximateCoverageAmountInr" &&
          c.status === "unknown" &&
          c.value === null,
      ),
    ).toBe(true);
  });

  it("completes Guided Text Categories C & D, confirms Voice C/D extractions, protects manual answers, and syncs identically to Shared Review", async () => {
    const user = userEvent.setup({ delay: null });
    renderOnboarding();

    await user.click(screen.getByTestId("choose-text-onboarding"));
    await user.click(screen.getByRole("button", { name: /C\. Responsibilities/i }));
    expect(screen.getByTestId("financial-responsibilities-form")).toBeInTheDocument();

    // Enter income, expenses, loan with Unknown EMI, future goals
    await user.type(screen.getByLabelText(/Monthly take-home or average/i), "60000");
    await user.type(screen.getByLabelText(/Essential groceries, rent/i), "32000");
    await user.type(screen.getByLabelText(/Outstanding balance/i), "2000000");
    await user.click(screen.getByLabelText("Unknown EMI"));
    await user.type(screen.getByLabelText(/Key milestones to protect/i), "Child college fund");
    await user.type(screen.getByLabelText(/Horizon \(years\)/i), "12");
    await user.click(screen.getByTestId("responsibilities-save-continue"));

    // Transitions cleanly to Category D Existing Protection -> Employer cover = Yes with Unknown amount (Q2)
    expect(await screen.findByTestId("existing-protection-form")).toBeInTheDocument();
    const empGroup = screen.getByRole("group", { name: "Employer life cover status" });
    await user.click(empGroup.querySelectorAll("button")[0]!); // Yes
    expect(screen.getByTestId("existing-protection-form")).toHaveTextContent(/Unknown \(never ₹0\)/i);
    await user.click(screen.getByTestId("protection-save-continue"));

    // Verify Shared Review Panel reflects Categories C & D identically
    const review = await screen.findByTestId("shared-review-panel");
    expect(review).toHaveTextContent("₹60,000");
    expect(review).toHaveTextContent("₹20,00,000");
    expect(review).toHaveTextContent("Unknown (customer does not currently know — never treated as ₹0)");

    // Switch to Voice -> send conflicting income -> verify manual value protected unless replaced
    await user.click(screen.getByRole("button", { name: /return to talk to navisure/i }));
    await user.click(screen.getByRole("button", { name: /C\. Responsibilities/i }));
    await user.click(screen.getByTestId("toggle-typed-fallback"));
    await user.type(
      screen.getByLabelText(/optional typed answer/i),
      "I earn eighty thousand every month and have no loans.",
    );
    await user.click(screen.getByRole("button", { name: /^send$/i }));

    const tray = await screen.findByTestId("pending-extractions-tray");
    expect(tray).toHaveTextContent(/Conflict with saved manual answer \(60000\)/i);
    expect(useOnboardingStore.getState().record.responsibilities.approximateMonthlyIncomeInr.value).toBe(
      60_000,
    );

    // Dismiss conflicting extraction cleanly
    await user.click(screen.getAllByRole("button", { name: "Dismiss" })[0]!);
    await waitFor(() => {
      expect(useOnboardingStore.getState().record.responsibilities.approximateMonthlyIncomeInr.value).toBe(
        60_000,
      );
    });
  }, 30000);

  it("counts Categories A–D (7 + 6 + 9 + 4 = 26) across Known, Zero, Unknown, Not Applicable, and Not Provided states and stays synced across Text, Voice, and Review", async () => {
    // 1. Controlled direct countSharedFieldPopulation audit
    const record = createInitialOnboardingRecord();
    expect(countSharedFieldPopulation(record)).toEqual({ addressedCount: 0, totalFields: 26 });

    // Populate Category C partially/mixed (Known, Unknown, Not Applicable, Not Provided)
    record.responsibilities.approximateMonthlyIncomeInr.status = "known";
    record.responsibilities.incomeFrequency.status = "known";
    record.responsibilities.approximateMonthlyExpensesInr.status = "zero";
    record.responsibilities.hasExistingLoans.status = "known";
    record.responsibilities.loanType.status = "not_applicable";
    record.responsibilities.outstandingLoanBalanceInr.status = "not_applicable";
    record.responsibilities.monthlyEmiInr.status = "not_applicable";
    record.responsibilities.futureResponsibilitiesSummary.status = "unknown";
    record.responsibilities.futureGoalHorizonYears.status = "not_provided"; // excluded!
    expect(countSharedFieldPopulation(record)).toEqual({ addressedCount: 8, totalFields: 26 });

    // Populate all 4 Category D fields (Known, Known, Unknown, Not Applicable)
    record.protection.hasIndividualLifeInsurance.status = "known";
    record.protection.hasEmployerLifeInsurance.status = "known";
    record.protection.approximateCoverageAmountInr.status = "unknown";
    record.protection.policyStatus.status = "not_applicable";
    expect(countSharedFieldPopulation(record)).toEqual({ addressedCount: 12, totalFields: 26 });

    // 2. End-to-end UI controlled progression across Categories A (7) -> B (6) -> C (9) -> D (4) = 26 / 26
    const user = userEvent.setup({ delay: null });
    renderOnboarding();

    await user.click(screen.getByTestId("choose-text-onboarding"));
    expect(screen.getByText("0 of 26 total fields captured")).toBeInTheDocument();

    // Category A (7 fields)
    await user.type(screen.getByLabelText("Full name"), "Aarav Sharma");
    await user.type(screen.getByLabelText("Date of birth"), "1992-05-14");
    await user.type(screen.getByLabelText("City and location"), "Bengaluru");
    await user.type(screen.getByLabelText("Occupation"), "Engineer");
    await user.type(screen.getByLabelText("Primary income source"), "Salary");
    await user.click(screen.getByTestId("personal-save-continue"));
    expect(await screen.findByText("7 of 26 total fields captured")).toBeInTheDocument();

    // Category B with Explicitly Zero (0) dependents -> +6 fields = 13 of 26
    await user.click(screen.getByRole("button", { name: "Explicitly Zero (0)" }));
    await user.click(screen.getByTestId("family-save-continue"));
    expect(await screen.findByText("13 of 26 total fields captured")).toBeInTheDocument();

    // Category C (9 fields including Unknown EMI) -> +9 fields = 22 of 26
    await user.type(screen.getByLabelText(/Monthly take-home or average/i), "60000");
    await user.type(screen.getByLabelText(/Essential groceries, rent/i), "32000");
    await user.type(screen.getByLabelText(/Outstanding balance/i), "2000000");
    await user.click(screen.getByLabelText("Unknown EMI"));
    await user.type(screen.getByLabelText(/Key milestones to protect/i), "College fund");
    await user.type(screen.getByLabelText(/Horizon \(years\)/i), "12");
    await user.click(screen.getByTestId("responsibilities-save-continue"));
    expect(await screen.findByText("22 of 26 total fields captured")).toBeInTheDocument();

    // Category D BEFORE save: 22 of 26 -> Save Protection Details -> IMMEDIATELY 26 of 26
    const empGroup = screen.getByRole("group", { name: "Employer life cover status" });
    await user.click(empGroup.querySelectorAll("button")[0]!);
    expect(screen.getByText("22 of 26 total fields captured")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Save Protection Details/i }));
    expect(await screen.findByText("26 of 26 total fields captured")).toBeInTheDocument();

    // Reopen Shared Review Panel -> switch to Talk to NaviSuRe -> 26 / 26 synced
    await user.click(screen.getByRole("button", { name: "Shared Review Panel" }));
    expect(await screen.findByTestId("shared-review-panel")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /return to talk to navisure/i }));
    expect(screen.getByText("26 / 26 fields")).toBeInTheDocument();

    // Switch back to Guided Forms -> Edit D -> 26 of 26 preserved
    await user.click(screen.getByRole("button", { name: /switch to guided forms/i }));
    await user.click(screen.getByRole("button", { name: /D\. Protection/i }));
    expect(screen.getByText("26 of 26 total fields captured")).toBeInTheDocument();
  }, 30000);
});
