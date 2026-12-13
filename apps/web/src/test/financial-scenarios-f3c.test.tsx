import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ScenariosAffordabilityExperience } from "@/features/financial-intelligence/components/ScenariosAffordabilityExperience";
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

describe("F3-C Scenarios & Affordability Experience (FIN-002)", () => {
  beforeEach(() => {
    resetStores();
  });

  it("loads synthetic scenario comparison matrix with caveat banner, unavailable tenure disclosure, and save/remove snapshots", async () => {
    const user = userEvent.setup();
    render(<ScenariosAffordabilityExperience serviceMode="mock" />);

    expect(
      await screen.findByTestId("coverage-vs-premium-chart-card"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("scenarios-chart-legend")).toHaveTextContent(
      /Proposed Cover.*Residual Gap/,
    );
    expect(screen.getByTestId("scenario-caveat-banner")).toHaveTextContent(
      /not an insurer quote/i,
    );
    expect(
      screen.getByTestId("policy-tenure-comparison-table"),
    ).toHaveTextContent("15 yrs");

    // Replace 35 yrs with 25 yrs (max 4 tenures; 25 yrs uncomputed in mock fixtures) + Unknown budget
    await user.selectOptions(
      screen.getByTestId("scenario-budget-status-select"),
      "unknown",
    );
    await user.click(screen.getByTestId("scenario-tenure-chip-35"));
    await user.click(screen.getByTestId("scenario-tenure-chip-25"));
    await user.click(screen.getByTestId("coverage-focus-gap_closing"));
    await user.click(screen.getByTestId("run-scenario-compare-btn"));

    expect(
      await screen.findByTestId("unavailable-tenures-notice"),
    ).toHaveTextContent(/25 yrs/i);
    expect(screen.getByTestId("policy-tenure-comparison-table")).toHaveTextContent(
      "Budget Not Provided",
    );

    // Save snapshot & then delete it
    await user.type(
      screen.getByTestId("save-comparison-label-input"),
      "My Gap Closing Check",
    );
    await user.click(screen.getByTestId("save-comparison-btn"));

    expect(screen.getByTestId("saved-scenarios-drawer")).toHaveTextContent(
      "My Gap Closing Check",
    );
    const removeBtn = screen.getByRole("button", {
      name: /Remove saved comparison My Gap Closing Check/i,
    });
    await user.click(removeBtn);

    await waitFor(() => {
      expect(screen.getByTestId("saved-scenarios-drawer")).not.toHaveTextContent(
        "My Gap Closing Check",
      );
    });
  });

  it("hides scenario charts and saved snapshots when financial_analysis consent is revoked", async () => {
    render(<ScenariosAffordabilityExperience serviceMode="mock" />);
    await screen.findByTestId("coverage-vs-premium-chart-card");

    act(() => {
      useCustomerWorkspaceStore
        .getState()
        .toggleConsentPurpose("financial_analysis");
    });

    await waitFor(() => {
      expect(
        screen.queryByTestId("coverage-vs-premium-chart-card"),
      ).not.toBeInTheDocument();
      expect(
        screen.getByTestId("scenarios-consent-paused-banner"),
      ).toBeInTheDocument();
    });
  });
});
