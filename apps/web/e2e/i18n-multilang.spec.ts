import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type enMessagesType from "../messages/en.json";

const SPEC_DIR = path.dirname(fileURLToPath(import.meta.url));
const MESSAGES_DIR = path.resolve(SPEC_DIR, "..", "messages");
const loadCatalog = (loc: string): typeof enMessagesType =>
  JSON.parse(fs.readFileSync(path.join(MESSAGES_DIR, `${loc}.json`), "utf8")) as typeof enMessagesType;

const enMessages = loadCatalog("en");
const hiMessages = loadCatalog("hi");
const knMessages = loadCatalog("kn");
const mlMessages = loadCatalog("ml");
const mrMessages = loadCatalog("mr");

const CATALOGS = {
  en: enMessages,
  hi: hiMessages,
  te: loadCatalog("te"),
  ta: loadCatalog("ta"),
  kn: knMessages,
  ml: mlMessages,
  bn: loadCatalog("bn"),
  mr: mrMessages,
  gu: loadCatalog("gu"),
} as const;

type LocaleKey = keyof typeof CATALOGS;
const NON_ENGLISH_LOCALES: LocaleKey[] = ["hi", "te", "ta", "kn", "ml", "bn", "mr", "gu"];

const GALLERY_DIR = path.resolve(
  SPEC_DIR,
  "../../..",
  "docs/design/demos/i18n-multilang/assets",
);
const SHOULD_CAPTURE = process.env.CAPTURE_I18N_GALLERY === "1";

async function captureScreenshot(page: import("@playwright/test").Page, filename: string) {
  if (!SHOULD_CAPTURE) return;
  fs.mkdirSync(GALLERY_DIR, { recursive: true });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(GALLERY_DIR, filename), fullPage: false });
}

test.describe("9-Language Multilingual Switching, Persistence & Layout Parity", () => {
  test("switches all 9 languages live on Landing, persists across reload, and guards horizontal overflow on Desktop 1440px", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(`${page.url()} :: ${err.message}`));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(() => {
      sessionStorage.setItem("nsr_intro_seen_v1", "true");
    });

    await page.goto("/");
    await expect(
      page.getByRole("heading", { level: 1, name: enMessages.landing.hero.headline }),
    ).toBeVisible();
    await captureScreenshot(page, "landing-en-desktop.png");

    for (const loc of NON_ENGLISH_LOCALES) {
      const target = CATALOGS[loc];
      const select = page.locator("#nsr-locale-select");
      await expect(select).toHaveAttribute("data-hydrated", "true");
      await select.selectOption(loc);

      await expect(page.locator("html")).toHaveAttribute("lang", loc);
      await expect(
        page.getByRole("heading", { level: 1, name: target.landing.hero.headline }),
      ).toBeVisible();
      expect(target.landing.hero.headline).not.toBe(enMessages.landing.hero.headline);

      await expect(page.getByRole("link", { name: target.landing.nav.signIn }).first()).toBeVisible();
      await expect(
        page.getByRole("link", { name: target.landing.nav.getStarted }).first(),
      ).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflow, `Desktop overflow detected on / in locale ${loc}`).toBe(false);

      await captureScreenshot(page, `landing-${loc}-desktop.png`);

      // Verify reload keeps selected regional language active
      if (loc === "hi" || loc === "ta") {
        await page.reload();
        await expect(page.locator("html")).toHaveAttribute("lang", loc);
        await expect(
          page.getByRole("heading", { level: 1, name: target.landing.hero.headline }),
        ).toBeVisible();
      }
    }

    // Switch cleanly back to English
    await expect(page.locator("#nsr-locale-select")).toHaveAttribute("data-hydrated", "true");
    await page.locator("#nsr-locale-select").selectOption("en");
    await expect(
      page.getByRole("heading", { level: 1, name: enMessages.landing.hero.headline }),
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("persists selected regional language across Auth, Onboarding, Dashboard, F3, INS-F4, PolicyLens, CW Portal & Settings routes", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(`${page.url()} :: ${err.message}`));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(() => {
      sessionStorage.setItem("nsr_intro_seen_v1", "true");
    });

    // Activate Hindi on Landing via real UI control
    await page.goto("/");
    await expect(page.locator("#nsr-locale-select")).toHaveAttribute("data-hydrated", "true");
    await page.locator("#nsr-locale-select").selectOption("hi");
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");

    const routeChecks: Array<{ route: string; expectedText: string }> = [
      { route: "/login", expectedText: hiMessages.auth.login.title },
      { route: "/register", expectedText: hiMessages.auth.register.title },
      { route: "/forgot-password", expectedText: hiMessages.auth.recovery.forgotTitle },
      { route: "/onboarding", expectedText: hiMessages.onboarding.title },
      { route: "/dashboard", expectedText: hiMessages.dashboard.hero.subtitle },
      { route: "/needs-analysis", expectedText: hiMessages.financial.needsTitle },
      { route: "/needs-analysis/scenarios", expectedText: hiMessages.financial.scenariosTitle },
      { route: "/future-shield", expectedText: hiMessages.financial.futureTitle },
      { route: "/products", expectedText: hiMessages.discovery.catalogTitle },
      { route: "/compare", expectedText: hiMessages.discovery.compareTitle },
      { route: "/recommendations", expectedText: hiMessages.discovery.recommendationsTitle },
      { route: "/policy-lens", expectedText: hiMessages.discovery.policyLensTitle },
      { route: "/policy-lens/compare", expectedText: hiMessages.discovery.policyCompareTitle },
      { route: "/advisor-ai", expectedText: hiMessages.aiAdvisor.title },
      { route: "/voice", expectedText: hiMessages.voice.title },
      { route: "/advisors", expectedText: hiMessages.advisors.title },
      { route: "/appointments", expectedText: hiMessages.appointments.title },
      { route: "/notifications", expectedText: hiMessages.notifications.title },
      { route: "/onboarding/consent", expectedText: hiMessages.settings.consentTitle },
      { route: "/settings/privacy", expectedText: hiMessages.settings.privacyTitle },
      { route: "/settings/account", expectedText: hiMessages.settings.accountTitle },
      { route: "/settings/notifications", expectedText: hiMessages.settings.notifSettingsTitle },
      { route: "/settings/security", expectedText: hiMessages.settings.securityTitle },
      { route: "/education", expectedText: hiMessages.education.eduTitle },
      { route: "/faq", expectedText: hiMessages.education.faqTitle },
    ];

    for (const check of routeChecks) {
      await page.goto(check.route);
      await expect(page.locator("html")).toHaveAttribute("lang", "hi");
      await expect(page.locator("body")).toContainText(check.expectedText);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflow, `Overflow detected on ${check.route} in hi`).toBe(false);

      if (check.route === "/dashboard") {
        await captureScreenshot(page, "dashboard-hi-desktop.png");
      } else if (check.route === "/advisor-ai") {
        await captureScreenshot(page, "advisor-ai-hi-desktop.png");
      }
    }

    // Spot-check Telugu + Tamil + Bengali + Gujarati inside Customer Workspace & Settings
    for (const loc of ["te", "ta", "bn", "gu"] as const) {
      await page.goto("/dashboard");
      const dashSelect = page.locator("#nsr-locale-select");
      await expect(dashSelect).toHaveAttribute("data-hydrated", "true");
      await dashSelect.selectOption(loc);
      await expect(page.locator("html")).toHaveAttribute("lang", loc);
      await expect(page.locator("body")).toContainText(CATALOGS[loc].dashboard.hero.subtitle);
      await captureScreenshot(page, `dashboard-${loc}-desktop.png`);

      await page.goto("/settings/account");
      await expect(page.locator("body")).toContainText(CATALOGS[loc].settings.accountTitle);
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("handles Mobile 390px and Tablet 768px switching and layout cleanly in regional scripts", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      sessionStorage.setItem("nsr_intro_seen_v1", "true");
    });

    // Tablet 768x1024 in Kannada (kn) via MobileNavDrawer
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/");
    await page.locator('header button[aria-haspopup="dialog"]').click();
    await page.locator("#nsr-mobile-locale-select").selectOption("kn");
    await expect(page.locator("html")).toHaveAttribute("lang", "kn");
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("heading", { level: 1, name: knMessages.landing.hero.headline }),
    ).toBeVisible();
    const tabletOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(tabletOverflow).toBe(false);
    await captureScreenshot(page, "landing-kn-tablet.png");

    // Mobile 390x844 in Malayalam (ml) on Landing & Marathi (mr) on Dashboard
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.locator('header button[aria-haspopup="dialog"]').click();
    await page.locator("#nsr-mobile-locale-select").selectOption("ml");
    await expect(page.locator("html")).toHaveAttribute("lang", "ml");
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("heading", { level: 1, name: mlMessages.landing.hero.headline }),
    ).toBeVisible();
    const mobileLandingOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(mobileLandingOverflow).toBe(false);
    await captureScreenshot(page, "landing-ml-mobile.png");

    await page.goto("/dashboard");
    const mobileSelect = page.locator("#nsr-locale-select");
    await expect(mobileSelect).toHaveAttribute("data-hydrated", "true");
    await mobileSelect.selectOption("mr");
    await expect(page.locator("html")).toHaveAttribute("lang", "mr");
    await expect(page.locator("body")).toContainText(mrMessages.dashboard.hero.subtitle);
    const mobileDashOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(mobileDashOverflow).toBe(false);
    await captureScreenshot(page, "dashboard-mr-mobile.png");
  });
});
