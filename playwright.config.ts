import { defineConfig } from '@playwright/test';

// Browser tests in a real Chrome at the two widths every page must work at: a phone (375) and a desktop (1440), each
// with an axe check (WCAG 2.1 A and AA). They run against the built app (scripts/check-all.sh and ci.yml start it and
// set E2E_BASE_URL, SMOKE_PGURL and SESSION_SECRET). A test that passes only on a retry counts as a failure: retries 0.
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /.*\.spec\.ts/,
  timeout: 60_000,
  retries: 0,
  forbidOnly: true,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3107', trace: 'off', screenshot: 'only-on-failure', launchOptions: { executablePath: process.env.CHROME_PATH || undefined } },
  projects: [
    // the sale walk and the payout path open their own phone for the seller and desktop for the staff, so they run once
    { name: 'phone-375', testIgnore: /sale-flow|payout-path/, use: { viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
    { name: 'desktop-1440', use: { viewport: { width: 1440, height: 900 } } }
  ]
});
