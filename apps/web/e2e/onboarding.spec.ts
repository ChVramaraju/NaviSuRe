import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.describe("Stage F4-A Voice-First Assistant & Shared Ambient Onboarding (/onboarding)", () => {
  test("mounts shared ambient canvas across Welcome, Manual, Voice-First Orb & Review views, keeps typed fallback secondary, preserves state, and passes WCAG 2.2 AA in Light & Dark Mode", async ({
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

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");
    await page.getByTestId("dashboard-open-onboarding").click();
    await expect(page).toHaveURL(/\/onboarding$/);

    // Screen 1 Welcome Board + shared AmbientNavigationCanvas
    await page.getByRole("button", { name: "Light" }).click();
    await page.waitForTimeout(250);
    await expect(page.getByTestId("ambient-navigation-canvas")).toHaveAttribute(
      "data-ambient-mode",
      "animated",
    );
    await expect(
      page.getByRole("heading", { level: 1, name: /tell us about your life context/i }),
    ).toBeVisible();
    await expect(page.getByTestId("onboarding-choice-text")).toBeVisible();
    await expect(page.getByTestId("onboarding-choice-voice")).toBeVisible();

    // Q3 corrected workspace environment labels visible cleanly
    await expect(page.getByText(/Local Preview Environment \(MOCK MODE\)/i)).toBeVisible();
    await expect(page.getByText("Synthetic Preview Mode")).toBeVisible();
    await expect(page.getByText(/NaviSuRe Workspace Shell/i)).toBeVisible();

    const welcomeLightAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(welcomeLightAxe.violations).toEqual([]);

    // Option A: Manual Personal & Family forms with preserved ambient backdrop
    await page.getByTestId("choose-text-onboarding").click();
    await expect(page.getByTestId("manual-onboarding-shell")).toBeVisible();
    await expect(page.getByTestId("ambient-navigation-canvas")).toBeVisible();
    await expect(page.getByTestId("personal-profile-form")).toBeVisible();
    await expect(page.getByText("0 of 26 total fields captured")).toBeVisible();

    await page.getByLabel("Full name").fill("Aarav Sharma");
    await page.getByLabel("Date of birth", { exact: true }).fill("1992-05-14");
    await page.getByLabel("City and location").fill("Bengaluru");
    await page.getByLabel("Occupation").fill("Software Engineer");
    await page.getByLabel("Primary income source").fill("Monthly Salary");
    await page.getByTestId("personal-save-continue").click();

    await expect(
      page.getByRole("heading", { level: 1, name: "Family & Dependents" }),
    ).toBeVisible();
    await expect(page.getByTestId("family-dependents-form")).toBeVisible();
    await expect(page.getByText("7 of 26 total fields captured")).toBeVisible();

    // Complete Family & advance cleanly into Category C Responsibilities (F4-C)
    await page.getByLabel(/Enter total dependents count/i).fill("2");
    await page.getByRole("button", { name: "Spouse" }).click();
    await page.getByLabel(/Approximate dependent ages/i).fill("Spouse 31");
    await page.getByTestId("family-save-continue").click();

    await expect(page.getByTestId("financial-responsibilities-form")).toBeVisible();
    await expect(page.getByText("13 of 26 total fields captured")).toBeVisible();
    await page.getByLabel(/Monthly take-home or average/i).fill("60000");
    await page.getByLabel(/Essential groceries, rent/i).fill("32000");
    await page.getByLabel(/Outstanding balance/i).fill("2000000");
    await page.getByLabel("Unknown EMI").check();
    await page.getByLabel(/Key milestones to protect/i).fill("Child college fund");
    await page.getByLabel(/Horizon \(years\)/i).fill("12");
    await page.getByTestId("responsibilities-save-continue").click();

    // Category D Existing Protection: before save = 22/26; Save Protection Details = 26/26; Employer cover = Yes with Unknown sum assured (Q2)
    await expect(page.getByTestId("existing-protection-form")).toBeVisible();
    await expect(page.getByText("22 of 26 total fields captured")).toBeVisible();
    await page.getByRole("group", { name: "Employer life cover status" }).getByRole("button", { name: "Yes" }).click();
    await page.getByRole("button", { name: /Save Protection Details/i }).click();
    await expect(page.getByText("26 of 26 total fields captured")).toBeVisible();
    await page.getByTestId("protection-save-continue").click();

    // Shared Review Panel shows synchronized A-D answers, then switch to Voice Orb to inspect 26/26 & INR extraction
    await expect(page.getByTestId("shared-review-panel")).toBeVisible();
    await expect(page.getByTestId("shared-review-panel")).toContainText("₹60,000");
    await expect(page.getByTestId("shared-review-panel")).toContainText("₹20,00,000");
    await expect(page.getByTestId("shared-review-panel")).toContainText("Unknown (customer does not currently know — never treated as ₹0)");
    await page.getByRole("button", { name: /return to talk to navisure/i }).click();

    await expect(page.getByTestId("conversational-onboarding-shell")).toBeVisible();
    await expect(page.getByText("26 / 26 fields")).toBeVisible();
    await expect(page.getByTestId("navisure-voice-orb")).toHaveAttribute("data-voice-state", "idle");
    await expect(page.getByTestId("voice-orb-trigger")).toBeVisible();
    await expect(page.getByLabel(/optional typed answer/i)).toHaveCount(0);

    await page.getByTestId("toggle-typed-fallback").click();
    await page
      .getByLabel(/optional typed answer/i)
      .fill("I earn sixty thousand every month and have a home loan with twenty lakhs remaining.");
    await page.getByRole("button", { name: /^send$/i }).click();
    await expect(page.getByTestId("conversation-transcript")).toContainText(
      "twenty lakhs remaining",
    );
    await expect(page.getByTestId("pending-extractions-tray")).toBeVisible();

    const voiceLightAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(voiceLightAxe.violations).toEqual([]);

    // Back into Shared Review Panel in Dark Mode -> Q2 blocker -> resolve pending -> F4-D confirm & Local Preview submit -> /dashboard
    await page.getByRole("button", { name: /preview identical review panel/i }).click();
    await expect(page.getByTestId("shared-review-panel")).toBeVisible();
    await expect(page.getByTestId("shared-review-panel")).toContainText("Aarav Sharma");
    await expect(page.getByTestId("ambient-navigation-canvas")).toBeVisible();

    // Q2: Pending AI extractions block final confirmation until reviewed
    await expect(page.getByTestId("pending-extractions-blocker")).toBeVisible();
    await expect(page.getByTestId("confirm-submit-onboarding")).toBeDisabled();
    await page.getByTestId("resolve-pending-extractions-btn").click();
    await expect(page.getByTestId("conversational-onboarding-shell")).toBeVisible();

    const dismissButtons = page.getByRole("button", { name: "Dismiss" });
    while ((await dismissButtons.count()) > 0) {
      await dismissButtons.first().click();
    }

    await page.getByRole("button", { name: /preview identical review panel/i }).click();
    await expect(page.getByTestId("pending-extractions-blocker")).toHaveCount(0);
    await expect(page.getByTestId("confirm-submit-onboarding")).toBeEnabled();

    await page.getByRole("button", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.waitForTimeout(500);
    const reviewDarkAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(reviewDarkAxe.violations).toEqual([]);

    // Confirm attestation and submit Local Preview (Q3 -> /dashboard untouched)
    await page.getByTestId("confirmation-attestation-checkbox").check();
    await page.getByTestId("confirm-submit-onboarding").click();
    await expect(page.getByTestId("onboarding-confirmation-complete")).toBeVisible();
    await expect(page.getByTestId("onboarding-confirmation-complete")).toContainText(
      "Local Preview Only · No Live DB Write",
    );

    const confirmedDarkAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(confirmedDarkAxe.violations).toEqual([]);

    await page.getByTestId("continue-to-dashboard").click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByTestId("customer-dashboard-grid")).toBeVisible();
    await expect(page.getByTestId("widget-discovery-completion")).toBeVisible();

    expect(failedResponses).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("preserves zero horizontal overflow on mobile/tablet and switches ambient canvas to reduced-motion", async ({
    page,
  }) => {
    test.setTimeout(45_000);
    await page.emulateMedia({ reducedMotion: "reduce" });

    for (const vp of [
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto("/onboarding");

      await expect(page.getByTestId("ambient-navigation-canvas")).toHaveAttribute(
        "data-ambient-mode",
        "reduced-motion",
      );

      const welcomeOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(welcomeOverflow).toBe(false);

      await page.getByTestId("choose-voice-onboarding").click();
      await expect(page.getByTestId("navisure-voice-orb")).toBeVisible();

      const voiceOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(voiceOverflow).toBe(false);

      await page.getByRole("button", { name: /preview identical review panel/i }).click();
      await expect(page.getByTestId("shared-review-panel")).toBeVisible();

      const reviewOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(reviewOverflow).toBe(false);
    }
  });
});
