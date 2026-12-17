import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.describe("Stage F2-C Independent Settings Shell (/onboarding/consent, /settings/privacy, /settings/account)", () => {
  test("completes cross-route consent, privacy revocation/export/deletion, account profile sync, dashboard return, and Light/Dark WCAG 2.2 AA", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedResponses: Array<{ url: string; status: number }> = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 400) failedResponses.push({ url: res.url(), status: res.status() });
    });

    // 1. Page 1 — Post-Authentication Consent (/onboarding/consent)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/onboarding/consent", { waitUntil: "networkidle" });

    await expect(page.getByTestId("customer-settings-shell")).toBeVisible();
    await expect(page.getByTestId("post-auth-consent-panel")).toBeVisible();
    await expect(page.getByTestId("workspace-ambient-particles-canvas")).toBeVisible();
    await expect(page.getByTestId("sidebar-lighthouse-visual")).toBeVisible();
    await expect(page.getByTestId("consent-switch-voice_calling")).toBeDisabled();
    await expect(page.getByTestId("consent-switch-whatsapp_notifications")).toBeDisabled();

    // Missing acknowledgment blocks save cleanly
    await page.getByTestId("consent-save-button").click();
    await expect(page.getByTestId("consent-validation-error")).toBeVisible();

    // Toggle sms_notifications ON (starts false in MOCK_CONSENTS), acknowledge baseline, save cleanly
    await page.getByTestId("consent-switch-sms_notifications").click();
    await page.getByTestId("consent-platform-ack-checkbox").check();
    await page.getByTestId("consent-save-button").click();
    await expect(page.getByTestId("consent-save-success")).toBeVisible();

    // Light & Dark WCAG 2.2 AA on /onboarding/consent
    await page.getByRole("button", { name: "Light" }).click();
    await page.waitForTimeout(250);
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);

    await page.getByRole("button", { name: "Dark" }).click();
    await page.waitForTimeout(250);
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);

    // Switch back to Light and navigate via sidebar into /settings/privacy
    await page.getByRole("button", { name: "Light" }).click();
    await page.waitForTimeout(200);
    await page.getByTestId("settings-nav-privacy").click();
    await expect(page).toHaveURL(/\/settings\/privacy$/);

    // 2. Page 2 — Privacy & Data Rights (/settings/privacy)
    await expect(page.getByTestId("privacy-rights-panel")).toBeVisible();
    // sms_notifications grant synced seamlessly from Page 1 -> Page 2; also test revocation here
    await expect(page.getByTestId("ledger-switch-sms_notifications")).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await page.getByTestId("ledger-switch-financial_analysis").click();
    await expect(page.getByTestId("ledger-switch-financial_analysis")).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await page.getByTestId("privacy-save-consents-btn").click();
    await expect(page.getByTestId("privacy-consent-success")).toBeVisible();

    // Generate partial JSON export & test deletion safeguard + withdrawal
    await page.getByTestId("privacy-generate-export-btn").click();
    await expect(page.getByTestId("privacy-export-json-preview")).toContainText(
      "local_preview_only",
    );

    await page.getByTestId("deletion-ack-checkbox").check();
    await page.getByTestId("deletion-phrase-input").fill("DELETE MY ACCOUNT");
    await page.getByTestId("deletion-submit-btn").click();
    await expect(page.getByTestId("privacy-deletion-receipt")).toContainText("preview-del-");
    await page.getByTestId("privacy-withdraw-deletion-btn").click();
    await expect(page.getByTestId("privacy-deletion-receipt")).toHaveCount(0);

    // Light & Dark WCAG 2.2 AA on /settings/privacy
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "Dark" }).click();
    await page.waitForTimeout(250);
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);

    // Navigate via sidebar to /settings/account
    await page.getByRole("button", { name: "Light" }).click();
    await page.waitForTimeout(200);
    await page.getByTestId("settings-nav-account").click();
    await expect(page).toHaveURL(/\/settings\/account$/);

    // 3. Page 3 — Account Settings (/settings/account)
    await expect(page.getByTestId("account-settings-panel")).toBeVisible();
    await page.getByTestId("account-full-name-input").fill("Ananya Deshmukh");
    await page.getByTestId("account-save-btn").click();
    await expect(page.getByTestId("account-save-success")).toBeVisible();
    await expect(page.getByTestId("settings-profile-pill")).toContainText("Ananya Deshmukh");

    // Verify locale selector updates cleanly without console errors
    await page.getByRole("combobox", { name: /Language/i }).selectOption("hi");
    await expect(page.getByTestId("account-locale-badge")).toContainText("HI");
    await page.locator("#nsr-locale-select").selectOption("en");

    // Light & Dark WCAG 2.2 AA on /settings/account
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "Dark" }).click();
    await page.waitForTimeout(250);
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);

    // Clear 1-click return to frozen /dashboard preserves session sync cleanly
    await page.getByTestId("settings-back-to-dashboard").click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByTestId("customer-dashboard-grid")).toBeVisible();

    expect(failedResponses).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("preserves responsive zero overflow, mobile navigation drawer, and reduced-motion fallbacks across all 3 F2-C pages", async ({
    page,
  }) => {
    const routes = ["/onboarding/consent", "/settings/privacy", "/settings/account"];
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      for (const route of routes) {
        await page.setViewportSize(vp);
        await page.goto(route, { waitUntil: "networkidle" });
        const hasOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(hasOverflow).toBe(false);
      }
    }

    // Mobile drawer open & Escape dismiss
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/settings/privacy", { waitUntil: "networkidle" });
    await page.getByTestId("settings-mobile-sidebar-toggle").click();
    await expect(
      page.getByRole("dialog", { name: "Customer settings mobile navigation" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("dialog", { name: "Customer settings mobile navigation" }),
    ).toHaveCount(0);

    // Reduced motion keeps workspace ambient and sparkle canvases visible without error
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/onboarding/consent", { waitUntil: "networkidle" });
    await expect(page.getByTestId("workspace-ambient-particles-canvas")).toBeVisible();
    await expect(page.getByTestId("settings-hero-sparkles-consent")).toBeVisible();
  });
});
