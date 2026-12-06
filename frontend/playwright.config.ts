import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// The config is evaluated again in each worker, so the port and library are fixed once in
// the environment the workers inherit. `make gate` passes a free port; this is the fallback.
process.env.WATCHLESS_E2E_PORT ??= String(20000 + Math.floor(Math.random() * 20000));
process.env.WATCHLESS_E2E_LIBRARY ??= mkdtempSync(join(tmpdir(), 'watchless-e2e-'));
process.env.WATCHLESS_E2E_NOKEYS_LIBRARY ??= mkdtempSync(join(tmpdir(), 'watchless-e2e-nokeys-'));
const port = process.env.WATCHLESS_E2E_PORT;
const server = (serverPort: string, library: string, env: Record<string, string> = {}) => ({
  command: 'uv run --project ../backend watchless',
  url: `http://127.0.0.1:${serverPort}/api/jobs/current`,
  reuseExistingServer: false,
  env: {
    WATCHLESS_ADAPTERS: 'fake',
    WATCHLESS_PORT: serverPort,
    WATCHLESS_LIBRARY: library,
    WATCHLESS_STATIC: resolve('dist'),
    ...env,
  },
});

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1, // one fake-backed server, reset before each test by e2e/fixtures.ts
  forbidOnly: !!process.env.CI,
  // A whole fake Job runs in a few seconds locally; CI's virtual Macs extract Frames more slowly.
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${port}`, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    server(port, process.env.WATCHLESS_E2E_LIBRARY),
    // A second server, on the next port, without Anthropic credentials.
    server(String(Number(port) + 1), process.env.WATCHLESS_E2E_NOKEYS_LIBRARY, {
      WATCHLESS_FAKE_CREDENTIALS: 'missing',
    }),
  ],
});
