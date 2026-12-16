import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.describe("Stage F1.1 Cinematic Particle Intro & Image 2 Reveal", () => {
  test("plays intro on first visit, supports immediate Skip Intro, suppresses unwanted reload replay, and supports manual Replay", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.goto("/");
    const introRegion = page.getByRole("region", { name: "NaviSuRe cinematic brand introduction" });
    await expect(introRegion).toBeVisible();
    await expect(page.getByRole("button", { name: "Skip Intro" })).toBeVisible();

    await page.getByRole("button", { name: "Skip Intro" }).click();
    await expect(introRegion).toBeHidden();
    await expect(
      page.getByRole("heading", { level: 1, name: "Protect What Matters. Understand What Comes Next." }),
    ).toBeVisible();

    await page.reload();
    await expect(
      page.getByRole("heading", { level: 1, name: "Protect What Matters. Understand What Comes Next." }),
    ).toBeVisible();
    await expect(introRegion).toBeHidden();

    await page.getByRole("button", { name: "Replay Intro" }).click();
    await expect(introRegion).toBeVisible({ timeout: 15_000 });

    expect(consoleErrors).toEqual([]);
  });

  test("honors prefers-reduced-motion with accessible unaltered Image 2 fallback", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    await expect(page.getByText(/Reduced-motion mode active/i)).toBeVisible();
    await expect(
      page.getByRole("img", { name: /NaviSuRe — A platform that guides people/i }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Continue to NaviSuRe" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Protect What Matters. Understand What Comes Next." }),
    ).toBeVisible();
  });

  for (const mode of ["light", "dark"] as const) {
    test(`renders Scene 6 crisp original logo & title plaque converted from particles with zero axe violations in ${mode} mode`, async ({
      page,
    }) => {
      test.setTimeout(45_000);
      await page.addInitScript((themeMode) => {
        localStorage.setItem(
          "nsr-ui-preferences",
          JSON.stringify({ state: { theme: themeMode, locale: "en" }, version: 0 }),
        );
      }, mode);

      await page.goto("/?introSeek=15.0");
      await expect(page.locator("html")).toHaveAttribute("data-theme", mode);

      const introRegion = page.getByRole("region", { name: "NaviSuRe cinematic brand introduction" });
      await expect(introRegion).toHaveAttribute("data-scene", "6", { timeout: 20_000 });
      await expect(introRegion).toHaveAttribute("data-stage-mode", "particle-to-brand");
      await expect(introRegion).toHaveCSS("background-color", "rgb(23, 18, 19)");

      // Confirm borderless transparent original NSR emblem & wordmark (zero white rectangular card)
      const revealOverlay = page.getByTestId("brand-reveal-overlay");
      const revealEmblem = page.getByTestId("brand-reveal-emblem");
      const revealImage = page.getByTestId("brand-reveal-image");
      await expect(revealOverlay).toHaveCSS("opacity", "1", { timeout: 10_000 });
      await expect(revealOverlay).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(revealEmblem).toHaveAttribute("src", /nsr-emblem-light\.png/);
      await expect(revealImage).toHaveAttribute("src", /navisure-wordmark-dark\.png/);

      const canvas = introRegion.locator("canvas");
      await expect(canvas).toBeVisible({ timeout: 15_000 });
      const box = await canvas.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(1200);
      expect(box!.height).toBeGreaterThanOrEqual(700);

      const axe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      expect(axe.violations).toEqual([]);
    });
  }

  test("forms logo in particles first, converts cleanly to crisp original logo & title hold, then transitions to landing", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.addInitScript(() => {
      const w = window as unknown as { __nsrSceneTimes?: Record<string, number> };
      w.__nsrSceneTimes = {};
      let last = "";
      window.setInterval(() => {
        const el = document.querySelector("[data-scene]");
        const s = el ? el.getAttribute("data-scene") ?? "" : "unmounted";
        if (s && s !== last) {
          last = s;
          if (w.__nsrSceneTimes && w.__nsrSceneTimes[s] === undefined) {
            w.__nsrSceneTimes[s] = performance.now();
          }
        }
      }, 25);
    });

    await page.goto("/");

    const introRegion = page.getByRole("region", { name: "NaviSuRe cinematic brand introduction" });
    await page.waitForSelector('[data-scene="5"]', { timeout: 25_000 });
    await expect(page.getByTestId("brand-reveal-overlay")).toHaveCSS("opacity", "0");

    await page.waitForSelector('[data-scene="6"]', { timeout: 25_000 });

    // Mid-Scene 6 after crossfade: borderless original logo + title holds cleanly on dark stage
    await page.waitForTimeout(2500);
    const holdCheck = await page.evaluate(() => {
      const region = document.querySelector('[aria-label="NaviSuRe cinematic brand introduction"]');
      const overlay = document.querySelector('[data-testid="brand-reveal-overlay"]');
      const canvas = region?.querySelector("canvas");
      return {
        scene: region?.getAttribute("data-scene") ?? null,
        opacity: region ? parseFloat(getComputedStyle(region).opacity) : 0,
        bgColor: region ? getComputedStyle(region).backgroundColor : "",
        overlayOpacity: overlay ? parseFloat(getComputedStyle(overlay).opacity) : 0,
        canvasWidth: canvas?.getBoundingClientRect().width ?? 0,
      };
    });

    expect(holdCheck.scene).toBe("6");
    expect(holdCheck.opacity).toBeGreaterThanOrEqual(0.95);
    expect(holdCheck.bgColor).toBe("rgb(23, 18, 19)");
    expect(holdCheck.overlayOpacity).toBeGreaterThanOrEqual(0.95);
    expect(holdCheck.canvasWidth).toBeGreaterThanOrEqual(1200);

    // Confirm transition directly into the NaviSuRe landing experience & measure exact Scene 6 -> 7 hold duration
    await expect(
      page.getByRole("heading", { level: 1, name: "Protect What Matters. Understand What Comes Next." }),
    ).toBeVisible({
      timeout: 20_000,
    });
    await expect(introRegion).toBeHidden();

    const times = await page.evaluate(
      () => (window as unknown as { __nsrSceneTimes?: Record<string, number> }).__nsrSceneTimes ?? {},
    );
    expect(times["6"]).toBeDefined();
    expect(times["7"]).toBeDefined();
    expect(times["7"]! - times["6"]!).toBeGreaterThanOrEqual(4800);
  });

  test("renders Scene 6 crisp original logo & title plaque cleanly inside 390x844 mobile viewport", async ({
    page,
  }) => {
    test.setTimeout(30_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/?introSeek=15.0");

    const introRegion = page.getByRole("region", { name: "NaviSuRe cinematic brand introduction" });
    await expect(introRegion).toHaveAttribute("data-scene", "6", { timeout: 15_000 });

    const plaque = page.getByTestId("brand-reveal-overlay");
    await expect(plaque).toHaveCSS("opacity", "1", { timeout: 10_000 });
    const mobileBox = await plaque.boundingBox();
    expect(mobileBox).not.toBeNull();
    expect(mobileBox!.x).toBeGreaterThanOrEqual(0);
    expect(mobileBox!.x + mobileBox!.width).toBeLessThanOrEqual(390);
  });
});
