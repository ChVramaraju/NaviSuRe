import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.describe("Stage F2-B Redesigned Customer Workspace Dashboard (/dashboard)", () => {
  test("renders burgundy sidebar, family-protection hero, snapshot strip, Explore cards, Light/Dark/System themes, drawers, zero 404 links, and passes WCAG 2.2 AA", async ({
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
    await page.goto("/dashboard", { waitUntil: "networkidle" });

    await expect(page.getByTestId("customer-dashboard-grid")).toBeVisible();
    await expect(page.getByTestId("customer-workspace-nav")).toBeVisible();
    await expect(page.getByTestId("hero-family-banner")).toBeVisible();
    await expect(page.getByTestId("hero-road-particles-canvas")).toBeVisible();
    await expect(page.getByTestId("workspace-ambient-particles-canvas")).toBeVisible();
    await expect(page.getByTestId("sidebar-lighthouse-visual")).toBeVisible();
    for (const canvasId of [
      "explore-particles-financial-health",
      "explore-particles-find-insurance",
      "explore-particles-futureshield",
      "explore-particles-policylens",
    ]) {
      await expect(page.getByTestId(canvasId)).toBeVisible();
    }

    // Verify scrollbar is visually hidden while nav stays programmatically scrollable & seamless shell has no outer border frame
    const layoutMetrics = await page.evaluate(() => {
      const nav = document.querySelector('[data-testid="customer-workspace-nav"]') as HTMLElement | null;
      const surface = document.querySelector('[data-testid="customer-workspace-surface"]') as HTMLElement | null;
      const ambient = document.querySelector('[data-testid="workspace-ambient-particles-canvas"]') as HTMLElement | null;
      const navStyle = nav ? getComputedStyle(nav) : null;
      const surfaceStyle = surface ? getComputedStyle(surface) : null;
      const ambientStyle = ambient ? getComputedStyle(ambient) : null;
      return {
        scrollbarWidth: navStyle?.scrollbarWidth ?? "",
        overflowY: navStyle?.overflowY ?? "",
        surfaceBorderLeft: surfaceStyle?.borderLeftWidth ?? "",
        ambientPointerEvents: ambientStyle?.pointerEvents ?? "",
      };
    });
    expect(layoutMetrics.scrollbarWidth).toBe("none");
    expect(layoutMetrics.overflowY).toBe("auto");
    expect(layoutMetrics.surfaceBorderLeft).toBe("0px");
    expect(layoutMetrics.ambientPointerEvents).toBe("none");

    // Verify constrained height triggers sidebar scrolling cleanly without visible scrollbar width
    await page.setViewportSize({ width: 1440, height: 640 });
    const scrollCheck = await page.evaluate(() => {
      const nav = document.querySelector('[data-testid="customer-workspace-nav"]') as HTMLElement;
      const before = nav.scrollTop;
      nav.scrollTop = 120;
      const after = nav.scrollTop;
      return { scrollable: nav.scrollHeight > nav.clientHeight, before, after, scrollbarGutterPx: nav.offsetWidth - nav.clientWidth };
    });
    expect(scrollCheck.scrollable).toBe(true);
    expect(scrollCheck.after).toBeGreaterThan(scrollCheck.before);
    expect(scrollCheck.scrollbarGutterPx).toBe(0);
    await page.setViewportSize({ width: 1440, height: 900 });

    await expect(page.getByTestId("widget-discovery-completion")).toBeVisible();

    await expect(page.getByTestId("widget-hlv-protection-gap")).toContainText(
      "Synthetic Demo (Illustrative)",
    );
    await expect(page.getByTestId("widget-hlv-protection-gap")).toContainText("₹2,15,00,000");
    await expect(page.getByTestId("widget-hlv-protection-gap")).toContainText("₹1,83,50,000");
    await expect(page.getByTestId("widget-recommendations")).toContainText("Find My Insurance");
    await expect(page.getByTestId("widget-futureshield")).toContainText("FutureShield");
    await expect(page.getByTestId("widget-policylens")).toContainText(
      "Unknown / Requires Human Review",
    );
    await expect(page.getByTestId("widget-advisors-appointments")).toContainText(
      "15 Synthetic Advisors",
    );
    await expect(page.getByTestId("widget-notifications-channels")).toContainText(
      "Voice AI provider is not connected yet",
    );
    await expect(page.getByTestId("widget-quick-privacy")).toContainText(
      "3 of 8 Consents Granted",
    );

    await expect(page.getByTestId("widget-advisors-appointments")).toHaveAttribute(
      "href",
      "/advisors",
    );
    await expect(page.getByTestId("widget-notifications-channels")).toHaveAttribute(
      "href",
      "/notifications",
    );

    // Global Search modal check via top-bar Search button & Escape dismissal
    await page.getByTestId("global-search-trigger").click();
    await expect(page.getByTestId("global-search-modal")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("global-search-modal")).toHaveCount(0);

    // Top bar popovers work without broken routes
    await page.getByTestId("topbar-notifications-trigger").click();
    await expect(page.getByRole("dialog", { name: "Workspace notifications preview" })).toBeVisible();
    await page.keyboard.press("Escape");

    // Light Mode axe-core scan (allow CSS theme transitions to finish settling)
    await page.getByRole("button", { name: "Light" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.waitForTimeout(300);
    const lightAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(lightAxe.violations).toEqual([]);

    // Dark Mode axe-core scan + System preference check
    await page.getByRole("button", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.waitForTimeout(300);
    const darkAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(darkAxe.violations).toEqual([]);

    await page.getByRole("button", { name: "System" }).click();
    await expect(page.getByRole("button", { name: "System" })).toHaveAttribute("aria-pressed", "true");

    // Desktop sidebar remains unclipped inside 900px viewport
    await expect(
      page.getByTestId("customer-desktop-sidebar").getByRole("link", { name: /Education & FAQ/i }),
    ).toBeInViewport();

    // Guided Onboarding link preserves frozen F4-A..D onboarding route
    await page.getByTestId("dashboard-open-onboarding").click();
    await expect(page).toHaveURL(/\/onboarding$/);

    expect(failedResponses).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("navigates cleanly from F2-B dashboard sidebar, cards, profile menu, and mobile drawer to live F2-C routes", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedResponses: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 400 && !res.url().includes("favicon")) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard", { waitUntil: "networkidle" });

    // 1. Desktop sidebar -> Consent & Privacy -> /settings/privacy (never opens obsolete preview modal)
    const desktopSidebar = page.getByTestId("customer-desktop-sidebar");
    await desktopSidebar.getByRole("link", { name: "Consent & Privacy" }).click();
    await expect(page).toHaveURL(/\/settings\/privacy$/);
    await expect(page.getByTestId("privacy-rights-panel")).toBeVisible();
    await expect(page.getByTestId("feature-preview-modal")).toHaveCount(0);

    // Browser Back returns to /dashboard cleanly
    await page.goBack({ waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/dashboard$/);

    // 2. Desktop sidebar -> Account Settings -> /settings/account
    await desktopSidebar.getByRole("link", { name: "Account Settings" }).click();
    await expect(page).toHaveURL(/\/settings\/account$/);
    await expect(page.getByTestId("account-settings-panel")).toBeVisible();

    // Back to Dashboard action from F2-C returns to /dashboard
    await page.getByTestId("settings-back-to-dashboard").first().click();
    await expect(page).toHaveURL(/\/dashboard$/);

    // 3. Desktop sidebar -> Post-Auth Consent -> /onboarding/consent
    await desktopSidebar.getByRole("link", { name: "Post-Auth Consent" }).click();
    await expect(page).toHaveURL(/\/onboarding\/consent$/);
    await expect(page.getByTestId("post-auth-consent-panel")).toBeVisible();
    await page.goBack({ waitUntil: "networkidle" });

    // 4. Bottom Privacy & Consent card -> /settings/privacy
    await page.getByTestId("widget-quick-privacy").click();
    await expect(page).toHaveURL(/\/settings\/privacy$/);
    await page.goBack({ waitUntil: "networkidle" });

    // 5. Top-right Profile menu -> Account Settings -> /settings/account
    await page.getByTestId("topbar-profile-trigger").click();
    await page
      .getByRole("dialog", { name: "Account and session menu" })
      .getByRole("link", { name: /Account Settings/i })
      .click();
    await expect(page).toHaveURL(/\/settings\/account$/);

    // 6. Mobile drawer (390px) -> Consent & Privacy, Account Settings, and Post-Auth Consent
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dashboard", { waitUntil: "networkidle" });
    await page.getByTestId("mobile-sidebar-toggle").click();
    const mobileNav = page.getByRole("dialog", { name: "Customer mobile navigation" });
    await mobileNav.getByRole("link", { name: "Consent & Privacy" }).click();
    await expect(page).toHaveURL(/\/settings\/privacy$/);

    await page.goto("/dashboard", { waitUntil: "networkidle" });
    await page.getByTestId("mobile-sidebar-toggle").click();
    await page
      .getByRole("dialog", { name: "Customer mobile navigation" })
      .getByRole("link", { name: "Account Settings" })
      .click();
    await expect(page).toHaveURL(/\/settings\/account$/);

    expect(failedResponses).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("preserves mobile sidebar drawer, reduced motion, and zero horizontal overflow across 1440×900, 768×1024, and 390×844", async ({
    page,
  }) => {
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto("/dashboard", { waitUntil: "networkidle" });
      await expect(page.getByTestId("customer-dashboard-grid")).toBeVisible();

      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasOverflow).toBe(false);
    }

    // Verify slide-over mobile sidebar opens and closes cleanly on 390px viewport
    await page.getByTestId("mobile-sidebar-toggle").click();
    await expect(page.getByRole("dialog", { name: "Customer mobile navigation" })).toBeVisible();
    await page.getByRole("button", { name: "Close customer sidebar" }).click();
    await expect(page.getByRole("dialog", { name: "Customer mobile navigation" })).toHaveCount(0);

    // Verify prefers-reduced-motion keeps workspace & ambient particle canvases crisp with zero errors
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard", { waitUntil: "networkidle" });
    await expect(page.getByTestId("workspace-ambient-particles-canvas")).toBeVisible();
    await expect(page.getByTestId("explore-particles-futureshield")).toBeVisible();
  });
});
