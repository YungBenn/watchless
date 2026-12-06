import { test as base } from '@playwright/test';

export { expect, type APIRequestContext, type Page } from '@playwright/test';

/** The second fake-backed server, started without Anthropic credentials (see playwright.config.ts). */
export const noKeysURL = `http://127.0.0.1:${Number(process.env.WATCHLESS_E2E_PORT) + 1}`;

/**
 * Every spec imports `test` from here, never from '@playwright/test' (eslint enforces it):
 * before each test both servers finish any running Job, forget it and empty their Library.
 */
export const test = base.extend<{ cleanServers: void }>({
  cleanServers: [
    async ({ request, baseURL }, use) => {
      for (const server of [baseURL, noKeysURL]) {
        const response = await request.post(`${server}/api/test/reset`);
        if (!response.ok()) throw new Error(`Resetting ${server} failed: ${response.status()}`);
      }
      await use();
    },
    { auto: true },
  ],
});
