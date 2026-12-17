import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/dashboard",
  useSearchParams: () => new URLSearchParams(),
}));
import { DashboardSummaryGrid } from "@/features/customer/components/DashboardSummaryGrid";
import { DashboardWidgetBoundary } from "@/features/customer/components/widgets/DashboardWidgetBoundary";
import { useCustomerWorkspaceStore } from "@/features/customer/store/useCustomerWorkspaceStore";
import { useOnboardingStore } from "@/features/onboarding/store/useOnboardingStore";
import {
  MOCK_ADVISOR_SLOTS,
  MOCK_CALCULATION_RUN,
  MOCK_DISCOVERY_PROFILE,
  MOCK_NOTIFICATION_PREFERENCES,
  MOCK_POLICYLENS_ANALYSES,
  MOCK_RECOMMENDATION_RUN,
  MOCK_VOICE_STATUS,
  SYNTHETIC_ADVISORS,
  SYNTHETIC_CUSTOMER_ACTIVITY,
  SYNTHETIC_PRODUCTS,
} from "@/services/mock-data";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useOnboardingStore.getState().resetOnboardingSession();
  useCustomerWorkspaceStore.getState().resetCustomerWorkspace();
});

function renderDashboard(
  overrides?: Partial<React.ComponentProps<typeof DashboardSummaryGrid>>,
) {
  return render(
    <DashboardSummaryGrid
      serviceMode="mock"
      session={null}
      profile={MOCK_DISCOVERY_PROFILE}
      latestRun={MOCK_CALCULATION_RUN}
      products={SYNTHETIC_PRODUCTS}
      recommendationRun={MOCK_RECOMMENDATION_RUN}
      policyAnalyses={MOCK_POLICYLENS_ANALYSES}
      advisors={SYNTHETIC_ADVISORS}
      sampleSlots={MOCK_ADVISOR_SLOTS}
      voiceStatus={MOCK_VOICE_STATUS}
      notificationPrefs={MOCK_NOTIFICATION_PREFERENCES}
      syntheticActivity={SYNTHETIC_CUSTOMER_ACTIVITY}
      {...overrides}
    />,
  );
}

describe("Stage F2-B Redesigned Customer Workspace Dashboard (PROD-006)", () => {
  it("recreates the Target Image 2 layout, sidebar, animated hero, snapshot bar, Explore NaviSuRe cards, and secondary panels with zero 404 anchors", async () => {
    const user = userEvent.setup({ delay: null });
    renderDashboard();

    expect(screen.getByTestId("customer-dashboard-grid")).toBeInTheDocument();
    expect(screen.getByTestId("hero-family-banner")).toBeInTheDocument();
    expect(screen.getByTestId("hero-road-particles-canvas")).toBeInTheDocument();
    expect(screen.getByTestId("workspace-ambient-particles-canvas")).toBeInTheDocument();
    expect(screen.getByTestId("sidebar-lighthouse-visual")).toBeInTheDocument();

    // Hidden visual scrollbar & non-interfering canvas pointer guards
    const nav = screen.getByTestId("customer-workspace-nav");
    expect(nav.className).toContain("nsr-scrollbar-none");
    expect(nav.className).toContain("overflow-y-auto");
    expect(screen.getByTestId("workspace-ambient-particles-canvas").className).toContain(
      "pointer-events-none",
    );

    // All 4 Explore NaviSuRe card illustrations host dedicated confined particle layers
    for (const canvasId of [
      "explore-particles-financial-health",
      "explore-particles-find-insurance",
      "explore-particles-futureshield",
      "explore-particles-policylens",
    ]) {
      const cardCanvas = screen.getByTestId(canvasId);
      expect(cardCanvas).toBeInTheDocument();
      expect(cardCanvas.className).toContain("pointer-events-none");
    }

    expect(screen.getByRole("heading", { level: 1, name: /Welcome back, Aarav!/i })).toBeInTheDocument();

    // Protection Snapshot Bar + full itemized modal inspection (strictly derived from MOCK_CALCULATION_RUN)
    const snapshot = screen.getByTestId("widget-hlv-protection-gap");
    expect(snapshot).toHaveTextContent("Synthetic Demo (Illustrative)");
    expect(snapshot).toHaveTextContent("₹2.15 Cr");
    expect(snapshot).toHaveTextContent("₹2,15,00,000");
    expect(snapshot).toHaveTextContent("₹2.04 Cr");
    expect(snapshot).toHaveTextContent("₹2,03,50,000");
    expect(snapshot).toHaveTextContent("₹1.83 Cr");
    expect(snapshot).toHaveTextContent("₹1,83,50,000");
    expect(snapshot).toHaveTextContent("0.0.0-f0-mock-fixture");

    // 4 Explore NaviSuRe cards + 3 secondary cards
    expect(screen.getByTestId("widget-financial-health-card")).toHaveTextContent("My Financial Health");
    expect(screen.getByTestId("widget-recommendations")).toHaveTextContent("NaviDemo Shield Plan 1");
    expect(screen.getByTestId("widget-futureshield")).toHaveTextContent("FutureShield");
    expect(screen.getByTestId("widget-policylens")).toHaveTextContent(
      "Unknown / Requires Human Review",
    );
    expect(screen.getByTestId("widget-advisors-appointments")).toHaveTextContent(
      "15 Synthetic Advisors",
    );
    expect(screen.getByTestId("widget-notifications-channels")).toHaveTextContent(
      "Voice AI provider is not connected yet",
    );
    expect(screen.getByTestId("widget-quick-privacy")).toHaveTextContent(
      "3 of 8 Consents Granted",
    );

    // Every rendered anchor points only to implemented routes or in-page landmarks
    const allowedHrefs = new Set([
      "/",
      "/dashboard",
      "/needs-analysis",
      "/needs-analysis/scenarios",
      "/future-shield",
      "/products",
      "/compare",
      "/recommendations",
      "/policy-lens",
      "/onboarding",
      "/onboarding/consent",
      "/settings/privacy",
      "/settings/account",
      "/settings/notifications",
      "/settings/security",
      "/advisors",
      "/appointments",
      "/advisor-ai",
      "/voice",
      "/notifications",
      "/education",
      "/faq",
      "/login",
      "/register",
      "#main-content",
      "#protection-snapshot",
    ]);
    const hrefs = Array.from(document.querySelectorAll("a")).map((a) => a.getAttribute("href") ?? "");
    expect(hrefs.every((h) => allowedHrefs.has(h))).toBe(true);
    expect(hrefs).toContain("/settings/privacy");
    expect(hrefs).toContain("/onboarding/consent");
    expect(hrefs).toContain("/settings/account");

    // Sidebar and bottom privacy card wire directly to F2-C routes (never F2-C Upcoming modals)
    expect(screen.getByTestId("widget-quick-privacy")).toHaveAttribute("href", "/settings/privacy");
    expect(screen.getByTestId("widget-quick-privacy")).not.toHaveTextContent(/F2-C Upcoming/i);
    expect(screen.getByTestId("customer-desktop-sidebar")).not.toHaveTextContent(/F2-C Upcoming/i);

    // Top-right profile popover exposes live F2-C settings & consent routes
    await user.click(screen.getByTestId("topbar-profile-trigger"));
    const profileDialog = await screen.findByRole("dialog", { name: "Account and session menu" });
    expect(profileDialog.querySelector('a[href="/onboarding/consent"]')).not.toBeNull();
    expect(profileDialog.querySelector('a[href="/settings/privacy"]')).not.toBeNull();
    expect(profileDialog.querySelector('a[href="/settings/account"]')).not.toBeNull();
    expect(screen.queryByTestId("feature-preview-modal")).not.toBeInTheDocument();
    await user.keyboard("{Escape}");

    // View Full Analysis, Compare Scenarios, My Financial Health, Recommendations, and PolicyLens link directly
    expect(screen.getByTestId("view-full-analysis-btn")).toHaveAttribute("href", "/needs-analysis");
    expect(screen.getByTestId("snapshot-compare-scenarios-link")).toHaveAttribute(
      "href",
      "/needs-analysis/scenarios",
    );
    expect(screen.getByTestId("widget-financial-health-card")).toHaveAttribute("href", "/needs-analysis");
    expect(screen.getByTestId("widget-futureshield")).toHaveAttribute("href", "/future-shield");
    expect(screen.getByTestId("widget-recommendations")).toHaveAttribute("href", "/recommendations");
    expect(screen.getByTestId("widget-policylens")).toHaveAttribute("href", "/policy-lens");
    expect(screen.getByTestId("customer-desktop-sidebar")).not.toHaveTextContent(/Stage F4 · Upcoming/i);

    expect(screen.getByTestId("widget-advisors-appointments")).toHaveAttribute("href", "/advisors");
    expect(screen.getByTestId("widget-notifications-channels")).toHaveAttribute(
      "href",
      "/notifications",
    );
    expect(screen.getByTestId("customer-desktop-sidebar")).not.toHaveTextContent(/Stage F5/i);
    expect(screen.getByTestId("customer-desktop-sidebar")).not.toHaveTextContent(/Stage F6/i);
  }, 15000);

  it("reflects in-session onboarding data without coercing Unknown coverage into ₹0", () => {
    act(() => {
      const store = useOnboardingStore.getState();
      store.updateSectionFields("personal", {
        fullName: { value: "Meera Nair", status: "known" },
        occupation: { value: "Product Lead", status: "known" },
      });
      store.updateSectionFields("protection", {
        hasEmployerLifeInsurance: { value: true, status: "known" },
        approximateCoverageAmountInr: { value: null, status: "unknown" },
      });
    });

    renderDashboard();

    expect(screen.getByRole("heading", { level: 1, name: /Welcome back, Meera!/i })).toBeInTheDocument();
    expect(screen.getByTestId("widget-discovery-completion")).toHaveTextContent(
      "4 of 26 shared fields addressed",
    );
    expect(screen.getByTestId("widget-discovery-completion")).toHaveTextContent(
      "Unknown (customer does not currently know — never treated as ₹0)",
    );
  });

  it("handles missing fixture runs honestly and isolates widget errors via DashboardWidgetBoundary", async () => {
    renderDashboard({
      latestRun: null,
      recommendationRun: null,
      policyAnalyses: [],
    });

    expect(screen.getByTestId("widget-hlv-protection-gap")).toHaveTextContent(
      /No calculation snapshot available/i,
    );

    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    let shouldThrow = true;
    function FlakyWidget() {
      if (shouldThrow) throw new Error("Simulated card error");
      return <p>Recovered Widget Content</p>;
    }

    const user = userEvent.setup({ delay: null });
    render(
      <DashboardWidgetBoundary widgetTitle="Snapshot Strip">
        <FlakyWidget />
      </DashboardWidgetBoundary>,
    );

    expect(screen.getByTestId("widget-error-snapshot-strip")).toHaveTextContent(
      "Snapshot Strip unavailable",
    );
    shouldThrow = false;
    await user.click(screen.getByRole("button", { name: /Retry Widget/i }));
    expect(screen.getByText("Recovered Widget Content")).toBeInTheDocument();
    consoleSpy.mockRestore();
  }, 15000);
});
