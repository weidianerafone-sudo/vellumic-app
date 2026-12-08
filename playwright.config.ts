/**
 * End-to-end tests (npm run test:e2e).
 *
 * - Public pages (sign-in, welcome, privacy) run without an account.
 * - The signed-in flows need a test account you create yourself:
 *     E2E_EMAIL=you+test@example.com E2E_PASSWORD=… npm run test:e2e
 *   Without them those tests are skipped.
 * - E2E_BASE_URL tests another server (e.g. a preview deployment) instead of starting `next dev`.
 */
import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  // Signed-in tests share one account, so run them one after another.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], storageState: "e2e/.auth/state.json" },
      dependencies: ["setup"],
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "npm run dev", url: baseURL, reuseExistingServer: true, timeout: 180_000 },
});
