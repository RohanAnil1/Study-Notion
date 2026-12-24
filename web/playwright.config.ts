import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/browser',
  outputDir: 'test-results',
  timeout: 30_000,
  workers: 1, // the tests share one local database
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:3100',
    channel: 'msedge', // already installed on Windows, so nothing to download
    viewport: { width: 1440, height: 900 },
    permissions: ['microphone'],
    launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
    trace: 'retain-on-failure',
  },
  webServer: [
    { command: 'node tests/fake-services.ts', url: 'http://localhost:4010/', ignoreHTTPSErrors: true, reuseExistingServer: false },
    { command: 'node scripts/seed-from-flask.ts --reset && node tests/dev.ts', url: 'http://localhost:3100/sign-in', env: { LOCAL_DB: '.data/browser-tests' }, timeout: 60_000, reuseExistingServer: false },
  ],
});
