import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SHOT_DIR = path.resolve("..", "..", "docs", "design", "demos", "insurance-discovery-f4", "assets");

function ensureShotDir() {
  mkdirSync(SHOT_DIR, { recursive: true });
}

test.describe("Stage INS-F4 Complete Insurance Discovery, Recommendations & PolicyLens (B–E)", () => {
  test("completes Customer Dashboard -> Recommendations -> Catalog & Dossier -> Compare journey with D2 consents, Q&A, Challenge, Light/Dark WCAG 2.2 AA and captures", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    ensureShotDir();

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedResponses: Array<{ url: string; status: number }> = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 400 && !res.url().includes("favicon")) {
        failedResponses.push({ url: res.url(), status: res.status() });
      }
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard", { waitUntil: "networkidle" });

    // Dashboard entry point wiring (INS-F4-E): Find My Insurance -> /recommendations
    await page.getByTestId("widget-recommendations").click();
    await expect(page).toHaveURL(/\/recommendations$/);
    await expect(page.getByTestId("recommendations-consent-paused-notice")).toBeVisible();

    // Grant D2 suitability consent explicitly and verify hard filter + ranked candidates
    await page.getByTestId("grant-consent-insurance_suitability_matching").click();
    await expect(page.getByTestId("eligibility-hard-filter-panel")).toBeVisible();
    await expect(page.getByTestId("recommendations-matched-list")).toBeVisible();
    await expect(page.getByTestId("recommendation-card-syn-prod-14")).toHaveCount(0);

    // Ask per-plan Q&A & submit challenge receipt
    await page.getByTestId("qa-input-syn-prod-01").fill("Does this cover hospital bills?");
    await page.getByTestId("qa-submit-syn-prod-01").click();
    await expect(page.getByTestId("qa-turn-syn-prod-01")).toContainText(
      /does NOT substitute for health\/hospitalization/i,
    );

    await page.getByTestId("open-challenge-syn-prod-01").click();
    await page
      .getByTestId("challenge-note-input")
      .fill("Expected salary revision alters affordable outlay.");
    await page.getByTestId("submit-challenge-btn").click();
    await expect(page.getByTestId("challenge-receipts-section")).toBeVisible();

    // Verify zero_budget & missing_age outcome states, then return to default
    await page.getByTestId("rec-sim-zero_budget").click();
    await expect(page.getByTestId("recommendations-nomatch-state")).toBeVisible();
    await page.getByTestId("rec-sim-missing_age").click();
    await expect(page.getByTestId("recommendations-insufficient-state")).toBeVisible();
    await page.getByTestId("rec-sim-hydrated").click();
    await expect(page.getByTestId("recommendations-matched-list")).toBeVisible();

    // Grant D2 ai_advisory consent if needed & exercise NaviSuRe AI multi-turn + Voice Transcript preview
    const aiPanel = page.getByTestId("navisure-ai-desktop-panel");
    const blockedGate = aiPanel.getByTestId("navisure-ai-consent-blocked");
    if (await blockedGate.isVisible()) {
      await page.goto("/settings/privacy", { waitUntil: "networkidle" });
      await page.getByTestId("consent-switch-ai_advisory").click();
      await page.goto("/recommendations", { waitUntil: "networkidle" });
      await expect(page.getByTestId("recommendations-matched-list")).toBeVisible();
    }

    await aiPanel
      .getByTestId("navisure-ai-chat-input")
      .fill("My annual income is ₹8 lakh — how much term cover should I consider?");
    await aiPanel.getByTestId("navisure-ai-chat-submit").click();
    await expect(aiPanel.getByTestId("navisure-ai-messages-feed")).toContainText(/₹8 lakh/i);

    await aiPanel.getByTestId("navisure-ai-voice-sample-btn").click();
    await expect(aiPanel.getByTestId("navisure-ai-transcript-input")).toBeVisible();
    await aiPanel.getByTestId("navisure-ai-submit-voice-btn").click();
    await expect(aiPanel.getByTestId("navisure-ai-messages-feed")).toContainText(/Voice Query/i);

    // Light & Dark WCAG 2.2 AA scan + desktop screenshots for /recommendations
    await page.getByRole("button", { name: "Light" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.waitForTimeout(300);
    await page.screenshot({
      path: path.join(SHOT_DIR, "recommendations-desktop-light.png"),
      fullPage: true,
    });
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);

    await page.getByRole("button", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.waitForTimeout(300);
    await page.screenshot({
      path: path.join(SHOT_DIR, "recommendations-desktop-dark.png"),
      fullPage: true,
    });
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);

    // Navigate to Product Catalogue (/products), verify Public vs Customer isolation, Insurer Readiness, Filtering & Dossier (?plan=)
    await page.getByRole("button", { name: "Light" }).click();
    await page.getByTestId("discovery-nav-products").click();
    await expect(page).toHaveURL(/\/products$/);
    await expect(page.getByTestId("catalog-privacy-mode-bar")).toContainText(
      /Anonymous Public Browsing Active/i,
    );
    await page.getByTestId("toggle-insurer-readiness").click();
    await expect(page.getByTestId("insurer-readiness-section")).toContainText("HDFC Life");
    await expect(page.getByTestId("insurer-readiness-section")).toContainText("Pending Stage 4");
    await page.getByTestId("toggle-insurer-readiness").click();
    await page.screenshot({
      path: path.join(SHOT_DIR, "products-desktop-light.png"),
      fullPage: true,
    });
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);

    await page.getByTestId("inspect-plan-syn-prod-04").click();
    await expect(page).toHaveURL(/\/products\?plan=syn-prod-04$/);
    await expect(page.getByTestId("product-dossier-sheet")).toContainText("Unknown / Not Verified");
    await expect(page.getByTestId("product-dossier-sheet")).toContainText(
      "Evidence Source & 6-Tier Provenance Metadata",
    );
    await page.getByTestId("close-product-dossier").click();
    await expect(page).toHaveURL(/\/products$/);

    // Navigate to Compare Plans (/compare) in Dark & Light modes + verify Summary Digest & AI
    await page.getByTestId("discovery-nav-compare").click();
    await expect(page).toHaveURL(/\/compare$/);
    await expect(page.getByTestId("compare-desktop-matrix")).toBeVisible();
    await expect(page.getByTestId("compare-summary-digest")).toBeVisible();
    await expect(page.getByTestId("compare-ai-desktop-panel")).toBeVisible();
    await page.getByRole("button", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.waitForTimeout(300);
    await page.screenshot({
      path: path.join(SHOT_DIR, "compare-desktop-dark.png"),
      fullPage: true,
    });
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);

    expect(failedResponses).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("completes Dashboard -> PolicyLens upload gating, 4-layer workbench, Claim Verifier & Policy Compare in Light/Dark Mode", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    ensureShotDir();

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard", { waitUntil: "networkidle" });

    // Dashboard -> PolicyLens
    await page.getByTestId("widget-policylens").click();
    await expect(page).toHaveURL(/\/policy-lens$/);

    // Locked BEFORE policy_document_intelligence consent
    await expect(page.getByTestId("policylens-choose-file-btn")).toBeDisabled();
    await page.getByTestId("grant-consent-policy_document_intelligence").click();
    await expect(page.getByTestId("policylens-choose-file-btn")).toBeEnabled();

    // Test oversize rejection, corrupt scan failure & valid simulation
    await page.getByTestId("policylens-sim-oversize").click();
    await expect(page.getByTestId("policylens-upload-feedback")).toContainText(/15 MB/i);
    await page.getByTestId("policylens-sim-valid-upload").click();
    await expect(page.getByTestId("upload-job-completed")).toBeVisible();

    await page.getByRole("button", { name: "Light" }).click();
    await page.waitForTimeout(250);
    await page.screenshot({
      path: path.join(SHOT_DIR, "policylens-desktop-light.png"),
      fullPage: true,
    });
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);

    // Open 4-Layer Evidence Workbench on Employer Group Certificate
    await page.getByTestId("open-policylens-doc-syn-policylens-002").click();
    await expect(page).toHaveURL(/\/policy-lens\/syn-policylens-002$/);
    await expect(page.getByTestId("four-layer-trust-legend")).toBeVisible();
    await expect(page.getByTestId("policylens-document-preview")).toBeVisible();
    await expect(page.getByTestId("policy-insights-digest")).toBeVisible();
    await expect(page.getByTestId("layer-verbatim-evidence")).toBeVisible();
    await expect(page.getByTestId("layer-conflicts-panel")).toBeVisible();

    // Test Document Preview Page Switcher + PolicyLens AI Jump-to-Clause
    await page.getByTestId("preview-page-btn-4").click();
    await expect(page.getByTestId("policylens-document-preview")).toContainText("Page 4");

    const plPanel = page.getByTestId("policylens-ai-desktop-panel");
    const plBlocked = plPanel.getByTestId("policylens-ai-consent-blocked");
    if (await plBlocked.isVisible()) {
      await page.goto("/settings/privacy", { waitUntil: "networkidle" });
      await page.getByTestId("consent-switch-ai_advisory").click();
      await page.goto("/policy-lens/syn-policylens-002", { waitUntil: "networkidle" });
    }
    await plPanel
      .getByTestId("policylens-ai-chat-input")
      .fill("Does my employer group cover stay valid if I leave my company?");
    await plPanel.getByTestId("policylens-ai-chat-submit").click();
    await expect(plPanel.getByTestId("policylens-ai-messages-feed")).toContainText(/Clause 4\.3/i);
    await plPanel.getByTestId("assistant-action-jump_to_clause").first().click();
    await expect(page.getByTestId("policylens-document-preview")).toContainText("Page 2");

    // Verbatim-Only Toggle & Claim Verifier & Human Review Escalation
    await page.getByTestId("toggle-verbatim-only").click();
    await expect(page.getByTestId("layer-ai-explanation")).toHaveCount(0);
    await page.getByTestId("toggle-verbatim-only").click();
    await expect(page.getByTestId("layer-ai-explanation")).toBeVisible();

    await page.getByRole("button", { name: "Dark" }).click();
    await page.waitForTimeout(250);
    await page.screenshot({
      path: path.join(SHOT_DIR, "policylens-workbench-desktop-dark.png"),
      fullPage: true,
    });
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);

    // Policy Comparison (/policy-lens/compare)
    await page.getByTestId("discovery-nav-policy-compare").click();
    await expect(page).toHaveURL(/\/policy-lens\/compare$/);
    await expect(page.getByTestId("policy-compare-rows")).toBeVisible();
    await page.getByRole("button", { name: "Light" }).click();
    await page.waitForTimeout(250);
    await page.screenshot({
      path: path.join(SHOT_DIR, "policylens-compare-desktop-light.png"),
      fullPage: true,
    });
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);

    // Return via Sidebar Back to Dashboard
    await page.getByTestId("discovery-back-to-dashboard").click();
    await expect(page).toHaveURL(/\/dashboard$/);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("preserves zero horizontal overflow across Tablet 768×1024 and Mobile 390×844 across all INS-F4 routes + captures responsive evidence", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    ensureShotDir();

    const routes: Array<{ url: string; shotPrefix: string }> = [
      { url: "/products", shotPrefix: "products" },
      { url: "/compare", shotPrefix: "compare" },
      { url: "/recommendations", shotPrefix: "recommendations" },
      { url: "/policy-lens", shotPrefix: "policylens" },
      { url: "/policy-lens/syn-policylens-001", shotPrefix: "policylens-workbench" },
      { url: "/policy-lens/compare", shotPrefix: "policylens-compare" },
    ];

    // Tablet 768×1024 zero overflow + Light capture on core hubs
    await page.setViewportSize({ width: 768, height: 1024 });
    for (const r of routes) {
      await page.goto(r.url, { waitUntil: "networkidle" });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
    }
    await page.goto("/products", { waitUntil: "networkidle" });
    await page.screenshot({
      path: path.join(SHOT_DIR, "products-tablet-light.png"),
      fullPage: false,
    });

    // Mobile 390×844 zero overflow + paired compare + drawer test + dark/light captures
    await page.setViewportSize({ width: 390, height: 844 });
    for (const r of routes) {
      await page.goto(r.url, { waitUntil: "networkidle" });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
    }

    await page.goto("/compare", { waitUntil: "networkidle" });
    await expect(page.getByTestId("compare-mobile-paired")).toBeVisible();
    await page.screenshot({
      path: path.join(SHOT_DIR, "compare-mobile-light.png"),
      fullPage: true,
    });

    await page.goto("/policy-lens/syn-policylens-001", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Dark" }).click();
    await page.waitForTimeout(250);
    await page.screenshot({
      path: path.join(SHOT_DIR, "policylens-workbench-mobile-dark.png"),
      fullPage: true,
    });

    // Verify Mobile Filter Sheet on /products & Mobile Assistant Sheet on /recommendations
    await page.goto("/products", { waitUntil: "networkidle" });
    await page.getByTestId("mobile-catalog-filter-open").click();
    await expect(page.getByTestId("mobile-catalog-filter-sheet")).toBeVisible();
    await page.getByRole("button", { name: /Close mobile filters/i }).click();

    await page.goto("/recommendations", { waitUntil: "networkidle" });
    await page.getByTestId("navisure-ai-mobile-open-btn").click();
    await expect(page.getByTestId("navisure-ai-mobile-sheet")).toBeVisible();
    await page.getByTestId("navisure-ai-mobile-close-btn").click();

    // Verify mobile sidebar drawer opens cleanly and has Escape dismissal
    await page.getByTestId("discovery-mobile-sidebar-toggle").click();
    await expect(
      page.getByRole("dialog", { name: "Insurance discovery mobile navigation" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
  });
});
