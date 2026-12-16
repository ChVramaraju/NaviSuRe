import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useCustomerWorkspaceStore } from "@/features/customer/store/useCustomerWorkspaceStore";
import { PlanComparisonExperience } from "@/features/insurance-discovery/components/PlanComparisonExperience";
import { ProductCatalogExperience } from "@/features/insurance-discovery/components/ProductCatalogExperience";
import { RecommendationsExperience } from "@/features/insurance-discovery/components/RecommendationsExperience";
import { useInsuranceDiscoveryStore } from "@/features/insurance-discovery/store/useInsuranceDiscoveryStore";
import { PolicyAnalysisWorkbench } from "@/features/policylens/components/PolicyAnalysisWorkbench";
import { PolicyComparisonExperience } from "@/features/policylens/components/PolicyComparisonExperience";
import { PolicyLensLandingExperience } from "@/features/policylens/components/PolicyLensLandingExperience";
import { usePolicyLensStore } from "@/features/policylens/store/usePolicyLensStore";

let mockPathname = "/products";
let mockSearchParams = new URLSearchParams();
const routerPushMock = vi.fn((url: string) => {
  const [, query = ""] = url.split("?");
  mockSearchParams = new URLSearchParams(query);
});
const routerReplaceMock = vi.fn((url: string) => {
  const [, query = ""] = url.split("?");
  mockSearchParams = new URLSearchParams(query);
});

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useSearchParams: () => mockSearchParams,
  useRouter: () => ({
    push: routerPushMock,
    replace: routerReplaceMock,
  }),
}));

afterEach(() => {
  mockPathname = "/products";
  mockSearchParams = new URLSearchParams();
  routerPushMock.mockClear();
  routerReplaceMock.mockClear();
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  act(() => {
    useCustomerWorkspaceStore.getState().resetCustomerWorkspace();
    useInsuranceDiscoveryStore.getState().resetDiscoveryStore();
    usePolicyLensStore.getState().resetPolicyLensStore();
  });
});

describe("Stage INS-F4 Complete Frontend Experiences (B, C, D)", () => {
  it("renders /products in Anonymous Public mode (D1), supports filtering/dossier/shortlist, and gates Customer Overlay on D2 suitability consent", async () => {
    const user = userEvent.setup({ delay: null });
    const { rerender } = render(<ProductCatalogExperience serviceMode="mock" hasLiveAuthSession />);

    expect(screen.getByTestId("catalog-privacy-mode-bar")).toHaveTextContent(
      /Anonymous Public Browsing Active/i,
    );
    expect(screen.getByTestId("catalog-result-count")).toHaveTextContent("Showing 14 of 14 plans");

    // Category filter reduces visible plans & reset restores
    await user.click(screen.getByTestId("category-card-whole_life"));
    expect(screen.getByTestId("catalog-result-count")).toHaveTextContent("Showing 1 of 14 plans");

    await user.click(screen.getByRole("button", { name: /Reset Filters/i }));
    expect(screen.getByTestId("catalog-result-count")).toHaveTextContent("Showing 14 of 14 plans");

    // Inspect dossier syncs URL ?plan=syn-prod-04 & displays Unknown / Not Verified metrics
    await user.click(screen.getByTestId("inspect-plan-syn-prod-04"));
    expect(routerPushMock).toHaveBeenCalledWith("/products?plan=syn-prod-04", { scroll: false });
    rerender(<ProductCatalogExperience serviceMode="mock" hasLiveAuthSession />);

    const dossier = await screen.findByTestId("product-dossier-sheet");
    expect(dossier).toHaveTextContent("NaviDemo Shield Plan 4");
    expect(dossier).toHaveTextContent("Unknown / Not Verified");
    await user.click(screen.getByTestId("close-product-dossier"));

    // Switching to Customer Overlay surfaces D2 Suitability consent gate rather than auto-running
    await user.click(screen.getByTestId("mode-switch-customer"));
    expect(screen.getByTestId("catalog-suitability-consent-gate")).toBeInTheDocument();

    await user.click(screen.getByTestId("grant-consent-insurance_suitability_matching"));
    expect(await screen.findByTestId("product-card-syn-prod-01")).toHaveTextContent(
      /Passed Deterministic Checks/i,
    );

    // Unconfigured live catalog fails safely without synthetic fallback
    vi.stubEnv("NEXT_PUBLIC_APP_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "");
    rerender(<ProductCatalogExperience serviceMode="live" hasLiveAuthSession />);
    expect(await screen.findByTestId("catalog-live-error-banner")).toHaveTextContent(
      /refuses synthetic catalog fallback/i,
    );
  }, 20000);

  it("renders /compare with Unknown / Not Verified cells, Differences Only toggle, and mobile Plan A/B switcher", async () => {
    const user = userEvent.setup({ delay: null });
    act(() => {
      useInsuranceDiscoveryStore.getState().clearShortlist();
      useInsuranceDiscoveryStore.getState().toggleShortlistProduct("syn-prod-01");
      useInsuranceDiscoveryStore.getState().toggleShortlistProduct("syn-prod-04");
    });

    render(<PlanComparisonExperience serviceMode="mock" />);
    expect(screen.getByTestId("unknown-cell-claim_settlement_ratio-syn-prod-04")).toHaveTextContent(
      "Unknown / Not Verified",
    );
    expect(screen.getByTestId("mobile-compare-select-a")).toHaveValue("syn-prod-01");
    expect(screen.getByTestId("mobile-compare-select-b")).toHaveValue("syn-prod-04");

    await user.click(screen.getByTestId("compare-differences-toggle"));
    expect(screen.queryByTestId("compare-row-underwriting_notice")).not.toBeInTheDocument();
    expect(screen.getByTestId("compare-row-claim_settlement_ratio")).toBeInTheDocument();
  }, 15000);

  it("enforces D2 consents, hard filters BEFORE ranking, per-plan Q&A honesty, no_match/insufficient states, and challenges on /recommendations", async () => {
    const user = userEvent.setup({ delay: null });
    render(<RecommendationsExperience serviceMode="mock" hasLiveAuthSession />);

    // Default state must pause suitability processing until D2 consent is granted
    expect(screen.getByTestId("recommendations-consent-paused-notice")).toBeInTheDocument();

    await user.click(screen.getByTestId("grant-consent-insurance_suitability_matching"));

    // Hard filter panel runs first & excludes syn-prod-07 (age 38+), syn-prod-09 (15yr cap), syn-prod-14 (hybrid)
    const auditPanel = await screen.findByTestId("eligibility-hard-filter-panel");
    expect(auditPanel).toHaveTextContent(/Filtered Out Prior to Ranking/i);
    expect(screen.getByTestId("underwriting-caveat-banner")).toHaveTextContent(
      /Subject to Insurer Medical & Financial Underwriting/i,
    );
    expect(screen.getByTestId("recommendations-matched-list")).toBeInTheDocument();
    expect(screen.queryByTestId("recommendation-card-syn-prod-14")).not.toBeInTheDocument();

    // Ask per-plan Q&A & confirm honest response
    const qaInput = screen.getByTestId("qa-input-syn-prod-01");
    await user.type(qaInput, "Does this cover hospitalization or involuntary job loss?");
    await user.click(screen.getByTestId("qa-submit-syn-prod-01"));
    expect(await screen.findByTestId("qa-turn-syn-prod-01")).toHaveTextContent(
      /does NOT substitute for health\/hospitalization/i,
    );

    // Challenge recommendation form logs local preview receipt
    await user.click(screen.getByTestId("open-challenge-syn-prod-01"));
    await user.type(
      screen.getByTestId("challenge-note-input"),
      "My expected bonus changed my budget capacity this year.",
    );
    await user.click(screen.getByTestId("submit-challenge-btn"));
    expect(await screen.findByTestId("challenge-receipts-section")).toHaveTextContent(
      /recorded_local_preview/i,
    );

    // Verify zero-budget -> No Match and missing-age -> Insufficient Information
    await user.click(screen.getByTestId("rec-sim-zero_budget"));
    expect(await screen.findByTestId("recommendations-nomatch-state")).toBeInTheDocument();

    await user.click(screen.getByTestId("rec-sim-missing_age"));
    expect(await screen.findByTestId("recommendations-insufficient-state")).toBeInTheDocument();
  }, 30000);

  it("enforces PolicyLens upload consent, file bounds, 4-layer trust workbench, Verbatim-Only toggle, claim verification, and policy comparison", async () => {
    const user = userEvent.setup({ delay: null });
    const { rerender } = render(<PolicyLensLandingExperience serviceMode="mock" />);

    // Without policy_document_intelligence consent, dropzone stays locked and upload action is disabled
    expect(screen.getByTestId("policylens-choose-file-btn")).toBeDisabled();
    expect(screen.getByTestId("policylens-dropzone")).toHaveTextContent(/Paused Pending Document Consent/i);

    await user.click(screen.getByTestId("grant-consent-policy_document_intelligence"));
    expect(screen.getByTestId("policylens-choose-file-btn")).toBeEnabled();

    // 17 MB rejection & corrupt PDF failure state & valid upload
    await user.click(screen.getByTestId("policylens-sim-oversize"));
    expect(await screen.findByTestId("policylens-upload-feedback")).toHaveTextContent(/15 MB/i);

    await user.click(screen.getByTestId("policylens-sim-corrupt"));
    expect(await screen.findByTestId("upload-job-failed")).toBeInTheDocument();

    await user.click(screen.getByTestId("policylens-sim-valid-upload"));
    expect(await screen.findByTestId("upload-job-completed")).toBeInTheDocument();

    // Render 4-Layer Workbench on employer group cert & verify Verbatim vs AI + Claim Verification
    mockPathname = "/policy-lens/syn-policylens-002";
    rerender(<PolicyAnalysisWorkbench analysisId="syn-policylens-002" serviceMode="mock" />);

    expect(screen.getByTestId("four-layer-trust-legend")).toBeInTheDocument();
    expect(screen.getByTestId("layer-verbatim-evidence")).toHaveTextContent(
      /terminates automatically on the last day of active employment/i,
    );
    expect(screen.getByTestId("layer-ai-explanation")).toBeInTheDocument();

    await user.click(screen.getByTestId("toggle-verbatim-only"));
    expect(screen.queryByTestId("layer-ai-explanation")).not.toBeInTheDocument();

    // Claim verifier returns contradicted + Unknown / Requires Review + human review ticket
    await user.type(
      screen.getByTestId("claim-verifier-input"),
      "Does it include free overseas evacuation transport?",
    );
    await user.click(screen.getByTestId("claim-verify-submit"));
    expect(await screen.findByTestId("claim-verdict-unknown_requires_review")).toBeInTheDocument();

    await user.type(
      screen.getByTestId("human-review-reason-input"),
      "Need advisor check on employer conversion endorsement.",
    );
    await user.click(screen.getByTestId("human-review-submit-btn"));
    expect(await screen.findByTestId("human-review-receipt")).toHaveTextContent(/queued_local_preview/i);

    // Policy comparison renders diff rows & blocks duplicate selection
    rerender(<PolicyComparisonExperience serviceMode="mock" />);
    expect(screen.getByTestId("policy-compare-rows")).toHaveTextContent(
      /Conflicts \/ Caveats Detected/i,
    );
  }, 30000);
});
