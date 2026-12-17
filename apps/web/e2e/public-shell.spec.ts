import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.describe("Stage F1.2.2 Public Landing Shell", () => {
  test("mounts PublicShell, sticky header, AmbientNavigationCanvas, anchor links, and working auth entry points", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      sessionStorage.setItem("nsr_intro_seen_v1", "true");
    });

    await page.goto("/");

    // Public header replaces F0 workspace bar on /
    await expect(page.getByRole("navigation", { name: "Workspace route groups" })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Public landing navigation" })).toBeVisible();
    await expect(page.getByTestId("ambient-navigation-canvas")).toBeVisible();

    // Only one Replay Intro control exists (frozen IntroGate's authoritative trigger)
    await expect(page.getByRole("button", { name: "Replay Intro" })).toHaveCount(1);

    // Sticky scroll adaptation
    await page.evaluate(() => window.scrollTo(0, 120));
    await expect(page.locator("header")).toHaveClass(/shadow-xs/);

    // Anchor scroll clearance check
    await page.getByRole("link", { name: "Trust & Transparency" }).first().click();
    await expect(page.locator("#trust")).toBeInViewport();

    // Auth CTA navigation preserves Stage F0 auth shells
    await page.locator("header").getByRole("link", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { level: 1, name: "Sign in to NaviSuRe" })).toBeVisible();

    await page.goto("/");
    await page.locator("header").getByRole("link", { name: "Get Started" }).click();
    await expect(page).toHaveURL(/\/register$/);
    await expect(page.getByRole("heading", { level: 1, name: "Create your NaviSuRe account" })).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("handles MobileNavDrawer keyboard focus/Escape, locale notice, zero overflow, and WCAG 2.2 AA on mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.addInitScript(() => {
      sessionStorage.setItem("nsr_intro_seen_v1", "true");
    });
    await page.goto("/");

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);

    await page.setViewportSize({ width: 390, height: 844 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(mobileOverflow).toBe(false);

    await page.getByRole("button", { name: "Open navigation menu" }).click();
    const drawer = page.getByRole("dialog");
    await expect(drawer).toBeVisible();

    await drawer.getByRole("button", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await drawer.getByLabel("Language").selectOption("hi");
    await expect(page.getByTestId("locale-active-notice")).toContainText(/हिन्दी|Hindi/i);

    const drawerAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(drawerAxe.violations).toEqual([]);

    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
  });
});
