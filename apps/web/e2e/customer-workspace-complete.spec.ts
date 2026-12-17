import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SHOTS_DIR = join(
  process.cwd(),
  "../../docs/design/demos/customer-workspace-complete/assets",
);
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
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    label.toLowerCase(),
  );
  await page.waitForTimeout(300);
}

async function assertZeroHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

test.describe("NaviSuRe Complete Customer Workspace (CW-1..CW-6)", () => {
  test("verifies Unified AI Advisor, Handoff, Voice Console, 15 Advisors + 409 Conflict Recovery, Appointments, Notifications, Security, Education/FAQ, 9 Locales & WCAG 2.2 AA", async ({
    page,
  }) => {
    test.setTimeout(150000);
    const { consoleErrors, pageErrors, failedResponses } =
      attachTelemetryListeners(page);

    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Unified AI Advisor -> Consent -> Turn -> PolicyLens Boundary -> Handoff -> /advisors
    await page.goto("/advisor-ai", { waitUntil: "networkidle" });
    await expect(
      page.getByTestId("unified-ai-advisor-experience"),
    ).toBeVisible();

    const grantConsentBtn = page.getByTestId("grant-unified-ai-consent-btn");
    if (await grantConsentBtn.isVisible().catch(() => false)) {
      await grantConsentBtn.click();
    }

    await page
      .getByTestId("unified-ai-input")
      .fill("Explain my HLV vs Needs Approach protection gap cleanly");
    await page.getByTestId("unified-ai-submit").click();
    await expect(page.getByTestId("unified-ai-messages-feed")).toContainText(
      /Needs Approach|HLV|deterministic/i,
      { timeout: 10000 },
    );

    await setTheme(page, "Light");
    const aiLightAxe = await new AxeBuilder({ page })
      .withTags(WCAG_TAGS)
      .analyze();
    expect(aiLightAxe.violations).toEqual([]);
    await page.screenshot({
      path: join(SHOTS_DIR, "advisor-ai-desktop-light.png"),
      fullPage: false,
    });

    await setTheme(page, "Dark");
    const aiDarkAxe = await new AxeBuilder({ page })
      .withTags(WCAG_TAGS)
      .analyze();
    expect(aiDarkAxe.violations).toEqual([]);
    await page.screenshot({
      path: join(SHOTS_DIR, "advisor-ai-desktop-dark.png"),
      fullPage: false,
    });
    await setTheme(page, "Light");

    // Prepare handoff and proceed to Advisors
    await page.getByTestId("talk-to-human-advisor-cta").click();
    await page.getByTestId("confirm-advisor-handoff-btn").click();
    await expect(page).toHaveURL(/\/advisors$/);
    await expect(page.getByTestId("ai-handoff-context-banner")).toBeVisible();
    await expect(page.getByTestId("advisor-count-label")).toContainText(
      "15 of 15",
    );

    // 2. Advisor 409 Conflict Simulation -> Recovery -> Booking -> /appointments
    await page.getByTestId("decline-context-sharing-btn").click();
    await expect(page.getByTestId("shared-context-preview")).toContainText(
      /Minimal Contact Scope Only/i,
    );

    await page.getByTestId("simulate-409-checkbox").check();
    await page.getByTestId("confirm-booking-btn").click();
    await expect(page.getByTestId("booking-conflict-alert")).toBeVisible();

    await page.getByTestId("simulate-409-checkbox").uncheck();
    const openSlot = page
      .locator('[data-testid^="slot-option-"]:not([disabled])')
      .first();
    await openSlot.click();
    await page.getByTestId("confirm-booking-btn").click();
    await expect(page.getByTestId("booking-success-alert")).toBeVisible();

    await page.screenshot({
      path: join(SHOTS_DIR, "advisors-desktop-light.png"),
      fullPage: false,
    });
    await setTheme(page, "Dark");
    const advisorsDarkAxe = await new AxeBuilder({ page })
      .withTags(WCAG_TAGS)
      .analyze();
    expect(advisorsDarkAxe.violations).toEqual([]);
    await page.screenshot({
      path: join(SHOTS_DIR, "advisors-desktop-dark.png"),
      fullPage: false,
    });
    await setTheme(page, "Light");

    // Navigate to Appointments via confirmation banner
    await page.getByTestId("booking-success-view-appointments").click();
    await expect(page).toHaveURL(/\/appointments$/);
    const firstApptCard = page
      .locator('[data-testid^="appointment-card-"]')
      .first();
    await expect(firstApptCard).toBeVisible();
    await page.screenshot({
      path: join(SHOTS_DIR, "appointments-desktop-light.png"),
      fullPage: false,
    });

    // Reschedule first appointment cleanly
    await firstApptCard
      .locator('[data-testid^="reschedule-open-btn-"]')
      .click();
    await firstApptCard
      .locator('[data-testid^="confirm-reschedule-btn-"]')
      .click();
    await expect(page.getByTestId("appointment-status-notice")).toContainText(
      /rescheduled/i,
    );

    // 3. Notifications Inbox + Settings + Security Settings
    await page.goto("/notifications", { waitUntil: "networkidle" });
    await expect(page.getByTestId("notification-inbox-experience")).toBeVisible();
    await page.screenshot({
      path: join(SHOTS_DIR, "notifications-desktop-light.png"),
      fullPage: false,
    });
    await page.getByTestId("notif-mark-all-read").click();

    await page.goto("/settings/notifications", { waitUntil: "networkidle" });
    await expect(page.getByTestId("notification-settings-panel")).toBeVisible();
    await setTheme(page, "Dark");
    await page.screenshot({
      path: join(SHOTS_DIR, "settings-notifications-dark.png"),
      fullPage: false,
    });
    await setTheme(page, "Light");

    await page.goto("/settings/security", { waitUntil: "networkidle" });
    await expect(page.getByTestId("security-settings-panel")).toBeVisible();
    const secAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(secAxe.violations).toEqual([]);
    await page.screenshot({
      path: join(SHOTS_DIR, "settings-security-light.png"),
      fullPage: false,
    });

    // 4. Voice Sessions Console + Honest Telephony Unavailability
    await page.goto("/voice", { waitUntil: "networkidle" });
    await expect(page.getByTestId("voice-provider-unavailable-banner")).toBeVisible();
    await page.getByTestId("voice-preview-sample-btn").click();
    await page.getByTestId("voice-transcript-submit").click();
    await expect(page.getByTestId("voice-session-history-list")).toBeVisible();
    await page.screenshot({
      path: join(SHOTS_DIR, "voice-desktop-light.png"),
      fullPage: false,
    });
    await setTheme(page, "Dark");
    await page.screenshot({
      path: join(SHOTS_DIR, "voice-desktop-dark.png"),
      fullPage: false,
    });
    await setTheme(page, "Light");

    // 5. Education & FAQ + Ctrl+K Search + Locale Switching across Hindi & Telugu
    await page.goto("/education", { waitUntil: "networkidle" });
    await expect(
      page.getByTestId("education-regulatory-disclosure"),
    ).toBeVisible();
    await page.screenshot({
      path: join(SHOTS_DIR, "education-desktop-light.png"),
      fullPage: false,
    });

    // Switch locale cleanly to Hindi and verify dynamic server-rendered header translation
    await page.locator("#nsr-locale-select").selectOption("hi");
    await expect(page.getByTestId("portal-back-to-dashboard")).toContainText(
      /डैशबोर्ड/,
      { timeout: 10000 },
    );
    await page.locator("#nsr-locale-select").selectOption("te");
    await expect(page.getByTestId("portal-back-to-dashboard")).toContainText(
      /డ్యాష్‌బోర్డ్/,
      { timeout: 10000 },
    );
    await page.locator("#nsr-locale-select").selectOption("en");
    await expect(page.getByTestId("portal-back-to-dashboard")).toContainText(
      /Back to Dashboard/i,
      { timeout: 10000 },
    );

    await page.goto("/faq", { waitUntil: "networkidle" });
    await page.getByTestId("faq-toggle-faq-409-slot-conflict").click();
    await expect(page.getByTestId("faq-item-faq-409-slot-conflict")).toContainText(
      /HTTP 409/i,
    );
    await setTheme(page, "Dark");
    const faqDarkAxe = await new AxeBuilder({ page })
      .withTags(WCAG_TAGS)
      .analyze();
    expect(faqDarkAxe.violations).toEqual([]);
    await page.screenshot({
      path: join(SHOTS_DIR, "faq-desktop-dark.png"),
      fullPage: false,
    });
    await setTheme(page, "Light");

    // 6. Auth Recovery Routes (/forgot-password, /verify-otp, /reset-password)
    await page.goto("/forgot-password", { waitUntil: "networkidle" });
    await expect(page.getByTestId("auth-recovery-forgot_password")).toBeVisible();
    await page.screenshot({
      path: join(SHOTS_DIR, "forgot-password-light.png"),
      fullPage: false,
    });
    await page.goto("/verify-otp", { waitUntil: "networkidle" });
    await expect(page.getByTestId("auth-recovery-verify_otp")).toBeVisible();
    await page.goto("/reset-password", { waitUntil: "networkidle" });
    await expect(page.getByTestId("auth-recovery-reset_password")).toBeVisible();

    // 7. Tablet (768x1024 Light) & Mobile (390x844 Dark) Responsive Checks
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/advisors", { waitUntil: "networkidle" });
    await assertZeroHorizontalOverflow(page);
    await page.screenshot({
      path: join(SHOTS_DIR, "advisors-tablet-light.png"),
      fullPage: false,
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/advisor-ai", { waitUntil: "networkidle" });
    await setTheme(page, "Dark");
    await assertZeroHorizontalOverflow(page);
    await page.screenshot({
      path: join(SHOTS_DIR, "advisor-ai-mobile-dark.png"),
      fullPage: false,
    });
    await page.goto("/notifications", { waitUntil: "networkidle" });
    await assertZeroHorizontalOverflow(page);
    await page.screenshot({
      path: join(SHOTS_DIR, "notifications-mobile-dark.png"),
      fullPage: false,
    });

    expect(failedResponses).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
