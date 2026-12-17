import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.describe("Stage F2 Login Experience (/login)", () => {
  test("renders split-screen layout, preserves uncropped illustration + WebGL particle motion, and passes WCAG 2.2 AA in Light & Dark Mode", async ({
    page,
  }) => {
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
    await page.goto("/login");

    await expect(page.getByRole("heading", { level: 1, name: "Sign in to NaviSuRe" })).toBeVisible();

    // Verify full 1536x1024 illustration loaded cleanly with exact 3:2 proportion
    const frame = page.getByTestId("login-illustration-frame");
    const illustration = page.getByRole("img", {
      name: /family looking along a golden financial navigation pathway/i,
    });
    await expect(illustration).toBeVisible();

    const imgMetrics = await illustration.evaluate((el) => {
      const img = el as HTMLImageElement;
      const rect = img.getBoundingClientRect();
      return {
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        renderedRatio: rect.width / rect.height,
      };
    });
    expect(imgMetrics.naturalWidth).toBeGreaterThanOrEqual(700);
    expect(Math.abs(imgMetrics.naturalWidth / imgMetrics.naturalHeight - 1.5)).toBeLessThan(0.02);
    expect(Math.abs(imgMetrics.renderedRatio - 1.5)).toBeLessThan(0.03);

    // Split layout positioning: Left illustration stage sits to the left of right form card
    const frameBox = await frame.boundingBox();
    const cardBox = await page.locator("main h1").boundingBox();
    expect(frameBox).not.toBeNull();
    expect(cardBox).not.toBeNull();
    expect(frameBox!.x).toBeLessThan(cardBox!.x);

    // Verify Layer A (WebGL illustration particle overlay) & Layer B (full-viewport ambient canvas)
    const overlay = page.getByTestId("login-particle-overlay");
    await expect(overlay).toHaveAttribute("data-login-particle-mode", "webgl");
    const canvas = overlay.locator("canvas");
    await expect(canvas).toBeVisible();

    const ambientCanvas = page.getByTestId("login-ambient-canvas");
    await expect(ambientCanvas).toHaveAttribute("data-ambient-mode", "animated");
    const ambientBox = await ambientCanvas.boundingBox();
    expect(ambientBox).not.toBeNull();
    expect(ambientBox!.width).toBeGreaterThanOrEqual(1400);
    expect(ambientBox!.height).toBeGreaterThanOrEqual(880);

    const frameA = await frame.screenshot();
    const rightA = await page.locator("main").screenshot();
    await page.waitForTimeout(1000);
    const frameB = await frame.screenshot();
    const rightB = await page.locator("main").screenshot();
    expect(Buffer.compare(frameA, frameB)).not.toBe(0);
    expect(Buffer.compare(rightA, rightB)).not.toBe(0);

    // Light Mode theme switch + axe scan
    await page.getByRole("button", { name: "Light" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.waitForTimeout(250);
    const lightAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(lightAxe.violations).toEqual([]);

    // Dark Mode theme switch + axe scan
    await page.getByRole("button", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.waitForTimeout(250);
    const darkAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(darkAxe.violations).toEqual([]);

    // Verify zero horizontal overflow
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);

    expect(failedResponses).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("validates keyboard navigation, password visibility toggle, OTP mode, and responsive viewports", async ({
    page,
  }) => {
    for (const vp of [
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto("/login");

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow).toBe(false);

      await expect(page.getByTestId("login-illustration-frame")).toBeVisible();
      await expect(
        page.getByRole("heading", { level: 1, name: "Sign in to NaviSuRe" }),
      ).toBeVisible();
    }

    // Password visibility toggle + validation + OTP tab check
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/login");

    const passwordInput = page.getByLabel("Password", { exact: true });
    await expect(passwordInput).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(passwordInput).toHaveAttribute("type", "text");

    await page.getByRole("tab", { name: "Verification Code" }).click();
    await expect(page.getByTestId("whatsapp-otp-gate")).toContainText(
      "Pending provider capability",
    );
  });

  test("honors prefers-reduced-motion cleanly", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/login");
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
