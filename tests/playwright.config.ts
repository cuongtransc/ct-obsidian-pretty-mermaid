import { defineConfig } from '@playwright/test';
import path from 'path';

const root = path.resolve(__dirname, '..');

// One fixture server for the whole run, owned by Playwright: started
// before any worker, stopped after the last test. Specs must not spawn or kill
// servers themselves: with fullyParallel, a spec file's afterAll ran while other
// workers were still using the server it had started (ERR_CONNECTION_REFUSED).
const fixtureServer = (command: string, url: string) => ({
  command,
  cwd: root,
  url,
  reuseExistingServer: false,
  timeout: 60 * 1000,
});

export default defineConfig({
  testDir: './specs',
  timeout: 30 * 1000,
  expect: {
    timeout: 5000,
  },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  webServer: [
    // Test bundle (src + Obsidian mock) is built once, before the server serves it.
    fixtureServer('node tests/e2e/build-test-bundle.mjs && node tests/e2e/test-server.js', 'http://localhost:3002/pele'),
  ],
  use: {
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'electron',
      use: { 
        // We'll configure Electron later
      },
    },
  ],
});