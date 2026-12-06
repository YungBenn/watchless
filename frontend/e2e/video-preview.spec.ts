import { expect, test, type Page } from '@playwright/test';

const input = (page: Page) => page.getByLabel('YouTube link');
const readIt = (page: Page) => page.getByRole('button', { name: 'Read it' });

test('every URL form shows the same preview card', async ({ page }) => {
  await page.goto('/');
  for (const url of [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s&list=PLabc123',
    'https://youtu.be/dQw4w9WgXcQ?t=42',
    'https://www.youtube.com/shorts/dQw4w9WgXcQ',
  ]) {
    await input(page).fill(url);
    const card = page.locator('.preview');
    await expect(card.locator('.preview__title')).toHaveText('How scene changes become Frames');
    await expect(card.locator('.preview__meta')).toHaveText('Watchless Fixtures · 0:06');
    await expect(card.locator('img')).toBeVisible();
    await expect(readIt(page)).toBeEnabled();
  }
});

test('a bad link shows an inline error and cannot be submitted', async ({ page }) => {
  await page.goto('/');
  await input(page).fill('https://example.com/video');
  await expect(page.getByRole('alert')).toHaveText("That isn't a YouTube link");
  await expect(page.locator('.preview')).toHaveCount(0);
  await expect(readIt(page)).toBeDisabled();

  // Fixing the link clears the error.
  await input(page).fill('https://youtu.be/dQw4w9WgXcQ');
  await expect(page.locator('.preview')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('Cmd+V anywhere on the page fills the input and previews', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.evaluate(() => navigator.clipboard.writeText('https://youtu.be/dQw4w9WgXcQ'));
  await page.locator('h1').click();
  await expect(input(page)).not.toBeFocused();
  await page.keyboard.press('ControlOrMeta+v');
  await expect(input(page)).toHaveValue('https://youtu.be/dQw4w9WgXcQ');
  await expect(page.locator('.preview__title')).toHaveText('How scene changes become Frames');
});

const refusals = [
  ['private_vid', /private/],
  ['age_limited', /age-restricted/],
  ['region_lock', /isn't available in your country/],
  ['members_vid', /channel members only/],
  ['deleted_vid', /deleted or is no longer available/],
  ['live_stream', /live stream is still in progress/],
  ['blocked_vid', /blocked/],
  ['offline_vid', /internet connection/],
] as const;

for (const [id, message] of refusals) {
  test(`${id} gets a plain explanation before submitting`, async ({ page }) => {
    await page.goto('/');
    await input(page).fill(`https://youtu.be/${id}`);
    await expect(page.getByRole('alert')).toContainText(message);
    await expect(page.locator('.preview')).toHaveCount(0);
    await expect(readIt(page)).toBeDisabled();
  });
}

test('a video over 3 hours shows the estimate and can still be submitted', async ({ page }) => {
  await page.goto('/');
  await input(page).fill('https://youtu.be/long_4_hour');
  await expect(page.locator('.preview__meta')).toHaveText('Watchless Fixtures · 4:00:00');
  const warning = page.getByRole('status').filter({ hasText: 'long video' });
  await expect(warning).toContainText(/about \d+ minutes and roughly \$\d+\.\d\d/);

  await readIt(page).click();
  // The server keeps the finished Job, so wait for it: later tests need no Job running.
  await expect(page.getByRole('heading', { name: 'Article ready' })).toBeVisible();
});

test('a short video has no long-video warning', async ({ page }) => {
  await page.goto('/');
  await input(page).fill('https://youtu.be/exactly_3_h');
  await expect(page.locator('.preview')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'long video' })).toHaveCount(0);
});
