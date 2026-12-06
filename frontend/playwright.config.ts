import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// The config is evaluated again in each worker, so the port and library are fixed once in
// the environment the workers inherit. `make gate` passes a free port; this is the fallback.
process.env.WATCHLESS_E2E_PORT ??= String(20000 + Math.floor(Math.random() * 20000));
process.env.WATCHLESS_E2E_LIBRARY ??= mkdtempSync(join(tmpdir(), 'watchless-e2e-'));
const port = process.env.WATCHLESS_E2E_PORT;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1, // one fake-backed server, one active Job at a time
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${port}`, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'uv run --project ../backend watchless',
    url: `http://127.0.0.1:${port}/api/jobs/current`,
    reuseExistingServer: false,
    env: {
      WATCHLESS_ADAPTERS: 'fake',
      WATCHLESS_PORT: port,
      WATCHLESS_LIBRARY: process.env.WATCHLESS_E2E_LIBRARY,
      WATCHLESS_STATIC: resolve('dist'),
    },
  },
});
