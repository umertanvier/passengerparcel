import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests (spec §17 acceptance criteria). They run against a
 * production build on port 3100 with its own throwaway database
 * (./.data/e2e) and build folder (.next-e2e), so `npm run dev` is untouched.
 *
 * Browser: the installed Microsoft Edge (or set E2E_BROWSER_CHANNEL=chrome),
 * so no browser download is needed.
 */
const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;
const channel = process.env.E2E_BROWSER_CHANNEL ?? "msedge";

export default defineConfig({
  testDir: "./e2e",
  // One server and one database: run in order, one at a time.
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "en-GB",
    timezoneId: "UTC",
    // Analytics already rejected, so the cookie banner stays out of the way.
    // 12-analytics.spec.ts starts without this, as a first-time visitor.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: baseURL,
          localStorage: [
            {
              name: "analytics-consent",
              value: JSON.stringify({ choice: "denied", at: Date.now() }),
            },
          ],
        },
      ],
    },
  },
  projects: [
    {
      name: "desktop",
      testIgnore: /mobile\.spec\.ts/,
      use: { ...devices["Desktop Edge"], channel },
    },
    {
      name: "mobile",
      testMatch: /mobile\.spec\.ts/,
      use: { ...devices["Pixel 7"], channel },
    },
  ],
  webServer: {
    command: "npm run e2e:server",
    url: `${baseURL}/api/health`,
    timeout: 600_000,
    // E2E_REUSE=1 reuses a test server you started yourself with `npm run e2e:server`.
    reuseExistingServer: Boolean(process.env.E2E_REUSE),
    stdout: "pipe",
    env: {
      APP_ENV: "development",
      PGLITE_DATA_DIR: "./.data/e2e",
      NEXT_DIST_DIR: ".next-e2e",
      NEXT_PUBLIC_SITE_URL: baseURL,
      // Made up: tests also block every request to Google.
      NEXT_PUBLIC_GA_MEASUREMENT_ID: "G-E2ETEST000",
      CRON_SECRET: "e2e-cron-secret-not-for-production",
      // Always a throwaway local database, never the Neon branch in .env.local.
      DATABASE_URL: "",
      DATABASE_URL_UNPOOLED: "",
      PORT: String(PORT),
    },
  },
});
