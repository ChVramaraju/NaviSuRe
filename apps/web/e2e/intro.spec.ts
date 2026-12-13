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
    test(`renders Scene 6 particle-only formation on dark stage without Image 2 white card and zero axe violations in ${mode} mode`, async ({
      page,
    }) => {
      test.setTimeout(45_000);
      await page.addInitScript((themeMode) => {
        localStorage.setItem(
          "nsr-ui-preferences",
          JSON.stringify({ state: { theme: themeMode, locale: "en" }, version: 0 }),
        );
      }, mode);

      await page.goto("/?introSeek=12.5");
      await expect(page.locator("html")).toHaveAttribute("data-theme", mode);

      const introRegion = page.getByRole("region", { name: "NaviSuRe cinematic brand introduction" });
      await expect(introRegion).toHaveAttribute("data-scene", "6", { timeout: 20_000 });
      await expect(introRegion).toHaveAttribute("data-stage-mode", "particle-only");
      await expect(introRegion).toHaveCSS("background-color", "rgb(23, 18, 19)");

      // Confirm no white-background Image 2 card overlay is mounted during particle hold
      await expect(page.getByTestId("brand-reveal-overlay")).toHaveCount(0);
      await expect(page.getByTestId("brand-reveal-image")).toHaveCount(0);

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

  test("holds complete particle-only composition for ~5 seconds on dark stage before transitioning to landing", async ({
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
    await page.waitForSelector('[data-scene="6"]', { timeout: 35_000 });

    // Confirm particle-only Scene 6 state & dark background mid-hold without white Image 2 card
    await page.waitForTimeout(2500);
    const holdCheck = await page.evaluate(() => {
      const region = document.querySelector('[aria-label="NaviSuRe cinematic brand introduction"]');
      const overlay = document.querySelector('[data-testid="brand-reveal-overlay"]');
      const canvas = region?.querySelector("canvas");
      return {
        scene: region?.getAttribute("data-scene") ?? null,
        opacity: region ? parseFloat(getComputedStyle(region).opacity) : 0,
        bgColor: region ? getComputedStyle(region).backgroundColor : "",
        hasOverlayCard: Boolean(overlay),
        canvasWidth: canvas?.getBoundingClientRect().width ?? 0,
      };
    });

    expect(holdCheck.scene).toBe("6");
    expect(holdCheck.opacity).toBeGreaterThanOrEqual(0.95);
    expect(holdCheck.bgColor).toBe("rgb(23, 18, 19)");
    expect(holdCheck.hasOverlayCard).toBe(false);
    expect(holdCheck.canvasWidth).toBeGreaterThanOrEqual(1200);

    // Confirm transition directly into the NaviSuRe landing experience & measure exact Scene 6 -> 7 hold duration
    await expect(
      page.getByRole("heading", { level: 1, name: "Protect What Matters. Understand What Comes Next." }),
    ).toBeVisible({
      timeout: 15_000,
    });
    await expect(introRegion).toBeHidden();

    const times = await page.evaluate(
      () => (window as unknown as { __nsrSceneTimes?: Record<string, number> }).__nsrSceneTimes ?? {},
    );
    expect(times["6"]).toBeDefined();
    expect(times["7"]).toBeDefined();
    expect(times["7"]! - times["6"]!).toBeGreaterThanOrEqual(4800);
  });
});
