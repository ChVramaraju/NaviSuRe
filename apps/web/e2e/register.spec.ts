import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.describe("Stage F3 Complete Registration Experience (/register)", () => {
  test("completes full Step 1 -> Step 2 -> Step 3 -> Step 4 Ready journey, enforces WCAG 2.2 AA in Light & Dark Mode, and transitions safely to /dashboard", async ({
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
      if (res.status() >= 400) failedResponses.push({ url: res.url(), status: res.status() });
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/register");

    await expect(
      page.getByRole("heading", { level: 1, name: "Create your NaviSuRe account" }),
    ).toBeVisible();
    await expect(page.locator("main footer a")).toHaveCount(0);
    await expect(
      page.getByTestId("register-auth-card").getByRole("link", { name: "Sign in" }),
    ).toHaveAttribute("href", "/login");

    // Step 1 validation -> fill valid details -> advance to Step 2
    await page.getByRole("button", { name: "Light" }).click();
    await page.getByRole("button", { name: /continue to verification/i }).click();
    await expect(page.getByText("Enter your full name")).toBeVisible();

    await page.getByLabel("Full name").fill("Aarav Sharma");
    await page.getByLabel("Email address").fill("aarav.sharma@example.com");
    await page.getByLabel("Create password", { exact: true }).fill("SecurePass9");
    await page.getByRole("button", { name: /continue to verification/i }).click();

    // Step 2: Masked destination + honest Local Preview notice + OTP progression & simulated invalid/expired states
    await expect(
      page.getByRole("heading", { level: 1, name: "Verify your email address" }),
    ).toBeVisible();
    await expect(page.getByTestId("register-local-preview-notice")).toContainText(
      "No verification code was sent and no account was created",
    );

    const digit1 = page.getByLabel("Verification digit 1 of 6");
    const digit2 = page.getByLabel("Verification digit 2 of 6");
    await digit1.fill("4");
    await expect(digit2).toBeFocused();

    await page.getByRole("button", { name: "Simulate Invalid OTP" }).click();
    await expect(page.getByText("Simulated: Invalid verification code")).toBeVisible();

    const step2LightAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(step2LightAxe.violations).toEqual([]);

    await page.getByRole("button", { name: "Simulate Expired OTP" }).click();
    await expect(page.getByText("Simulated: Verification code expired")).toBeVisible();

    // Advance to Step 3 Consent via simulated preview control
    await page.getByRole("button", { name: /preview consent step \(simulated\)/i }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Privacy & Terms consent" }),
    ).toBeVisible();
    await expect(page.getByText("Simulated Preview (Unverified in Local Mode)")).toBeVisible();

    const checkbox = page.getByRole("checkbox");
    await expect(checkbox).not.toBeChecked();

    await page.getByRole("button", { name: /accept consent/i }).click();
    await expect(
      page.getByText("Please accept the Terms of Service and Privacy Policy to continue."),
    ).toBeVisible();

    // Open & close Privacy Policy dialog cleanly with zero 404 requests
    await page.getByRole("link", { name: "Privacy Policy" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Dark Mode Step 3 Consent axe check before accepting Consent
    await page.getByRole("button", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.waitForTimeout(250);
    const darkStep3Axe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(darkStep3Axe.violations).toEqual([]);

    // Accept Consent -> Step 4 Ready (Dark Mode)
    await checkbox.check();
    await page.getByRole("button", { name: /accept consent/i }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Registration preview complete" }),
    ).toBeVisible();
    await expect(page.getByTestId("register-step-success")).toContainText(
      "Preview Complete — No Account Created",
    );
    await expect(
      page.getByRole("link", { name: /continue to workspace preview/i }),
    ).toHaveAttribute("href", "/dashboard");

    const darkStep4Axe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(darkStep4Axe.violations).toEqual([]);

    // Step 4 Light Mode axe check
    await page.getByRole("button", { name: "Light" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.waitForTimeout(250);
    const lightStep4Axe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(lightStep4Axe.violations).toEqual([]);

    // Safe route transition into existing Stage F0 customer workspace (/dashboard)
    await page.getByRole("link", { name: /continue to workspace preview/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    expect(failedResponses).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("preserves zero horizontal overflow across all 4 steps on mobile and tablet and honors reduced motion", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    for (const vp of [
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
      { width: 360, height: 780 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto("/register");

      await page.getByLabel("Full name").fill("Meera Nair");
      await page.getByLabel("Email address").fill("meera@example.com");
      await page.getByLabel("Create password", { exact: true }).fill("SecurePass9");
      await page.getByRole("button", { name: /continue to verification/i }).click();

      await expect(
        page.getByRole("heading", { level: 1, name: "Verify your email address" }),
      ).toBeVisible();

      const step2Overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(step2Overflow).toBe(false);

      await page.getByRole("button", { name: /preview consent step \(simulated\)/i }).click();
      await expect(
        page.getByRole("heading", { level: 1, name: "Privacy & Terms consent" }),
      ).toBeVisible();

      const step3Overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(step3Overflow).toBe(false);

      await page.getByRole("checkbox").check();
      await page.getByRole("button", { name: /accept consent/i }).click();
      await expect(
        page.getByRole("heading", { level: 1, name: "Registration preview complete" }),
      ).toBeVisible();

      const step4Overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(step4Overflow).toBe(false);
    }

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/register");
    await expect(page.getByTestId("login-particle-overlay")).toHaveAttribute(
      "data-login-particle-mode",
      "reduced",
    );
    await expect(page.getByTestId("login-ambient-canvas")).toHaveAttribute(
      "data-ambient-mode",
      "reduced-motion",
    );
  });
});
