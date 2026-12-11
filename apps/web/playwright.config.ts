import { defineConfig, devices } from "@playwright/test";

if (!process.env.NO_PROXY) {
  process.env.NO_PROXY = "127.0.0.1,localhost";
}

const port = Number(process.env.PLAYWRIGHT_PORT || 3000);
const baseUrl = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  retries: 0,
  use: {
    baseURL: baseUrl,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: process.env.PLAYWRIGHT_PORT
      ? `pnpm exec next start -H 127.0.0.1 -p ${port}`
      : `pnpm exec next dev --turbopack -H 127.0.0.1 -p ${port}`,
    url: baseUrl,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
