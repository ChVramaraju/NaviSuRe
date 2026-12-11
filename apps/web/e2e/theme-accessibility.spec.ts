import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const CONTRAST_HELPERS = `
function parseRgb(str) {
  const m = str.match(/rgba?\\(([^)]+)\\)/);
  if (!m) return null;
  const parts = m[1].split(",").map((v) => parseFloat(v.trim()));
  return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
}
function srgbToLin(c) {
  const n = c / 255;
  return n <= 0.04045 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
}
function luminance(rgb) {
  return 0.2126 * srgbToLin(rgb.r) + 0.7152 * srgbToLin(rgb.g) + 0.0722 * srgbToLin(rgb.b);
}
function contrastRatio(fgStr, bgStr) {
  const fg = parseRgb(fgStr);
  const bg = parseRgb(bgStr);
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
`;

test.describe("Theme Persistence, OS Sync & Browser-Rendered WCAG 2.2 AA Contrast", () => {
  test("persists selected theme across reload and tracks OS preference in System mode", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      sessionStorage.setItem("nsr_intro_seen_v1", "true");
    });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");

    // Switch to Dark and verify persistence across full reload
    await page.getByRole("button", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");

    // Switch to System and verify dynamic OS color-scheme changes
    await page.getByRole("button", { name: "System" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await page.emulateMedia({ colorScheme: "light" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  for (const mode of ["Light", "Dark"] as const) {
    test(`passes axe-core WCAG 2.2 AA and rendered contrast checks in ${mode} Mode`, async ({
      page,
    }) => {
      await page.addInitScript(() => {
        sessionStorage.setItem("nsr_intro_seen_v1", "true");
      });
      await page.goto("/");
      await page.getByRole("button", { name: mode }).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", mode.toLowerCase());

      // 1. Automated axe-core scan on /
      const homeAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      expect(homeAxe.violations).toEqual([]);

      // 2. Rendered contrast checks for text, interactive borders, buttons, and focus indicator on /
      await page.getByRole("link", { name: "NaviSuRe" }).focus();
      const homeContrasts = await page.evaluate((helpersSrc) => {
        const fn = new Function(`${helpersSrc}; return { contrastRatio };`);
        const { contrastRatio } = fn() as { contrastRatio: (a: string, b: string) => number };

        const bodyBg = getComputedStyle(document.body).backgroundColor;
        const headerEl = document.querySelector("header")!;
        const headerBg = getComputedStyle(headerEl).backgroundColor;
        const brandLink = document.querySelector("header a")!;
        const brandColor = getComputedStyle(brandLink).color;
        const focusOutline = getComputedStyle(brandLink).outlineColor;

        const cardEl = document.querySelector("main h2")!.closest("div[class*='rounded-xl']")!;
        const cardBg = getComputedStyle(cardEl).backgroundColor;
        const cardTitle = getComputedStyle(cardEl.querySelector("h2")!).color;
        const cardMuted = getComputedStyle(cardEl.querySelector("p")!).color;

        const activeThemeBtn = document.querySelector("[role='group'] button[aria-pressed='true']")!;
        const btnBg = getComputedStyle(activeThemeBtn).backgroundColor;
        const btnFg = getComputedStyle(activeThemeBtn).color;

        const selectWrap = document.querySelector("label[for='nsr-locale-select']")!;
        const borderColor = getComputedStyle(selectWrap).borderTopColor;

        return {
          brandOnHeader: contrastRatio(brandColor, headerBg),
          cardTitleOnCard: contrastRatio(cardTitle, cardBg),
          cardMutedOnCard: contrastRatio(cardMuted, cardBg),
          activeBtnTextOnFill: contrastRatio(btnFg, btnBg),
          activeBtnFillOnHeader: contrastRatio(btnBg, headerBg),
          interactiveBorderOnHeader: contrastRatio(borderColor, headerBg),
          focusRingOnHeader: contrastRatio(focusOutline, headerBg),
          cardOnCanvasDelta: contrastRatio(cardTitle, bodyBg),
        };
      }, CONTRAST_HELPERS);

      expect(homeContrasts.brandOnHeader).toBeGreaterThanOrEqual(4.5);
      expect(homeContrasts.cardTitleOnCard).toBeGreaterThanOrEqual(4.5);
      expect(homeContrasts.cardMutedOnCard).toBeGreaterThanOrEqual(4.5);
      expect(homeContrasts.activeBtnTextOnFill).toBeGreaterThanOrEqual(4.5);
      expect(homeContrasts.activeBtnFillOnHeader).toBeGreaterThanOrEqual(3.0);
      expect(homeContrasts.interactiveBorderOnHeader).toBeGreaterThanOrEqual(3.0);
      expect(homeContrasts.focusRingOnHeader).toBeGreaterThanOrEqual(3.0);
      expect(homeContrasts.cardOnCanvasDelta).toBeGreaterThanOrEqual(4.5);

      // 3. Automated axe-core scan + semantic status badge contrast on /admin
      await page.goto("/admin");
      await expect(page.locator("html")).toHaveAttribute("data-theme", mode.toLowerCase());
      const adminAxe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      expect(adminAxe.violations).toEqual([]);

      const badgeContrasts = await page.evaluate((helpersSrc) => {
        const fn = new Function(`${helpersSrc}; return { contrastRatio };`);
        const { contrastRatio } = fn() as { contrastRatio: (a: string, b: string) => number };
        const labels = [
          "Typed Service Contracts Ready",
          "Mock Adapter Active",
          "Voice Provider:",
          "WhatsApp OTP:",
        ];
        return labels.map((prefix) => {
          const el = Array.from(document.querySelectorAll("span")).find((span) =>
            span.textContent?.includes(prefix),
          )!;
          const style = getComputedStyle(el);
          return {
            label: prefix,
            ratio: contrastRatio(style.color, style.backgroundColor),
          };
        });
      }, CONTRAST_HELPERS);

      for (const item of badgeContrasts) {
        expect(item.ratio, `${mode} badge contrast for ${item.label}`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});
