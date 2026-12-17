import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.describe("Stage F3 Financial Intelligence & FutureShield (FIN-001, FIN-002, FIN-003)", () => {
  test("navigates from /dashboard through Needs Analysis, Scenarios, and FutureShield with Light/Dark WCAG 2.2 AA compliance", async ({
    page,
  }) => {
    test.setTimeout(90_000);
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

    // 1. Dashboard Explore card / View Full Analysis -> /needs-analysis (FIN-001)
    await page.getByTestId("view-full-analysis-btn").click();
    await expect(page).toHaveURL(/\/needs-analysis$/);
    await expect(page.getByTestId("hlv-vs-needs-hero")).toBeVisible();
    await expect(page.getByTestId("needs-synthetic-demo-badge")).toContainText(
      "Synthetic Demo Calculation",
    );
    await expect(page.getByTestId("assets-liabilities-bridge-card")).toBeVisible();

    // Open supplemental drawer & preserve Unknown vs Explicitly ₹0
    await page.getByTestId("toggle-supplemental-inputs-btn").click();
    await expect(page.getByTestId("supplemental-engine-inputs-drawer")).toBeVisible();
    await page.getByTestId("supp-status-liquidSavings").selectOption("zero");
    await page.getByTestId("supp-status-annualPremiumBudget").selectOption("unknown");
    await expect(page.getByTestId("needs-stale-run-banner")).toBeVisible();

    // Switch history run -> extended 32y horizon
    await page.getByTestId("history-run-syn-calc-extended-003").click();
    await expect(page.getByTestId("needs-hlv-value")).toContainText("₹2.48 Cr");

    // Light + Dark WCAG 2.2 AA on /needs-analysis
    await page.getByRole("button", { name: "Light" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.waitForTimeout(500);
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);

    await page.getByRole("button", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.waitForTimeout(500);
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);

    // Refresh /needs-analysis directly
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByTestId("hlv-vs-needs-hero")).toBeVisible();

    // 2. Needs Analysis -> /needs-analysis/scenarios (FIN-002)
    await page.getByTestId("needs-to-scenarios-link").click();
    await expect(page).toHaveURL(/\/needs-analysis\/scenarios$/);
    await expect(page.getByTestId("coverage-vs-premium-chart-card")).toBeVisible();

    // Swap 35 yrs -> 25 yrs (max 4 tenures; non-fixture tenure) and verify explicit disclosure
    await page.getByTestId("scenario-tenure-chip-35").click();
    await page.getByTestId("scenario-tenure-chip-25").click();
    await page.getByTestId("run-scenario-compare-btn").click();
    await expect(page.getByTestId("unavailable-tenures-notice")).toContainText("25 yrs");

    // Save and delete snapshot
    await page.getByTestId("save-comparison-label-input").fill("E2E Budget Baseline");
    await page.getByTestId("save-comparison-btn").click();
    await expect(page.getByTestId("saved-scenarios-drawer")).toContainText("E2E Budget Baseline");
    await page.getByRole("button", { name: /Remove saved comparison E2E Budget Baseline/i }).click();
    await expect(page.getByTestId("saved-scenarios-drawer")).not.toContainText("E2E Budget Baseline");

    // Light + Dark WCAG 2.2 AA on /needs-analysis/scenarios
    await page.getByRole("button", { name: "Light" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.waitForTimeout(500);
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.waitForTimeout(500);
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);

    // 3. Scenarios -> /future-shield (FIN-003) & Dashboard entry verification
    await page.getByTestId("scenarios-to-futureshield-link").click();
    await expect(page).toHaveURL(/\/future-shield$/);
    await expect(page.getByTestId("futureshield-hypothetical-disclaimer")).toContainText(
      /Hypothetical Sensitivity Analysis Only/i,
    );
    await expect(page.getByTestId("futureshield-before-after-grid")).toBeVisible();

    // Select Combined Severe Stress preset & save run
    await page.getByTestId("futureshield-preset-combined_severe_stress").click();
    await page.getByTestId("save-futureshield-label-input").fill("E2E Severe Stress");
    await page.getByTestId("save-futureshield-btn").click();
    await expect(page.getByTestId("saved-stress-scenarios-list")).toContainText("E2E Severe Stress");

    // Light + Dark WCAG 2.2 AA on /future-shield
    await page.getByRole("button", { name: "Light" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.waitForTimeout(500);
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.waitForTimeout(500);
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);

    // Return to Dashboard via Back link and verify FutureShield card & Scenarios link work directly
    await page.getByTestId("futureshield-back-dashboard-link").click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.getByTestId("widget-futureshield").click();
    await expect(page).toHaveURL(/\/future-shield$/);
    await page.goBack({ waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.getByTestId("snapshot-compare-scenarios-link").click();
    await expect(page).toHaveURL(/\/needs-analysis\/scenarios$/);

    expect(failedResponses).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("gates Needs, Scenarios, and FutureShield cleanly when financial_analysis consent is revoked in /settings/privacy", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard", { waitUntil: "networkidle" });

    // Acknowledge platform notice in Post-Auth Consent first, then open Privacy Settings & revoke financial_analysis
    await page
      .getByTestId("customer-desktop-sidebar")
      .getByRole("link", { name: "Post-Auth Consent" })
      .click();
    await expect(page).toHaveURL(/\/onboarding\/consent$/);
    await page.getByTestId("consent-platform-ack-checkbox").check();
    await page.getByTestId("consent-save-button").click();
    await expect(page.getByTestId("consent-save-success")).toBeVisible();

    await page.getByTestId("settings-nav-privacy").click();
    await expect(page).toHaveURL(/\/settings\/privacy$/);

    const toggle = page.getByTestId("ledger-switch-financial_analysis");
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await page.getByTestId("privacy-save-consents-btn").click();
    await expect(page.getByTestId("privacy-consent-success")).toBeVisible();

    // Verify all 3 Stage F3 pages enforce consent gate when navigating from Privacy -> Needs -> Scenarios -> FutureShield
    await page.getByTestId("settings-back-to-dashboard").first().click();
    await expect(page).toHaveURL(/\/dashboard$/);

    // Clicking View Full Analysis or visiting /needs-analysis pauses safely
    await page.getByTestId("view-full-analysis-btn").click();
    await expect(page).toHaveURL(/\/needs-analysis$/);
    await expect(page.getByTestId("financial-consent-paused-banner")).toBeVisible();
    await expect(page.getByTestId("hlv-vs-needs-hero")).toHaveCount(0);

    await page.getByTestId("needs-to-scenarios-link").click();
    await expect(page.getByTestId("scenarios-consent-paused-banner")).toBeVisible();
    await expect(page.getByTestId("coverage-vs-premium-chart-card")).toHaveCount(0);

    await page.getByTestId("scenarios-to-futureshield-link").click();
    await expect(page.getByTestId("futureshield-consent-paused-banner")).toBeVisible();
    await expect(page.getByTestId("futureshield-before-after-grid")).toHaveCount(0);

    // Follow recovery link back to /settings/privacy & restore consent
    await page.getByTestId("futureshield-consent-recovery-link").click();
    await expect(page).toHaveURL(/\/settings\/privacy$/);
    await page.getByTestId("ledger-switch-financial_analysis").click();
    await page.getByTestId("privacy-save-consents-btn").click();
  });

  test("preserves zero horizontal overflow, mobile drawer navigation, and reduced-motion behavior across 1440×900, 768×1024, and 390×844", async ({
    page,
  }) => {
    for (const route of ["/needs-analysis", "/needs-analysis/scenarios", "/future-shield"]) {
      for (const vp of [
        { width: 1440, height: 900 },
        { width: 768, height: 1024 },
        { width: 390, height: 844 },
      ]) {
        await page.setViewportSize(vp);
        await page.goto(route, { waitUntil: "networkidle" });
        const hasOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(hasOverflow, `Overflow detected on ${route} at ${vp.width}x${vp.height}`).toBe(false);
      }
    }

    // Mobile drawer navigation between F3 pages & reduced motion
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/needs-analysis", { waitUntil: "networkidle" });
    await page.getByTestId("financial-mobile-sidebar-toggle").click();
    await expect(
      page.getByRole("dialog", { name: "Financial intelligence mobile navigation" }),
    ).toBeVisible();
    await page
      .getByRole("dialog", { name: "Financial intelligence mobile navigation" })
      .getByRole("link", { name: "FutureShield" })
      .click();
    await expect(page).toHaveURL(/\/future-shield$/);
  });
});
