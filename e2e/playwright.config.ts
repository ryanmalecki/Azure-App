import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright e2e (ARCHITECTURE.md §13: `e2e/` at the repo root). Starts the Angular dev server itself
 * (development configuration, so the DEV ONLY role switcher is present) and runs headless Chromium only.
 *
 * E2E_PORT overrides the port (default 4300, so it does not clash with a local `ng serve` on 4200).
 */
const PORT = Number(process.env['E2E_PORT'] ?? 4300);
const BASE_URL = `http://localhost:${PORT}`;
const CI = !!process.env['CI'];

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : undefined,
  timeout: 20_000,
  expect: { timeout: 5_000 },
  reporter: CI ? [['list'], ['html', { outputFolder: './playwright-report', open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: `npm run start -w @emp/web -- --configuration development --port ${PORT} --host localhost`,
    cwd: '..',
    url: BASE_URL,
    reuseExistingServer: !CI,
    timeout: 120_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
