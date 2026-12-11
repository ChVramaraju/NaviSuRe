import { expect, test } from "@playwright/test";

test("Stage F0 shell routes render cleanly across viewports, themes, and synthetic notices", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  await page.addInitScript(() => {
    sessionStorage.setItem("nsr_intro_seen_v1", "true");
  });

  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Protect What Matters. Understand What Comes Next." }),
  ).toBeVisible();
  await expect(
    page.getByText(/Illustrative scenarios and synthetic demonstration fixtures/i),
  ).toBeVisible();

  // Verify Dark, Light, and System theme controls
  await page.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await page.getByRole("button", { name: "Light" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  await page.getByRole("button", { name: "System" }).click();
  await expect(page.getByRole("button", { name: "System" })).toHaveAttribute("aria-pressed", "true");

  // Verify all Stage F0 role shells
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1, name: "Sign in to NaviSuRe" })).toBeVisible();

  await page.goto("/register");
  await expect(page.getByText("Registration & Privacy Notice Shell")).toBeVisible();

  await page.goto("/dashboard");
  await expect(page.getByText("Customer Workspace Foundation")).toBeVisible();

  await page.goto("/advisor/dashboard");
  await expect(page.getByText("Advisor Portal Foundation")).toBeVisible();

  await page.goto("/admin");
  await expect(page.getByText("Administrator & Operations Foundation")).toBeVisible();

  // Verify mobile viewport responsiveness (no horizontal overflow)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    sessionStorage.setItem("nsr_intro_seen_v1", "true");
  });

  await page.goto("/");
  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasHorizontalOverflow).toBe(false);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
