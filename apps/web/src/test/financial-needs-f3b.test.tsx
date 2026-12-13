import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NeedsAnalysisExperience } from "@/features/financial-intelligence/components/NeedsAnalysisExperience";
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
  Cell: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
  ComposedChart: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Line: () => null,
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
    useFinancialIntelligenceStore.getState().updateAssumptions({
      assumptionProfile: "baseline",
      includeEmployerGroupCover: false,
      acknowledgesNonHealthJobLossBoundary: true,
    });
  });
}

describe("F3-B Financial Needs Analysis Experience (FIN-001)", () => {
  beforeEach(() => {
    resetStores();
  });

  it("loads synthetic deterministic run, bridge breakdown, illiquid exclusion, and history switching", async () => {
    const user = userEvent.setup();
    render(<NeedsAnalysisExperience serviceMode="mock" />);

    expect(
      await screen.findByTestId("needs-synthetic-demo-badge"),
    ).toHaveTextContent("Synthetic Demo Calculation");
    expect(screen.getByTestId("needs-hlv-value")).toHaveTextContent("₹2.15 Cr");
    expect(screen.getByTestId("needs-approach-value")).toHaveTextContent("₹2.04 Cr");
    expect(screen.getByTestId("needs-gap-value")).toHaveTextContent("₹1.83 Cr");

    // Itemized bridge table & illiquid real estate exclusion
    expect(screen.getByTestId("needs-bridge-table")).toHaveTextContent("Loans & Liabilities");
    expect(
      screen.getByTestId("illiquid-property-exclusion-callout"),
    ).toHaveTextContent(/strictly excluded from offset/i);
    expect(screen.getByTestId("needs-to-scenarios-link")).toHaveAttribute(
      "href",
      "/needs-analysis/scenarios",
    );
    expect(screen.getByTestId("needs-to-futureshield-link")).toHaveAttribute(
      "href",
      "/future-shield",
    );

    // Switch to extended horizon run via history timeline
    const extendedRunBtn = await screen.findByTestId("history-run-syn-calc-extended-003");
    await user.click(extendedRunBtn);

    await waitFor(() => {
      expect(screen.getByTestId("needs-hlv-value")).toHaveTextContent("₹2.48 Cr");
    });
  });

  it("preserves Unknown vs Explicit Zero in Supplemental Engine Inputs and enforces scope boundary", async () => {
    const user = userEvent.setup();
    render(<NeedsAnalysisExperience serviceMode="mock" />);

    await screen.findByTestId("hlv-vs-needs-hero");

    // Open supplemental inputs drawer
    await user.click(screen.getByTestId("toggle-supplemental-inputs-btn"));
    expect(
      await screen.findByTestId("supplemental-engine-inputs-drawer"),
    ).toBeInTheDocument();

    const liquidStatus = screen.getByTestId("supp-status-liquidSavings");
    await user.selectOptions(liquidStatus, "zero");
    expect(
      useFinancialIntelligenceStore.getState().supplementalInputs.liquidSavings,
    ).toEqual({ value: 0, status: "zero" });

    const budgetStatus = screen.getByTestId("supp-status-annualPremiumBudget");
    await user.selectOptions(budgetStatus, "unknown");
    expect(
      useFinancialIntelligenceStore.getState().supplementalInputs.annualPremiumBudget,
    ).toEqual({ value: null, status: "unknown" });

    // Stale banner should appear after changing inputs
    expect(screen.getByTestId("needs-stale-run-banner")).toBeInTheDocument();

    // Unchecking boundary acknowledgment triggers Zod error and prevents running
    const boundaryCheckbox = screen.getByTestId("boundary-acknowledgment-checkbox");
    await user.click(boundaryCheckbox);
    await user.click(screen.getByTestId("run-needs-calculation-btn"));
    expect(
      await screen.findByTestId("assumptions-validation-error"),
    ).toHaveTextContent(/does not replace health/i);
  });

  it("gates display and purges cached results when financial_analysis consent is revoked", async () => {
    render(<NeedsAnalysisExperience serviceMode="mock" />);
    await screen.findByTestId("hlv-vs-needs-hero");

    act(() => {
      useCustomerWorkspaceStore
        .getState()
        .toggleConsentPurpose("financial_analysis");
    });

    await waitFor(() => {
      expect(screen.queryByTestId("hlv-vs-needs-hero")).not.toBeInTheDocument();
      expect(
        screen.getByTestId("financial-consent-paused-banner"),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByTestId("consent-recovery-privacy-link"),
    ).toHaveAttribute("href", "/settings/privacy");
  });
});
