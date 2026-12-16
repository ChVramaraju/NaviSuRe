import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";

const CREDS_PATH =
  process.env.E2E_LIVE_CREDENTIALS_PATH ||
  "C:/Users/Cheku/.gemini/antigravity/brain/8086ccd3-248f-4891-909b-6ee7a8afef81/scratch/live_e2e_users.json";
const BASE_URL = process.env.E2E_BASE_URL || "http://127.0.0.1:3000";
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

interface UserCredential {
  id: string;
  email: string;
  password: string;
}

interface LiveCredentialsFile {
  adminMultiRole: UserCredential;
  customerOnly: UserCredential;
  advisorVerified: UserCredential;
  advisorPending: UserCredential;
  advisorSuspended?: UserCredential;
}

function loadCredentials(): LiveCredentialsFile {
  return JSON.parse(readFileSync(CREDS_PATH, "utf-8")) as LiveCredentialsFile;
}

async function signInViaLoginUi(
  page: Page,
  creds: UserCredential,
  expectedPathPattern: RegExp,
): Promise<void> {
  const authFailures: string[] = [];
  const onResp = (res: { url: () => string; status: () => number }) => {
    if (res.url().includes("/auth/") && res.status() >= 400) {
      authFailures.push(`${res.status()} ${res.url()}`);
    }
  };
  page.on("response", onResp);
  await page.addInitScript(() => {
    sessionStorage.setItem("nsr_intro_seen_v1", "true");
  });
  await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
  const submitBtn = page.locator('form button[type="submit"]').first();
  await submitBtn.waitFor({ state: "visible", timeout: 15_000 });
  await page.locator("#login-email").fill(creds.email);
  await page.locator('input[type="password"]').first().fill(creds.password);
  await submitBtn.click();
  try {
    await page.waitForURL(expectedPathPattern, { timeout: 45_000 });
  } catch (err) {
    const alertTxt = await page
      .locator('[role="alert"], .text-destructive')
      .first()
      .innerText()
      .catch(() => "");
    throw new Error(
      `signInViaLoginUi timed out on ${page.url()} alert=${JSON.stringify(alertTxt)} authFailures=${JSON.stringify(authFailures)} orig=${String(err)}`,
    );
  } finally {
    page.off("response", onResp);
  }
}

test.describe("Live Platform Verification — Role Routing, Admin Truthfulness, RBAC & Full Flows", () => {
  test.skip(
    process.env.RUN_LIVE_PLATFORM_E2E !== "1" || !existsSync(CREDS_PATH),
    "Requires live backend/frontend stack and ephemeral RUN_LIVE_PLATFORM_E2E=1 credentials.",
  );

  test("1. Unauthenticated access to protected Admin and Advisor portals redirects cleanly to /login", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    try {
      await page.goto(`${BASE_URL}/admin`, { waitUntil: "networkidle" });
      await expect(page).toHaveURL(/\/login(\?|$)/);
      await page.goto(`${BASE_URL}/advisor/dashboard`, { waitUntil: "networkidle" });
      await expect(page).toHaveURL(/\/login(\?|$)/);
    } finally {
      await context.close();
    }
  });

  test("2. Multi-role Admin+Customer lands on /admin, verifies live Monitoring & Models, switches safely to Customer & back", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const { adminMultiRole } = loadCredentials();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    const server5xx: string[] = [];
    const failedReqs: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    page.on("requestfailed", (req) => {
      failedReqs.push(`${req.method()} ${req.url()} -> ${req.failure()?.errorText ?? "failed"}`);
    });
    page.on("response", (res) => {
      if (res.status() >= 500) {
        server5xx.push(`${res.status()} ${res.url()}`);
      }
    });

    try {
      // Multi-role user with ['admin', 'customer'] MUST land on /admin, NEVER /dashboard
      await signInViaLoginUi(page, adminMultiRole, /\/admin(?:$|\?)/);
      await expect(page.getByTestId("admin-command-centre-page")).toBeVisible({ timeout: 15_000 });
      try {
        await expect(page.getByText(/Synchronizing live governance telemetry/i)).toBeHidden({
          timeout: 25_000,
        });
      } catch (err) {
        const bodySnap = (await page.locator("body").innerText()).slice(0, 600);
        throw new Error(
          `Admin hydration timed out. failedReqs=${JSON.stringify(failedReqs)} server5xx=${JSON.stringify(server5xx)} body=${bodySnap} orig=${String(err)}`,
        );
      }
      await expect(page.getByTestId("admin-command-centre-page")).toContainText(/Verified Live/i, {
        timeout: 15_000,
      });
      expect(page.url()).not.toContain("/dashboard");

      const commandText = await page.locator("body").innerText();
      expect(commandText).not.toContain("Local Preview Mock");
      expect(commandText).not.toContain("Stage 4 worker offline");

      // Inspect /admin/monitoring for real live status + honest compliance locks
      await page.goto(`${BASE_URL}/admin/monitoring`, { waitUntil: "networkidle" });
      await expect(page.getByTestId("admin-monitoring-page")).toBeVisible({ timeout: 15_000 });
      await expect(page.getByTestId("admin-monitoring-page")).toContainText(/Verified Live/i);
      const monText = await page.locator("body").innerText();
      expect(monText).not.toContain("Local Preview Mock");
      expect(monText).not.toContain("Stage 4 worker offline");
      expect(monText).toMatch(/Compliance Locked|pending_compliance_verification/i);

      // Inspect /admin/models: all 6 commercial models Live; MIT impira/layoutlm-document-qa replaces blocked layoutlmv3-base
      await page.goto(`${BASE_URL}/admin/models`, { waitUntil: "networkidle" });
      await expect(page.getByTestId("admin-models-page")).toBeVisible({ timeout: 15_000 });
      await expect(page.getByTestId("admin-models-page")).toContainText(/6 Live \/ 0 Restricted|6 Live · Commercial Cleared/);
      await expect(page.getByTestId("model-card-impira/layoutlm-document-qa")).toContainText("live");
      await expect(page.getByTestId("model-card-impira/layoutlm-document-qa")).toContainText(/mit/i);

      // Inspect /admin/ingestion reflects live pipeline status cleanly
      await page.goto(`${BASE_URL}/admin/ingestion`, { waitUntil: "networkidle" });
      await expect(page.getByTestId("admin-ingestion-page")).toBeVisible({ timeout: 15_000 });
      const ingText = await page.locator("body").innerText();
      expect(ingText).not.toContain("Local Preview Mock");

      // Accessibility audit on Admin Monitoring in Light mode
      const adminAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      expect(adminAxe.violations).toEqual([]);

      // Multi-role Admin switches to Customer Portal via Admin sidebar link
      await page.getByRole("link", { name: /Customer Portal/i }).click();
      await page.waitForURL(/\/dashboard/, { timeout: 20_000 });
      await expect(page.getByTestId("customer-dashboard-grid")).toBeVisible({ timeout: 15_000 });

      const dashText = await page.locator("body").innerText();
      expect(dashText).not.toContain("Local Preview (Mock Mode)");
      expect(dashText).not.toContain("On (Mock)");

      // Authorized multi-role account MUST see Admin switcher in profile popover and return cleanly
      await page.getByTestId("topbar-profile-trigger").click();
      await expect(page.getByTestId("authorized-workspaces-switcher")).toBeVisible();
      await expect(page.getByTestId("switch-workspace-admin")).toBeVisible();
      await page.getByTestId("switch-workspace-admin").click();
      await page.waitForURL(/\/admin(?:$|\?)/, { timeout: 20_000 });
      await expect(page.getByTestId("admin-command-centre-page")).toBeVisible({ timeout: 15_000 });

      expect(pageErrors).toEqual([]);
      expect(server5xx).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test("3. Customer-only session is blocked (HTTP 403 UI) from Admin & Advisor portals and navigates live flows", async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    const { customerOnly } = loadCredentials();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    const server5xx: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    page.on("response", (res) => {
      if (res.status() >= 500) {
        server5xx.push(`${res.status()} ${res.url()}`);
      }
    });

    try {
      await signInViaLoginUi(page, customerOnly, /\/dashboard/);
      await expect(page.getByTestId("customer-dashboard-grid")).toBeVisible({ timeout: 15_000 });

      // Customer MUST NOT have Admin or Advisor workspace switch options
      await page.getByTestId("topbar-profile-trigger").click();
      await expect(page.getByTestId("switch-workspace-admin")).toHaveCount(0);
      await expect(page.getByTestId("switch-workspace-advisor")).toHaveCount(0);
      await page.keyboard.press("Escape");

      // Customer blocked from /admin and /advisor/dashboard
      await page.goto(`${BASE_URL}/admin`, { waitUntil: "networkidle" });
      await expect(page.getByTestId("admin-forbidden-state")).toBeVisible({ timeout: 15_000 });
      await expect(page.getByTestId("admin-command-centre-page")).toHaveCount(0);

      await page.goto(`${BASE_URL}/advisor/dashboard`, { waitUntil: "networkidle" });
      await expect(page.getByTestId("advisor-forbidden-state")).toBeVisible({ timeout: 15_000 });
      await expect(page.getByTestId("advisor-dashboard-page")).toHaveCount(0);

      // Customer traverses core live routes with zero 5xx, zero mock-badge leaks, and zero horizontal overflow
      for (const path of [
        "/needs-analysis",
        "/future-shield",
        "/products",
        "/recommendations",
        "/policy-lens",
        "/advisor-ai",
        "/advisors",
        "/settings/privacy",
        "/settings/account",
        "/settings/security",
      ]) {
        await page.goto(`${BASE_URL}${path}`, { waitUntil: "networkidle" });
        await page.waitForTimeout(300);
        const bodyTxt = await page.locator("body").innerText();
        expect(bodyTxt, `Mock badge leaked on ${path}`).not.toContain("Local Preview (Mock Mode)");
        expect(bodyTxt, `Mock toggle leaked on ${path}`).not.toContain("On (Mock)");
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(overflow, `Horizontal overflow on ${path}`).toBe(false);
      }

      const custAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      expect(custAxe.violations).toEqual([]);
      expect(pageErrors).toEqual([]);
      expect(server5xx).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test("4. Verified Advisor lands on /advisor/dashboard with live /advisor/me while Pending Advisor stays isolated from Admin", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const { advisorVerified, advisorPending } = loadCredentials();

    // 4A. Verified Advisor
    const verCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const verPage = await verCtx.newPage();
    const verErrors: string[] = [];
    const ver5xx: string[] = [];
    verPage.on("pageerror", (e) => verErrors.push(e.message));
    verPage.on("response", (res) => {
      if (res.status() >= 500) ver5xx.push(`${res.status()} ${res.url()}`);
    });

    try {
      await signInViaLoginUi(verPage, advisorVerified, /\/advisor\/dashboard/);
      await expect(verPage.getByTestId("advisor-dashboard-page")).toBeVisible({ timeout: 15_000 });
      await expect(verPage.getByTestId("advisor-verification-banner")).toContainText(/Verified/i);

      for (const path of [
        "/advisor/profile",
        "/advisor/appointments",
        "/advisor/ai",
        "/advisor/voice",
      ]) {
        await verPage.goto(`${BASE_URL}${path}`, { waitUntil: "networkidle" });
        await verPage.waitForTimeout(250);
      }

      // Advisor cannot access Admin Portal
      await verPage.goto(`${BASE_URL}/admin`, { waitUntil: "networkidle" });
      await expect(verPage.getByTestId("admin-forbidden-state")).toBeVisible({ timeout: 15_000 });

      expect(verErrors).toEqual([]);
      expect(ver5xx).toEqual([]);
    } finally {
      await verCtx.close();
    }

    // 4B. Pending Advisor
    const pendCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pendPage = await pendCtx.newPage();
    const pendErrors: string[] = [];
    pendPage.on("pageerror", (e) => pendErrors.push(e.message));

    try {
      await signInViaLoginUi(pendPage, advisorPending, /\/advisor\/(onboarding|dashboard)|\/dashboard/);
      await pendPage.goto(`${BASE_URL}/advisor/onboarding`, { waitUntil: "networkidle" });
      await expect(pendPage.getByTestId("advisor-onboarding-page")).toBeVisible({ timeout: 15_000 });
      await pendPage.goto(`${BASE_URL}/admin`, { waitUntil: "networkidle" });
      await expect(pendPage.getByTestId("admin-forbidden-state")).toBeVisible({ timeout: 15_000 });
      expect(pendErrors).toEqual([]);
    } finally {
      await pendCtx.close();
    }
  });

  test("5. Suspended Advisor is denied login (HTTP 403), and live Customer-to-Advisor UI booking persists to DB & Advisor portal", async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    const { advisorSuspended, customerOnly, advisorVerified, advisorPending } = loadCredentials();

    // 5A. Suspended Advisor blocked from login & OTP send with explicit 403
    if (advisorSuspended) {
      const apiUrl = process.env.E2E_API_URL || "http://127.0.0.1:58000";
      const loginRes = await fetch(`${apiUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: advisorSuspended.email, password: advisorSuspended.password }),
      });
      expect(loginRes.status).toBe(403);
      const otpRes = await fetch(`${apiUrl}/api/v1/auth/otp/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: advisorSuspended.email, flow: "login" }),
      });
      expect(otpRes.status).toBe(403);

      const suspCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const suspPage = await suspCtx.newPage();
      try {
        await suspPage.addInitScript(() => sessionStorage.setItem("nsr_intro_seen_v1", "true"));
        await suspPage.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
        await suspPage.locator("#login-email").fill(advisorSuspended.email);
        await suspPage.locator('input[type="password"]').first().fill(advisorSuspended.password);
        await suspPage.locator('form button[type="submit"]').first().click();
        await suspPage.waitForTimeout(2000);
        expect(suspPage.url()).toContain("/login");
        await expect(suspPage.locator('[role="alert"], .text-destructive').first()).toBeVisible({ timeout: 10_000 });
      } finally {
        await suspCtx.close();
      }
    }

    // 5B. Customer UI books open slot -> persisted on /appointments -> visible to Verified Advisor (and isolated from Pending Advisor)
    const custCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const custPage = await custCtx.newPage();
    try {
      await signInViaLoginUi(custPage, customerOnly, /\/dashboard/);
      await custPage.goto(`${BASE_URL}/advisors`, { waitUntil: "networkidle" });
      const advCard = custPage.locator('[data-testid^="advisor-card-"]', { hasText: "Live E2E Verified Advisor" }).first();
      await expect(advCard).toBeVisible({ timeout: 15_000 });
      await advCard.locator('[data-testid^="advisor-select-btn-"]').click();

      const firstSlot = custPage.locator('[data-testid^="slot-option-"]').first();
      await expect(firstSlot).toBeVisible({ timeout: 15_000 });
      await firstSlot.click();

      const bookRespPromise = custPage.waitForResponse(
        (res) => res.url().includes("/api/v1/appointments") && res.request().method() === "POST",
        { timeout: 20_000 },
      );
      await custPage.getByTestId("confirm-booking-btn").click();
      const bookResp = await bookRespPromise;
      expect([200, 201]).toContain(bookResp.status());
      await expect(custPage.getByTestId("booking-success-alert")).toBeVisible({ timeout: 15_000 });

      await custPage.goto(`${BASE_URL}/appointments`, { waitUntil: "networkidle" });
      await expect(custPage.locator('[data-testid^="appointment-card-"]').first()).toBeVisible({ timeout: 15_000 });
    } finally {
      await custCtx.close();
    }

    // Verified Advisor sees the customer appointment on /advisor/appointments
    const advCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const advPage = await advCtx.newPage();
    try {
      await signInViaLoginUi(advPage, advisorVerified, /\/advisor\/dashboard/);
      await advPage.goto(`${BASE_URL}/advisor/appointments`, { waitUntil: "networkidle" });
      await expect(advPage.getByTestId("advisor-appointments-page")).toBeVisible({ timeout: 15_000 });
      await expect(advPage.locator('[data-testid^="appointment-card-"]').first()).toBeVisible({ timeout: 15_000 });
    } finally {
      await advCtx.close();
    }

    // Pending Advisor cannot view verified advisor appointments via API (strict RLS isolation)
    const apiUrl = process.env.E2E_API_URL || "http://127.0.0.1:58000";
    const pendLogin = await fetch(`${apiUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: advisorPending.email, password: advisorPending.password }),
    });
    if (pendLogin.ok) {
      const { access_token } = (await pendLogin.json()) as { access_token: string };
      const pendAppts = await fetch(`${apiUrl}/api/v1/advisor/appointments`, {
        headers: { Authorization: `Bearer ${access_token}` },
      });
      if (pendAppts.ok) {
        const list = (await pendAppts.json()) as Array<Record<string, unknown>>;
        expect(list.length).toBe(0);
      } else {
        expect([403, 404]).toContain(pendAppts.status);
      }
    }
  });
});
