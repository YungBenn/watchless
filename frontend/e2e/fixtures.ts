import { test as base } from '@playwright/test';

export { devices, expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';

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

/** The reading view of a Library entry, which a finished Job opens by itself. */
export const readingView = (page: import('@playwright/test').Page) => page.getByRole('progressbar', { name: 'Reading progress' });

/** Waits until nothing in or on `el` moves any more. */
export const settled = (el: import('@playwright/test').Locator) =>
  el.evaluate((e) => Promise.allSettled(e.getAnimations({ subtree: true }).map((a) => a.finished)));

/** Opens the reading view's ⋯ menu and returns it. */
export async function openMore(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: 'More actions' }).click();
  const menu = page.getByRole('group', { name: 'Article actions' });
  await settled(menu);
  return menu;
}

/** Opens the Library rail from the keyboard: it starts closed on every page. */
export async function openRail(page: import('@playwright/test').Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press(']');
  await page.getByLabel('Filter the Library').waitFor();
  return page.getByRole('complementary', { name: 'Library' });
}
