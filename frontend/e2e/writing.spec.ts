import { expect, test } from '@playwright/test';

// The second fake-backed server, started without Anthropic credentials (see playwright.config.ts).
const noKeys = `http://127.0.0.1:${Number(process.env.WATCHLESS_E2E_PORT) + 1}`;
const setupTitle = 'Connect Claude to write the article';

test('with credentials, the setup commands stay hidden', async ({ page }) => {
  const health = page.waitForResponse('**/api/health');
  await page.goto('/');
  expect(await (await health).json()).toEqual({ anthropicCredentials: true });
  await expect(page.getByLabel('YouTube link')).toBeVisible();
  await expect(page.getByRole('heading', { name: setupTitle })).toHaveCount(0);
});

test('missing credentials show the setup command before starting', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: noKeys });
  await page.goto(noKeys);
  const setup = page.getByRole('alert').filter({ hasText: setupTitle });
  await expect(setup.getByRole('heading', { name: setupTitle })).toBeVisible();
  await expect(setup.locator('code')).toHaveText(['ant auth login', 'export ANTHROPIC_API_KEY=sk-ant-…']);

  await setup.getByRole('button', { name: 'Copy ant auth login' }).click();
  await expect(setup.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('ant auth login');

  // Still missing: checking again keeps the commands up.
  await setup.getByRole('button', { name: 'Check again' }).click();
  await expect(setup.getByRole('button', { name: 'Check again' })).toBeEnabled();
  await expect(setup).toBeVisible();
});

test('missing credentials stop the write Stage with the setup command', async ({ page }) => {
  await page.goto(noKeys);
  await page.getByLabel('YouTube link').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(page.getByRole('heading', { name: "Couldn't finish" })).toBeVisible();
  const write = page.locator('.wl-step[data-stage="write"]');
  await expect(write).toHaveClass(/is-failed/);
  await expect(write).toContainText('Run ant auth login');
  await expect(page.getByRole('heading', { name: setupTitle })).toBeVisible();
});

test('a refusal partway shows as a failed write Stage', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://youtu.be/writeRefuse');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(page.getByRole('heading', { name: "Couldn't finish" })).toBeVisible();
  const write = page.locator('.wl-step[data-stage="write"]');
  await expect(write).toHaveClass(/is-failed/);
  await expect(write).toContainText('Claude declined to write an article about this video.');
  await expect(page.locator('article.wl-prose h1')).toHaveText('How scene changes become Frames');
});
