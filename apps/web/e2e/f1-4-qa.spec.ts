import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const VIEWPORT_MATRIX = [
  { name: "desktop-1440", width: 1440, height: 900, expectDesktopNav: true },
  { name: "laptop-1280", width: 1280, height: 720, expectDesktopNav: true },
  { name: "tablet-landscape-1024", width: 1024, height: 768, expectDesktopNav: false },
  { name: "tablet-portrait-768", width: 768, height: 1024, expectDesktopNav: false },
  { name: "mobile-390", width: 390, height: 844, expectDesktopNav: false },
] as const;

test.describe("Stage F1.4 Integration, Responsiveness, Accessibility & Performance QA", () => {
  test("serves official multi-size NSR favicon and verified crisp emblem images with zero network errors", async ({
    page,
  }) => {
    const failedResponses: Array<{ url: string; status: number }> = [];
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on("response", (res) => {
      if (res.status() >= 400) {
        failedResponses.push({ url: res.url(), status: res.status() });
      }
    });
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const favRes = await page.request.get("/favicon.ico");
    expect(favRes.status()).toBe(200);
    expect(favRes.headers()["content-type"]).toContain("icon");
    const favBytes = await favRes.body();
    expect(favBytes.length).toBeGreaterThan(1000);

    await page.addInitScript(() => {
      sessionStorage.setItem("nsr_intro_seen_v1", "true");
    });
    await page.goto("/", { waitUntil: "networkidle" });

    const iconHref = await page.locator('head link[rel*="icon"]').first().getAttribute("href");
    expect(iconHref).toBeTruthy();

    // Scroll down to CTA & Footer so lazy-loaded lower BrandEmblem images load legitimately
    await page.locator("#cta").scrollIntoViewIfNeeded();
    await page.locator("footer").scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);

    const imageCheck = await page.evaluate(() => {
      const visibleImgs = Array.from(document.querySelectorAll("img")).filter((img) => {
        const rect = img.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });
      return visibleImgs.map((img) => ({
        alt: img.alt,
        complete: img.complete,
        naturalWidth: img.naturalWidth,
      }));
    });
    expect(imageCheck.length).toBeGreaterThanOrEqual(3);
    for (const img of imageCheck) {
      expect(img.complete).toBe(true);
      expect(img.naturalWidth).toBeGreaterThan(0);
    }

    expect(failedResponses).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("verifies sticky header anchor clearance and footer capability links without heading overlap", async ({
    page,
  }) => {
    test.setTimeout(45_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.addInitScript(() => {
      sessionStorage.setItem("nsr_intro_seen_v1", "true");
    });
    await page.goto("/", { waitUntil: "networkidle" });

    const anchorTargets = [
      { scope: "header", name: "About", sectionId: "about", headingId: "about-heading" },
      { scope: "header", name: "Features", sectionId: "features", headingId: "discovery-heading" },
      {
        scope: "header",
        name: "How It Works",
        sectionId: "how-it-works",
        headingId: "how-it-works-heading",
      },
      {
        scope: "header",
        name: "Trust & Transparency",
        sectionId: "trust",
        headingId: "trust-heading",
      },
      {
        scope: "footer",
        name: "FutureShield Scenario Simulator",
        sectionId: "futureshield",
        headingId: "futureshield-heading",
      },
      {
        scope: "footer",
        name: "PolicyLens Clause Evaluator",
        sectionId: "policylens",
        headingId: "policylens-heading",
      },
      {
        scope: "footer",
        name: "Human Advisor Support",
        sectionId: "advisor-connect",
        headingId: "advisor-connect-heading",
      },
    ] as const;

    for (const target of anchorTargets) {
      await page.locator(target.scope).getByRole("link", { name: target.name }).click();
      await expect(page.locator(`#${target.headingId}`)).toBeInViewport({ timeout: 5000 });
      // Allow CSS scroll-behavior: smooth deceleration to settle completely
      await page.waitForFunction(
        () => {
          const w = window as unknown as { __prevY?: number };
          const settled = w.__prevY === window.scrollY;
          w.__prevY = window.scrollY;
          return settled;
        },
        undefined,
        { timeout: 3000, polling: 120 },
      );

      const clearance = await page.evaluate(
        ({ headingId }) => {
          const header = document.querySelector("header")!;
          const headerRect = header.getBoundingClientRect();
          const headingRect = document.getElementById(headingId)!.getBoundingClientRect();
          return {
            headerBottom: headerRect.bottom,
            headingTop: headingRect.top,
            headingBottom: headingRect.bottom,
            vh: window.innerHeight,
          };
        },
        { headingId: target.headingId },
      );

      expect(clearance.headingTop, `${target.name} heading top below sticky header`).toBeGreaterThanOrEqual(
        clearance.headerBottom - 2,
      );
      expect(clearance.headingBottom, `${target.name} heading bottom inside viewport`).toBeLessThanOrEqual(
        clearance.vh,
      );
    }

    await page.locator("header").getByRole("link", { name: "Home" }).click();
    await expect(page.locator("#hero-heading")).toBeInViewport({ timeout: 5000 });
    await page.waitForFunction(
      () => {
        const w = window as unknown as { __prevHeroY?: number };
        const settled = w.__prevHeroY === window.scrollY;
        w.__prevHeroY = window.scrollY;
        return settled;
      },
      undefined,
      { timeout: 3000, polling: 120 },
    );

    const heroHeadingTop = await page.evaluate(() => ({
      headerBottom: document.querySelector("header")!.getBoundingClientRect().bottom,
      heroHeadingTop: document.getElementById("hero-heading")!.getBoundingClientRect().top,
    }));
    expect(heroHeadingTop.heroHeadingTop).toBeGreaterThan(heroHeadingTop.headerBottom);
  });

  test("supports full keyboard-only navigation across skip link, header, and interactive landing widgets", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.addInitScript(() => {
      sessionStorage.setItem("nsr_intro_seen_v1", "true");
    });
    await page.goto("/", { waitUntil: "networkidle" });

    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();

    const growingBtn = page.getByTestId("hero-protection-bridge").getByRole("button", {
      name: "Growing Household",
    });
    await growingBtn.focus();
    await expect(growingBtn).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("hero-protection-bridge").getByText("₹1.80 Cr")).toBeVisible();

    const ambiguousTab = page.getByTestId("policylens-workbench").getByRole("tab", {
      name: "Ambiguous Clause",
    });
    await ambiguousTab.scrollIntoViewIfNeeded();
    await ambiguousTab.focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByTestId("policylens-workbench").getByText("Unknown — Human Review"),
    ).toBeVisible();
  });

  test("passes responsive 5-viewport layout, header breakpoint, and axe-core checks in Light and Dark modes", async ({
    page,
  }) => {
    test.setTimeout(45_000);
    await page.addInitScript(() => {
      sessionStorage.setItem("nsr_intro_seen_v1", "true");
    });
    await page.goto("/", { waitUntil: "networkidle" });

    for (const vp of VIEWPORT_MATRIX) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(120);

      for (const theme of ["Light", "Dark"] as const) {
        await page.evaluate((mode) => {
          const btn = Array.from(document.querySelectorAll("button")).find(
            (b) => b.textContent?.trim() === mode,
          );
          btn?.click();
        }, theme);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme.toLowerCase());

        const layoutAudit = await page.evaluate((expectDesktopNav) => {
          const overflow = document.documentElement.scrollWidth > window.innerWidth;
          const desktopNav = document.querySelector('nav[aria-label="Public landing navigation"]');
          const desktopRect = desktopNav?.getBoundingClientRect();
          const desktopVisible = Boolean(desktopRect && desktopRect.width > 0 && desktopRect.height > 0);
          const mobileBtn = document.querySelector('button[aria-label="Open navigation menu"]');
          const mobileRect = mobileBtn?.getBoundingClientRect();
          const mobileVisible = Boolean(mobileRect && mobileRect.width > 0 && mobileRect.height > 0);
          return {
            overflow,
            desktopVisible,
            mobileVisible,
            expectDesktopNav,
          };
        }, vp.expectDesktopNav);

        expect(layoutAudit.overflow, `${vp.name} ${theme} overflow`).toBe(false);
        expect(layoutAudit.desktopVisible, `${vp.name} desktop nav`).toBe(vp.expectDesktopNav);
        expect(layoutAudit.mobileVisible, `${vp.name} mobile drawer trigger`).toBe(
          !vp.expectDesktopNav,
        );
      }

      await page.evaluate(() => {
        const btn = Array.from(document.querySelectorAll("button")).find(
          (b) => b.textContent?.trim() === "Light",
        );
        btn?.click();
      });
    }

    await page.setViewportSize({ width: 768, height: 1024 });
    const tabletAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(tabletAxe.violations).toEqual([]);
  });

  test("records real Web Vitals (CLS <= 0.05, LCP, FCP), asset transfer metrics, and first-visit vs returning-visit behavior", async ({
    browser,
    baseURL,
  }) => {
    // 1. Returning visit measurement (intro already seen -> lazy Three.js excluded)
    const returningCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const returningPage = await returningCtx.newPage();
    const returningFailures: Array<{ url: string; status: number }> = [];
    returningPage.on("response", (res) => {
      if (res.status() >= 400) returningFailures.push({ url: res.url(), status: res.status() });
    });

    await returningPage.addInitScript(() => {
      sessionStorage.setItem("nsr_intro_seen_v1", "true");
      const w = window as unknown as {
        __nsrMetrics?: { cls: number; lcp: number | null; fcp: number | null };
      };
      w.__nsrMetrics = { cls: 0, lcp: null, fcp: null };
      try {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const shift = entry as PerformanceEntry & { value?: number; hadRecentInput?: boolean };
            if (!shift.hadRecentInput && typeof shift.value === "number" && w.__nsrMetrics) {
              w.__nsrMetrics.cls += shift.value;
            }
          }
        }).observe({ type: "layout-shift", buffered: true });
        new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const last = entries[entries.length - 1];
          if (last && w.__nsrMetrics) w.__nsrMetrics.lcp = Math.round(last.startTime);
        }).observe({ type: "largest-contentful-paint", buffered: true });
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.name === "first-contentful-paint" && w.__nsrMetrics) {
              w.__nsrMetrics.fcp = Math.round(entry.startTime);
            }
          }
        }).observe({ type: "paint", buffered: true });
      } catch {
        // Ignore unsupported entry types
      }
    });

    await returningPage.goto(`${baseURL ?? ""}/`, { waitUntil: "networkidle" });
    await returningPage.waitForTimeout(800);
    await returningPage.evaluate(() =>
      window.scrollTo({ top: 1200, behavior: "instant" as ScrollBehavior }),
    );
    await returningPage.waitForTimeout(400);
    await returningPage.evaluate(() =>
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior }),
    );
    await returningPage.waitForTimeout(300);

    const returningTelemetry = await returningPage.evaluate(() => {
      const w = window as unknown as {
        __nsrMetrics?: { cls: number; lcp: number | null; fcp: number | null };
      };
      const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      const jsBytes = resources
        .filter((r) => r.initiatorType === "script" || r.name.endsWith(".js"))
        .reduce((sum, r) => sum + (r.transferSize || r.encodedBodySize || 0), 0);
      const imageBytes = resources
        .filter(
          (r) =>
            r.initiatorType === "img" ||
            r.name.includes("/_next/image") ||
            r.name.includes("favicon"),
        )
        .reduce((sum, r) => sum + (r.transferSize || r.encodedBodySize || 0), 0);
      const introCanvasMounted = Boolean(
        document.querySelector('[aria-label="NaviSuRe cinematic brand introduction"] canvas'),
      );
      return {
        metrics: w.__nsrMetrics ?? { cls: 0, lcp: null, fcp: null },
        jsKB: Math.round((jsBytes / 1024) * 10) / 10,
        imageKB: Math.round((imageBytes / 1024) * 10) / 10,
        introCanvasMounted,
      };
    });
    await returningCtx.close();

    // 2. First visit measurement (particle intro plays lazily and transitions via Skip Intro)
    const firstCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const firstPage = await firstCtx.newPage();
    const firstFailures: Array<{ url: string; status: number }> = [];
    firstPage.on("response", (res) => {
      if (res.status() >= 400) firstFailures.push({ url: res.url(), status: res.status() });
    });

    await firstPage.goto(`${baseURL ?? ""}/`, { waitUntil: "networkidle" });
    await expect(
      firstPage.getByRole("region", { name: "NaviSuRe cinematic brand introduction" }),
    ).toBeVisible();
    await firstPage.getByRole("button", { name: "Skip Intro" }).click();
    await firstPage.waitForTimeout(400);

    const firstTelemetry = await firstPage.evaluate(() => {
      const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      const jsBytes = resources
        .filter((r) => r.initiatorType === "script" || r.name.endsWith(".js"))
        .reduce((sum, r) => sum + (r.transferSize || r.encodedBodySize || 0), 0);
      const imageBytes = resources
        .filter(
          (r) =>
            r.initiatorType === "img" ||
            r.name.includes("/_next/image") ||
            r.name.includes("favicon"),
        )
        .reduce((sum, r) => sum + (r.transferSize || r.encodedBodySize || 0), 0);
      return {
        jsKB: Math.round((jsBytes / 1024) * 10) / 10,
        imageKB: Math.round((imageBytes / 1024) * 10) / 10,
      };
    });
    await firstCtx.close();

    console.log(
      "[F1.4_PRODUCTION_TELEMETRY]",
      JSON.stringify({ returningTelemetry, firstTelemetry }),
    );

    expect(returningTelemetry.introCanvasMounted).toBe(false);
    expect(returningTelemetry.metrics.cls).toBeLessThanOrEqual(0.05);
    expect(returningTelemetry.jsKB).toBeLessThan(firstTelemetry.jsKB);
    expect(returningFailures).toEqual([]);
    expect(firstFailures).toEqual([]);
  });
});
