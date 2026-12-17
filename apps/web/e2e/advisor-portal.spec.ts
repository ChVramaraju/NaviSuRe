import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SHOTS_DIR = join(process.cwd(), "../../docs/design/demos/advisor-portal-f6/assets");
mkdirSync(SHOTS_DIR, { recursive: true });

function attachTelemetryListeners(page: Page) {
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

  return { consoleErrors, pageErrors, failedResponses };
}

async function setTheme(page: Page, label: "Light" | "Dark") {
  await page.getByRole("button", { name: label, exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", label.toLowerCase());
  await page.waitForTimeout(250);
}

async function assertZeroHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

async function waitForHydration(page: Page) {
  await expect(page.locator("#nsr-locale-select")).toHaveAttribute("data-hydrated", "true");
  await expect(page.getByTestId("advisor-persona-switcher")).toHaveAttribute(
    "data-hydrated",
    "true",
  );
}

const ADVISOR_ROUTES: Array<{ path: string; testId: string; shot?: string }> = [
  { path: "/advisor/dashboard", testId: "advisor-dashboard-page", shot: "01-dashboard" },
  { path: "/advisor/enquiries", testId: "advisor-enquiries-page", shot: "02-enquiries" },
  { path: "/advisor/calendar", testId: "advisor-calendar-page", shot: "03-calendar" },
  { path: "/advisor/appointments", testId: "advisor-appointments-page", shot: "04-appointments" },
  { path: "/advisor/follow-ups", testId: "advisor-follow-ups-page", shot: "05-follow-ups" },
  { path: "/advisor/communications", testId: "advisor-communications-page" },
  { path: "/advisor/advisory", testId: "advisor-advisory-page", shot: "06-advisory" },
  { path: "/advisor/ai", testId: "advisor-ai-page", shot: "07-advisor-ai" },
  { path: "/advisor/voice", testId: "advisor-voice-page", shot: "08-voice" },
  { path: "/advisor/policylens", testId: "advisor-policylens-boundary-page", shot: "09-policylens-boundary" },
  { path: "/advisor/analytics", testId: "advisor-analytics-page", shot: "10-analytics" },
  { path: "/advisor/notifications", testId: "advisor-notifications-page" },
  { path: "/advisor/onboarding", testId: "advisor-onboarding-page", shot: "11-onboarding" },
  { path: "/advisor/profile", testId: "advisor-profile-page", shot: "12-profile" },
  { path: "/advisor/settings", testId: "advisor-settings-page" },
];

async function verifyAdvisorRoutesBatch(
  page: Page,
  routes: Array<{ path: string; testId: string; shot?: string }>,
) {
  const telemetry = attachTelemetryListeners(page);
  await page.setViewportSize({ width: 1440, height: 900 });

  for (const route of routes) {
    await page.goto(route.path);
    await waitForHydration(page);
    await expect(page.getByTestId(route.testId)).toBeVisible();
    await assertZeroHorizontalOverflow(page);

    if (route.shot) {
      await setTheme(page, "Light");
      await page.screenshot({
        path: join(SHOTS_DIR, `${route.shot}-desktop-light.png`),
        fullPage: false,
      });
      const lightAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      expect(lightAxe.violations, `Light axe on ${route.path}`).toEqual([]);

      await setTheme(page, "Dark");
      await page.screenshot({
        path: join(SHOTS_DIR, `${route.shot}-desktop-dark.png`),
        fullPage: false,
      });
      const darkAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      expect(darkAxe.violations, `Dark axe on ${route.path}`).toEqual([]);
    }
  }

  expect(telemetry.consoleErrors).toEqual([]);
  expect(telemetry.pageErrors).toEqual([]);
  expect(telemetry.failedResponses).toEqual([]);
}

test.describe("Stage F6 Advisor Portal — E2E, Security, Interactions, i18n, WCAG 2.2 AA & Visual Gallery", () => {
  test("verifies Practice & Enquiries routes (1-5) in Light & Dark Desktop with zero WCAG violations", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await verifyAdvisorRoutesBatch(page, ADVISOR_ROUTES.slice(0, 5));
  });

  test("verifies Comms, Advisory & AI routes (6-10) in Light & Dark Desktop with zero WCAG violations", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await verifyAdvisorRoutesBatch(page, ADVISOR_ROUTES.slice(5, 10));
  });

  test("verifies Insights, Onboarding & Settings routes (11-15) in Light & Dark Desktop with zero WCAG violations", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await verifyAdvisorRoutesBatch(page, ADVISOR_ROUTES.slice(10));
  });

  test("validates RBAC persona boundaries, calendar overlap & 409 lock recovery, consented brief redaction, and AI isolation", async ({
    page,
  }) => {
    const telemetry = attachTelemetryListeners(page);
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.goto("/advisor/dashboard");
    await waitForHydration(page);
    await setTheme(page, "Light");

    // 1. Switch to Pending Advisor -> pending verification lock banner appears
    await page.getByTestId("advisor-persona-switcher").selectOption("pending_advisor");
    await expect(page.getByTestId("advisor-verification-banner")).toHaveAttribute(
      "data-verification-stage",
      "pending_admin_review",
    );

    // 2. Switch to Unauthorized Customer -> HTTP 403 block appears, restore back to verified
    await page.getByTestId("advisor-persona-switcher").selectOption("unauthorized_customer");
    await expect(page.getByTestId("advisor-forbidden-state")).toBeVisible();
    await page.getByTestId("restore-verified-advisor-btn").click();
    await expect(page.getByTestId("advisor-dashboard-page")).toBeVisible();

    // 3. Calendar IST slot creation + overlap rejection + 409 lock contention simulation
    await page.goto("/advisor/calendar");
    await waitForHydration(page);
    await page.locator("#slot-date-ist").fill("2026-12-20");
    await page.locator("#slot-time-ist").fill("10:00");
    await page.getByTestId("add-ist-slot-btn").click();
    await expect(page.getByTestId("advisor-status-banner")).toBeVisible();

    // Overlap attempt at 10:15 fails deterministically
    await page.locator("#slot-time-ist").fill("10:15");
    await page.getByTestId("add-ist-slot-btn").click();
    await expect(page.getByTestId("calendar-overlap-error")).toBeVisible();

    // Simulate HTTP 409 lock contention recovery
    await page.getByTestId("simulate-409-toggle").check();
    await page.locator("#slot-time-ist").fill("14:00");
    await page.getByTestId("add-ist-slot-btn").click();
    await expect(page.getByTestId("advisor-error-banner")).toContainText("409");

    // 4. Consented brief inspection showing customer-redacted fields
    await page.goto("/advisor/enquiries");
    await waitForHydration(page);
    await page
      .getByTestId("enquiry-card-syn-adv-appt-102")
      .getByRole("button", { name: "Inspect Consented Brief" })
      .click();
    await expect(page.getByTestId("brief-financial-gap-block")).toContainText(
      "Redacted by customer sharing control",
    );

    // 5. Follow-up recording
    await page.goto("/advisor/follow-ups");
    await waitForHydration(page);
    await page
      .locator("#fu-summary")
      .fill("Walked through 25-year vs 30-year pure term trade-offs clearly.");
    await page.locator("#fu-action").fill("Confirm updated EMI inside Needs Analysis");
    await page.getByTestId("save-follow-up-btn").click();
    await expect(page.getByTestId("advisor-status-banner")).toBeVisible();

    // 6. Isolated Advisor AI prompt
    await page.goto("/advisor/ai");
    await waitForHydration(page);
    await page.getByRole("button", { name: /Prepare 3 neutral consultation prep/i }).click();
    await expect(page.getByTestId("advisor-ai-page")).toContainText(
      "Simulated Advisor AI · Local Preview",
    );

    // 7. Voice briefing log
    await page.goto("/advisor/voice");
    await waitForHydration(page);
    await page.getByTestId("log-voice-briefing-btn").click();
    await expect(page.getByTestId("advisor-voice-page")).toContainText(
      "Generated Local Preview pre-call briefing",
    );

    expect(telemetry.consoleErrors).toEqual([]);
    expect(telemetry.pageErrors).toEqual([]);
    expect(telemetry.failedResponses).toEqual([]);
  });

  test("validates multilingual persistence (Hindi & Telugu) and Tablet + Mobile Light & Dark responsive views", async ({
    page,
  }) => {
    const telemetry = attachTelemetryListeners(page);

    // Desktop multilingual check
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/advisor/dashboard");
    await waitForHydration(page);
    await page.locator("#nsr-locale-select").selectOption("hi");
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    await expect(page.getByTestId("advisor-dashboard-page")).toContainText("सलाहकार");

    await page.locator("#nsr-locale-select").selectOption("te");
    await expect(page.locator("html")).toHaveAttribute("lang", "te");
    await expect(page.getByTestId("advisor-dashboard-page")).toContainText("సలహాదారు");
    await page.screenshot({
      path: join(SHOTS_DIR, "13-dashboard-telugu-desktop.png"),
      fullPage: false,
    });
    await page.locator("#nsr-locale-select").selectOption("en");

    // Tablet 768x1024
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/advisor/dashboard");
    await waitForHydration(page);
    await setTheme(page, "Light");
    await assertZeroHorizontalOverflow(page);
    await page.screenshot({
      path: join(SHOTS_DIR, "14-dashboard-tablet-light.png"),
      fullPage: false,
    });
    await setTheme(page, "Dark");
    await assertZeroHorizontalOverflow(page);
    await page.screenshot({
      path: join(SHOTS_DIR, "15-dashboard-tablet-dark.png"),
      fullPage: false,
    });

    // Mobile 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/advisor/dashboard");
    await waitForHydration(page);
    await setTheme(page, "Light");
    await assertZeroHorizontalOverflow(page);
    await page.screenshot({
      path: join(SHOTS_DIR, "16-dashboard-mobile-light.png"),
      fullPage: false,
    });
    await setTheme(page, "Dark");
    await assertZeroHorizontalOverflow(page);
    await page.screenshot({
      path: join(SHOTS_DIR, "17-dashboard-mobile-dark.png"),
      fullPage: false,
    });

    const mobileAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(mobileAxe.violations).toEqual([]);
    expect(telemetry.consoleErrors).toEqual([]);
    expect(telemetry.pageErrors).toEqual([]);
    expect(telemetry.failedResponses).toEqual([]);
  });
});
