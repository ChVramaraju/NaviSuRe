import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.describe("Stage F1.3 Complete NaviSuRe Landing Experience", () => {
  test("renders all 9 sections, executes interactive demos, removes temporary dev scaffolding, and has zero overflow", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      sessionStorage.setItem("nsr_intro_seen_v1", "true");
    });

    await page.goto("/");

    // Confirm temporary Stage F0/F1.2.2 placeholders are removed
    await expect(page.getByText("NaviSuRe Public Experience & Cinematic Intro Gate")).toHaveCount(0);
    await expect(page.getByText("Stage F1.2.2 Public Shell Wired")).toHaveCount(0);

    // Confirm single primary headline + 9 sections
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Protect What Matters. Understand What Comes Next.",
      }),
    ).toBeVisible();

    for (const id of [
      "hero",
      "about",
      "features",
      "futureshield",
      "policylens",
      "how-it-works",
      "trust",
      "advisor-connect",
      "cta",
    ]) {
      await expect(page.locator(`#${id}`)).toBeVisible();
    }

    // Hero interactive bridge
    const heroBridge = page.getByTestId("hero-protection-bridge");
    await heroBridge.getByRole("button", { name: "Growing Household" }).click();
    await expect(heroBridge.getByText("₹1.80 Cr")).toBeVisible();

    // Financial Discovery Needs vs HLV toggle
    const discovery = page.getByTestId("needs-discovery-explorer");
    await discovery.getByRole("button", { name: "Human Life Value" }).click();
    await expect(discovery.getByText("₹98 L")).toBeVisible();

    // FutureShield scenario & reset
    const futureShield = page.getByTestId("futureshield-simulator");
    await futureShield.scrollIntoViewIfNeeded();
    await futureShield.getByRole("button", { name: "Unexpected Household Expense" }).click();
    await expect(futureShield.getByText("₹1.62 Cr")).toBeVisible();
    await futureShield.getByRole("button", { name: "Reset to Baseline" }).click();
    await expect(futureShield.getByText("₹58k", { exact: true })).toBeVisible();

    // PolicyLens tab interaction
    const policyLens = page.getByTestId("policylens-workbench");
    await policyLens.scrollIntoViewIfNeeded();
    await policyLens.getByRole("tab", { name: "Rider Sub-Limit" }).click();
    await expect(policyLens.getByText("Exclusion Noted")).toBeVisible();

    // How It Works step interaction
    const stepThree = page.getByRole("button", { name: /03.*Discover Your Protection Needs/i });
    await stepThree.scrollIntoViewIfNeeded();
    await stepThree.click();
    await expect(page.getByText(/Step 03 · Auditable protection gap/i)).toBeVisible();

    // Responsive overflow check across 1440, 1280, 768, and 390
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 1280, height: 720 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow).toBe(false);
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("honors prefers-reduced-motion by keeping sections immediately legible", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(() => {
      sessionStorage.setItem("nsr_intro_seen_v1", "true");
    });
    await page.goto("/");

    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Protect What Matters. Understand What Comes Next.",
      }),
    ).toHaveCSS("opacity", "1");

    await page.locator("#about").scrollIntoViewIfNeeded();
    await expect(page.locator("#about")).toHaveCSS("opacity", "1");
    await page.locator("#cta").scrollIntoViewIfNeeded();
    await expect(page.locator("#cta")).toHaveCSS("opacity", "1");
  });

  for (const mode of ["Light", "Dark"] as const) {
    test(`passes full-page axe-core WCAG 2.2 AA scan in ${mode} Mode`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.addInitScript(() => {
        sessionStorage.setItem("nsr_intro_seen_v1", "true");
      });
      await page.goto("/");
      await page.getByRole("button", { name: mode }).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", mode.toLowerCase());

      // Walk down full scroll height so every IntersectionObserver reveal settles at opacity 1
      await page.evaluate(async () => {
        const max = document.documentElement.scrollHeight;
        const step = Math.max(300, Math.floor(window.innerHeight * 0.65));
        for (let y = 0; y <= max; y += step) {
          window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior });
          await new Promise((r) => setTimeout(r, 90));
        }
        window.scrollTo({ top: max, behavior: "instant" as ScrollBehavior });
      });
      await page.waitForTimeout(1600);

      const axe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      expect(axe.violations).toEqual([]);
    });
  }

  test("replays section entrances bidirectionally on downward and upward scrolling without getting stuck hidden", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      sessionStorage.setItem("nsr_intro_seen_v1", "true");
    });
    await page.goto("/");

    // Downward scroll to #policylens -> leaves #hero & #about completely off top -> settles visible
    await page.locator("#policylens").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1400);
    await expect(page.locator("#policylens-heading .nsr-word").first()).toHaveCSS("opacity", "1");

    // #about is far above viewport and ready to replay
    const aboutHiddenOffscreen = await page.evaluate(() => {
      const el = document.querySelector("#about [data-nsr-reveal]") as HTMLElement | null;
      return el ? getComputedStyle(el).opacity : null;
    });
    expect(aboutHiddenOffscreen).toBe("0");

    // Scroll back upward to #about -> replays cleanly to opacity 1
    await page.locator("#about").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1400);
    const aboutVisibleAfterUpward = await page.evaluate(() => {
      const el = document.querySelector("#about [data-nsr-reveal]") as HTMLElement | null;
      return el ? getComputedStyle(el).opacity : null;
    });
    expect(aboutVisibleAfterUpward).toBe("1");

    // Scroll back upward to #hero -> Hero also replays cleanly and stays readable
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior }));
    await page.waitForTimeout(1300);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Protect What Matters. Understand What Comes Next.",
      }),
    ).toBeVisible();
    await expect(page.locator("#hero-heading .nsr-word").first()).toHaveCSS("opacity", "1");
  });
});
