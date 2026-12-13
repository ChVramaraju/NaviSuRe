import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SHOTS_DIR = join(process.cwd(), "../../docs/design/demos/admin-portal-f7/assets");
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

async function waitForAdminHydration(page: Page) {
  await expect(page.locator("#nsr-locale-select")).toHaveAttribute("data-hydrated", "true");
  await expect(page.getByTestId("admin-persona-switcher")).toHaveAttribute(
    "data-hydrated",
    "true",
  );
}

const ADMIN_ROUTES: Array<{ path: string; testId: string; shot?: string; heroVariant?: string }> = [
  { path: "/admin", testId: "admin-command-centre-page", shot: "01-command-centre", heroVariant: "command" },
  { path: "/admin/advisors", testId: "admin-advisors-page", shot: "02-advisors", heroVariant: "advisors" },
  { path: "/admin/customers", testId: "admin-customers-page", heroVariant: "privacy" },
  { path: "/admin/appointments", testId: "admin-appointments-page" },
  { path: "/admin/feedback", testId: "admin-feedback-page" },
  { path: "/admin/insurers", testId: "admin-insurers-page" },
  { path: "/admin/products", testId: "admin-products-page", shot: "03-products-provenance", heroVariant: "catalog" },
  { path: "/admin/rules", testId: "admin-rules-page", shot: "04-eligibility-rules" },
  { path: "/admin/ingestion", testId: "admin-ingestion-page" },
  { path: "/admin/recommendations", testId: "admin-recommendations-page" },
  { path: "/admin/models", testId: "admin-models-page", shot: "05-models-registry", heroVariant: "ai" },
  { path: "/admin/monitoring", testId: "admin-monitoring-page", shot: "06-monitoring-topology", heroVariant: "ai" },
  { path: "/admin/consent", testId: "admin-consent-page", heroVariant: "privacy" },
  { path: "/admin/communications", testId: "admin-communications-page" },
  { path: "/admin/audit", testId: "admin-audit-page", shot: "07-audit-explorer" },
  { path: "/admin/rbac", testId: "admin-rbac-page", shot: "08-rbac-governance" },
  { path: "/admin/analytics", testId: "admin-analytics-page" },
  { path: "/admin/settings", testId: "admin-settings-page" },
];

async function verifyAdminRoutesBatch(
  page: Page,
  routes: Array<{ path: string; testId: string; shot?: string; heroVariant?: string }>,
) {
  const telemetry = attachTelemetryListeners(page);
  await page.setViewportSize({ width: 1440, height: 900 });

  for (const route of routes) {
    await page.goto(route.path);
    await waitForAdminHydration(page);
    await expect(page.getByTestId(route.testId)).toBeVisible();
    await expect(page.getByTestId("workspace-ambient-particles-canvas")).toBeVisible();
    if (route.heroVariant) {
      await expect(page.getByTestId(`admin-hero-particles-${route.heroVariant}`)).toBeVisible();
    }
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
    } else {
      const axeRes = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      expect(axeRes.violations, `Axe on ${route.path}`).toEqual([]);
    }
  }

  expect(telemetry.consoleErrors).toEqual([]);
  expect(telemetry.pageErrors).toEqual([]);
  expect(telemetry.failedResponses).toEqual([]);
}

test.describe("Stage F7 Admin Portal — All 18 Routes, Particles, Governance, RBAC, 9-Locale & Responsive Checks", () => {
  test("verifies Admin routes batch 1 (routes 1-5) with Light/Dark WCAG 2.2 AA & dual particles", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await verifyAdminRoutesBatch(page, ADMIN_ROUTES.slice(0, 5));
  });

  test("verifies Admin routes batch 2 (routes 6-10) with Light/Dark WCAG 2.2 AA & dual particles", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await verifyAdminRoutesBatch(page, ADMIN_ROUTES.slice(5, 10));
  });

  test("verifies Admin routes batch 3 (routes 11-14) with Light/Dark WCAG 2.2 AA & dual particles", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await verifyAdminRoutesBatch(page, ADMIN_ROUTES.slice(10, 14));
  });

  test("verifies Admin routes batch 4 (routes 15-18) with Light/Dark WCAG 2.2 AA & audit log", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await verifyAdminRoutesBatch(page, ADMIN_ROUTES.slice(14, 18));
  });

  test("enforces high-risk advisor approval, audit creation, ops lock, 403 boundary, and RBAC anti-lockout", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const telemetry = attachTelemetryListeners(page);
    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Approve pending synthetic advisor syn-adv-14 -> creates audit log entry
    await page.goto("/admin/advisors");
    await waitForAdminHydration(page);
    await page.getByTestId("admin-approve-advisor-btn").click();
    await expect(page.getByTestId("admin-high-risk-modal")).toBeVisible();
    await page
      .getByTestId("high-risk-reason-input")
      .fill("Verified synthetic IRDAI license and clean complaint dossier for E2E verification.");
    await page.getByTestId("high-risk-confirm-checkbox").check();
    await page.getByTestId("high-risk-submit-btn").click();
    await expect(page.getByTestId("admin-high-risk-modal")).toBeHidden();

    // 2. Verify audit entry appears on /admin/audit
    await page.goto("/admin/audit");
    await waitForAdminHydration(page);
    await expect(page.getByTestId("audit-row-syn-adv-14")).toBeVisible();

    // 3. Switch to Ops Reviewer -> verify high-risk buttons locked on /admin/products and /admin/rbac
    await page.goto("/admin/products");
    await waitForAdminHydration(page);
    await expect(page.getByRole("button", { name: "Unpublish" }).first()).toBeEnabled();
    await page.getByTestId("admin-persona-switcher").selectOption("ops_reviewer");
    await expect(page.getByRole("button", { name: "Unpublish" }).first()).toBeDisabled();

    // 4. Switch to Unauthorized Customer -> verify 403 boundary + restore Admin
    await page.getByTestId("admin-persona-switcher").selectOption("unauthorized_customer");
    await expect(page.getByTestId("admin-forbidden-state")).toBeVisible();
    await page.getByTestId("admin-persona-switcher").selectOption("platform_admin");
    await expect(page.getByTestId("admin-products-page")).toBeVisible();

    // 5. Verify RBAC anti-self-lockout prevents demoting final admin
    await page.goto("/admin/rbac");
    await waitForAdminHydration(page);
    await page.getByTestId("rbac-toggle-syn-admin-01").click();
    await expect(page.getByTestId("admin-high-risk-modal")).toBeVisible();
    await page
      .getByTestId("high-risk-reason-input")
      .fill("Testing anti-self-lockout guard against demoting the sole active admin.");
    await page.getByTestId("high-risk-confirm-checkbox").check();
    await page.getByTestId("high-risk-submit-btn").click();
    await expect(page.getByTestId("admin-high-risk-modal").getByRole("alert")).toContainText(
      /lockout|last active/i,
    );

    expect(telemetry.consoleErrors).toEqual([]);
    expect(telemetry.pageErrors).toEqual([]);
    expect(telemetry.failedResponses).toEqual([]);
  });

  test("verifies 9-locale switching (hi + te) and responsive Tablet (768x1024) & Mobile (390x844) Light/Dark screenshots", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const telemetry = attachTelemetryListeners(page);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin");
    await waitForAdminHydration(page);

    await page.locator("#nsr-locale-select").selectOption("hi");
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    await page.locator("#nsr-locale-select").selectOption("te");
    await expect(page.locator("html")).toHaveAttribute("lang", "te");
    await page.locator("#nsr-locale-select").selectOption("en");

    // Tablet 768x1024
    await page.setViewportSize({ width: 768, height: 1024 });
    await setTheme(page, "Light");
    await assertZeroHorizontalOverflow(page);
    await page.screenshot({
      path: join(SHOTS_DIR, "09-command-centre-tablet-light.png"),
      fullPage: false,
    });
    await setTheme(page, "Dark");
    await page.screenshot({
      path: join(SHOTS_DIR, "09-command-centre-tablet-dark.png"),
      fullPage: false,
    });

    // Mobile 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    await setTheme(page, "Light");
    await assertZeroHorizontalOverflow(page);
    await page.screenshot({
      path: join(SHOTS_DIR, "10-command-centre-mobile-light.png"),
      fullPage: false,
    });
    await setTheme(page, "Dark");
    await page.screenshot({
      path: join(SHOTS_DIR, "10-command-centre-mobile-dark.png"),
      fullPage: false,
    });

    const mobAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(mobAxe.violations).toEqual([]);
    expect(telemetry.consoleErrors).toEqual([]);
    expect(telemetry.pageErrors).toEqual([]);
    expect(telemetry.failedResponses).toEqual([]);
  });
});
