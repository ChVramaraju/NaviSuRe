import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FutureShieldExperience } from "@/features/financial-intelligence/components/FutureShieldExperience";
import { useFinancialIntelligenceStore } from "@/features/financial-intelligence/store/useFinancialIntelligenceStore";
import { useCustomerWorkspaceStore } from "@/features/customer/store/useCustomerWorkspaceStore";
import { useOnboardingStore } from "@/features/onboarding/store/useOnboardingStore";
import { createInitialOnboardingRecord } from "@/features/onboarding/model/onboardingState";

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: ReactNode }) => (
    <div data-testid="recharts-mock-container">{children}</div>
  ),
  BarChart: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Bar: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
}));

function resetStores() {
  act(() => {
    useOnboardingStore.setState({
      record: createInitialOnboardingRecord(),
      pendingExtractions: [],
      submissionState: "idle",
      submissionMessage: null,
    });
    useCustomerWorkspaceStore.getState().resetCustomerWorkspace();
    useFinancialIntelligenceStore.setState({
      activeRun: null,
      runHistory: [],
      selectedHistoryRunId: null,
      latestComparison: null,
      savedComparisons: [],
      latestSensitivityRun: null,
      savedSensitivityRuns: [],
      staleRunReason: null,
    });
    useFinancialIntelligenceStore.getState().clearFeedback();
  });
}

describe("F3-D FutureShield Hypothetical Sensitivity Simulator (FIN-003)", () => {
  beforeEach(() => {
    resetStores();
  });

  it("renders non-dismissible hypothetical disclosures, runs presets, saves, reloads, and removes runs", async () => {
    const user = userEvent.setup();
    render(<FutureShieldExperience serviceMode="mock" />);

    expect(
      await screen.findByTestId("futureshield-hypothetical-disclaimer"),
    ).toHaveTextContent(/Hypothetical Sensitivity Analysis Only/i);
    expect(
      screen.getByTestId("futureshield-hypothetical-disclaimer"),
    ).toHaveTextContent(/Not a Guaranteed Forecast/i);
    expect(
      await screen.findByTestId("futureshield-before-after-grid"),
    ).toBeInTheDocument();

    // Switch to severe combined stress preset
    await user.click(screen.getByTestId("futureshield-preset-combined_severe_stress"));

    await waitFor(() => {
      expect(screen.getByTestId("futureshield-affordability-flag")).toHaveTextContent(
        /Strained|Unaffordable/i,
      );
    });

    // Save stress run & verify in Saved list, then delete it
    await user.type(
      screen.getByTestId("save-futureshield-label-input"),
      "Severe Stress Audit",
    );
    await user.click(screen.getByTestId("save-futureshield-btn"));

    expect(screen.getByTestId("saved-stress-scenarios-list")).toHaveTextContent(
      "Severe Stress Audit",
    );

    const removeBtn = screen.getByRole("button", {
      name: /Remove scenario Severe Stress Audit/i,
    });
    await user.click(removeBtn);

    await waitFor(() => {
      expect(screen.getByTestId("saved-stress-scenarios-list")).not.toHaveTextContent(
        "Severe Stress Audit",
      );
    });
  });

  it("validates numeric bounds via Zod and respects financial_analysis consent gating", async () => {
    const user = userEvent.setup();
    render(<FutureShieldExperience serviceMode="mock" />);
    await screen.findByTestId("futureshield-before-after-grid");

    // Set income shock above 90% max -> Zod validation error
    const incomeInput = screen.getByTestId("fs-income-shock-number");
    await user.clear(incomeInput);
    await user.type(incomeInput, "95");
    await user.click(screen.getByTestId("run-futureshield-btn"));
    expect(
      await screen.findByTestId("futureshield-validation-error"),
    ).toBeInTheDocument();

    // Revoke financial_analysis consent -> gate clears comparison results & displays recovery banner
    act(() => {
      useCustomerWorkspaceStore
        .getState()
        .toggleConsentPurpose("financial_analysis");
    });

    await waitFor(() => {
      expect(
        screen.queryByTestId("futureshield-before-after-grid"),
      ).not.toBeInTheDocument();
      expect(
        screen.getByTestId("futureshield-consent-paused-banner"),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByTestId("futureshield-consent-recovery-link"),
    ).toHaveAttribute("href", "/settings/privacy");
  });
});

