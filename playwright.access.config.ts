import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e/access',
  timeout: 60_000,
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report/access', open: 'never' }]],
  outputDir: 'test-results/access',
  use: {
    baseURL: 'http://127.0.0.1:5190',
    locale: 'cs-CZ',
    timezoneId: 'Europe/Prague',
    colorScheme: 'light',
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 } },
    },
    { name: 'iphone-webkit', use: { ...devices['iPhone 13'], deviceScaleFactor: 1 } },
  ],
  webServer: {
    command: 'npm --workspace web run preview -- --host 0.0.0.0 --port 5190 --strictPort',
    url: 'http://127.0.0.1:5190',
    reuseExistingServer: false,
  },
});
