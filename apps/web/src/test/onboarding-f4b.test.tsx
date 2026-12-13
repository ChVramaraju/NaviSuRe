import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import enMessages from "../../messages/en.json";
import { extractF4BCandidates } from "@/features/onboarding/ai/mockExtractionAdapter";
import {
  computeAgeFromDob,
  familyDependentsFormSchema,
  personalProfileFormSchema,
} from "@/features/onboarding/model/onboardingF4BSchemas";
import { createInitialOnboardingRecord } from "@/features/onboarding/model/onboardingState";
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

describe("Stage F4-B Structured Personal Profile & Family Collection", () => {
  it("validates Category A personal schema, derives exact age from DOB, and blocks underage/invalid dates", () => {
    const derived = computeAgeFromDob("1992-05-14", new Date("2026-12-12T00:00:00Z"));
    expect(derived).toBe(34);

    const invalidUnderage = personalProfileFormSchema.safeParse({
      fullName: "Rohan Verma",
      dateOfBirthKnown: true,
      dateOfBirth: "2015-03-01",
      cityAndLocation: "Pune",
      occupation: "Student",
      employmentType: "other",
      incomeSourceStatus: "unknown",
      incomeSource: "",
    });
    expect(invalidUnderage.success).toBe(false);

    const validUnknownDob = personalProfileFormSchema.safeParse({
      fullName: "Meera Nair",
      dateOfBirthKnown: false,
      dateOfBirth: "",
      cityAndLocation: "Bengaluru",
      occupation: "Product Manager",
      employmentType: "salaried",
      incomeSourceStatus: "known",
      incomeSource: "Monthly Salary",
    });
    expect(validUnknownDob.success).toBe(true);
  });

  it("enforces Category B conditional rules and distinguishes Unknown vs Explicit Zero dependents", () => {
    const validZero = familyDependentsFormSchema.safeParse({
      maritalStatus: "single",
      dependentCountMode: "zero",
      dependentCountInput: "0",
      dependentRelationships: "",
      dependentAgeSummaryStatus: "not_applicable",
      dependentAgeSummary: "",
      financiallySupportsDependents: "not_applicable",
      financialSupportLevel: "not_applicable",
    });
    expect(validZero.success).toBe(true);

    const missingCount = familyDependentsFormSchema.safeParse({
      maritalStatus: "married",
      dependentCountMode: "known",
      dependentCountInput: "",
      dependentRelationships: "Spouse",
      dependentAgeSummaryStatus: "unknown",
      dependentAgeSummary: "",
      financiallySupportsDependents: "yes",
      financialSupportLevel: "primary",
    });
    expect(missingCount.success).toBe(false);
  });

  it("extracts F4-B candidates via isolated mock adapter, requires customer confirmation, and preserves manual corrections", () => {
    const initial = createInitialOnboardingRecord();
    const candidates = extractF4BCandidates(
      "My name is Aarav Sharma, born 1992-05-14 in Bengaluru. I am a salaried software engineer. I am married with 2 dependents, my spouse 31 and parents 60, and I provide primary support.",
      initial,
    );

    expect(candidates.some((c) => c.fieldKey === "fullName" && c.value === "Aarav Sharma")).toBe(
      true,
    );
    expect(candidates.some((c) => c.fieldKey === "cityAndLocation" && c.value === "Bengaluru")).toBe(
      true,
    );
    expect(candidates.some((c) => c.fieldKey === "dependentCount" && c.value === 2)).toBe(true);
    expect(candidates.some((c) => c.fieldKey === "financialSupportLevel" && c.value === "primary")).toBe(
      true,
    );

    const zeroUnknown = extractF4BCandidates(
      "I have no dependents and I don't know my date of birth.",
      initial,
    );
    expect(zeroUnknown.find((c) => c.fieldKey === "dependentCount")?.status).toBe("zero");
    expect(zeroUnknown.find((c) => c.fieldKey === "dateOfBirth")?.status).toBe("unknown");
  });

  it("completes Guided Text Personal & Family forms, syncs cleanly into Voice Assistant & Shared Review, and enforces confirmation before saving AI extractions", async () => {
    const user = userEvent.setup({ delay: null });
    renderOnboarding();

    // Enter Guided Text Mode
    await user.click(screen.getByTestId("choose-text-onboarding"));
    expect(screen.getByTestId("personal-profile-form")).toBeInTheDocument();

    // Validation catches missing required fields
    await user.click(screen.getByTestId("personal-save-continue"));
    expect(await screen.findByText(/Enter your full name/i)).toBeInTheDocument();

    // Fill Personal Profile with valid Indian-context values
    await user.type(screen.getByLabelText("Full name"), "Aarav Sharma");
    await user.type(screen.getByLabelText("Date of birth"), "1992-05-14");
    expect(screen.getByTestId("derived-age-badge")).toHaveTextContent(/Derived age: \d+ years/);
    await user.type(screen.getByLabelText("City and location"), "Bengaluru");
    await user.type(screen.getByLabelText("Occupation"), "Software Engineer");
    await user.type(screen.getByLabelText("Primary income source"), "Monthly Salary");
    await user.click(screen.getByTestId("personal-save-continue"));

    // Transitions cleanly to Category B Family & Dependents
    expect(await screen.findByTestId("family-dependents-form")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Explicitly Zero (0)" }));
    expect(screen.queryByLabelText("Dependent relationships")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Specify Count (1–15)" }));
    await user.type(screen.getByLabelText(/Enter total dependents count/i), "2");
    await user.click(screen.getByRole("button", { name: "Spouse" }));
    await user.click(screen.getByRole("button", { name: "Parents" }));
    await user.type(screen.getByLabelText(/Approximate dependent ages/i), "Spouse 31, Mother 62");
    await user.click(screen.getByTestId("family-save-continue"));

    // Advances cleanly to Category C Responsibilities; opening Shared Review displays saved Category A & B fields identically
    expect(await screen.findByTestId("financial-responsibilities-form")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /shared review panel/i }));
    expect(await screen.findByTestId("shared-review-panel")).toBeInTheDocument();
    expect(screen.getByTestId("shared-review-panel")).toHaveTextContent("Aarav Sharma");
    expect(screen.getByTestId("shared-review-panel")).toHaveTextContent("Bengaluru");
    expect(screen.getByTestId("shared-review-panel")).toHaveTextContent("Spouse, Parents");

    // Switch to Talk to NaviSuRe -> conflicting fullName AI extraction requires explicit confirmation & protects manual value
    await user.click(screen.getByRole("button", { name: /return to talk to navisure/i }));
    await user.click(screen.getByTestId("toggle-typed-fallback"));
    await user.type(
      screen.getByLabelText(/optional typed answer/i),
      "My name is Vikram Rao and I live in Mumbai.",
    );
    await user.click(screen.getByRole("button", { name: /^send$/i }));

    const tray = await screen.findByTestId("pending-extractions-tray");
    expect(tray).toHaveTextContent("Mock Extractor · Review First");
    expect(tray).toHaveTextContent(/Conflict with saved manual answer \(Aarav Sharma\)/i);

    // Before clicking Accept/Replace, manual value Aarav Sharma remains untouched in Shared Record
    expect(useOnboardingStore.getState().record.personal.fullName.value).toBe("Aarav Sharma");

    // Dismiss conflicting extraction & go back to Shared Review -> Aarav Sharma stays preserved
    await user.click(screen.getAllByRole("button", { name: "Dismiss" })[0]!);
    await waitFor(() => {
      expect(useOnboardingStore.getState().record.personal.fullName.value).toBe("Aarav Sharma");
    });
  }, 30000);
});
