import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'test/browser',
  timeout: 45_000,
  workers: 2,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173/casebook/',
    browserName: 'chromium',
    launchOptions: process.env.BROWSER_EXECUTABLE
      ? {
          executablePath: process.env.BROWSER_EXECUTABLE,
          args: ['--no-sandbox'],
        }
      : {},
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'PORT=4173 BASE_PATH=/casebook/ node scripts/serve.mjs',
    url: 'http://127.0.0.1:4173/casebook/',
    timeout: 10_000,
    reuseExistingServer: false,
  },
});
