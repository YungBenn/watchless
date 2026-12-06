import { expect, test, type Page } from './fixtures';

const LONG = { timeout: 20_000 };
const side = (page: Page) => page.getByRole('complementary', { name: 'Library' });

async function read(page: Page, id: string) {
  await page.goto('/');
  await page.getByLabel('YouTube link').fill(`https://youtu.be/${id}`);
  await page.getByRole('button', { name: 'Read it' }).click();
}

test('a failure partway keeps a cut-off Article, and Regenerate rewrites it whole', async ({ page }) => {
  await read(page, 'flaky_vid_1');
  await expect(page.getByRole('heading', { name: "Couldn't finish" })).toBeVisible(LONG);
  const banner = page.getByRole('note', { name: 'This Article is cut off' });
  await expect(banner).toContainText('Writing stopped partway');
  await expect(page.locator('article.wl-prose h1')).toHaveText('How scene changes become Frames');
  await expect(page.locator('article.wl-prose')).not.toContainText("Don't watch it");
  await expect(side(page).locator('.side__row')).toContainText('Partial');

  // Opening the entry from the Library shows the same marked, readable Article.
  await page.getByRole('button', { name: 'New video' }).click();
  await side(page).locator('.wl-lib-item').click();
  await expect(page.getByRole('note', { name: 'This Article is cut off' })).toBeVisible();
  await expect(page.locator('article.wl-prose h1')).toBeVisible();

  await page.getByRole('note', { name: 'This Article is cut off' }).getByRole('button', { name: 'Regenerate' }).click();
  await expect(page.getByRole('heading', { name: 'Article ready' })).toBeVisible(LONG);
  await expect(page.locator('article.wl-prose')).toContainText("Don't watch it");
  await expect(page.getByRole('note', { name: 'This Article is cut off' })).toHaveCount(0);
  await expect(side(page).locator('.side__row')).toContainText('Complete');
});

test('a refusal keeps the Partial Article with the cut-off banner and Regenerate', async ({ page }) => {
  await read(page, 'writeRefuse');
  const banner = page.getByRole('note', { name: 'This Article is cut off' });
  await expect(banner).toContainText('Claude declined to write an article about this video.', LONG);
  await expect(banner.getByRole('button', { name: 'Regenerate' })).toBeVisible();
  await expect(side(page).locator('.side__row')).toContainText('Partial');
});

test('losing the network while writing explains it and says what to do next', async ({ page }) => {
  await read(page, 'writeNoWifi');
  const write = page.locator('.wl-step[data-stage="write"]');
  await expect(write).toContainText("Couldn't reach Anthropic. Check the internet connection", LONG);
  await expect(page.getByRole('note', { name: 'This Article is cut off' })).toContainText('Regenerate');
});

test('a video with no speech gets a Visuals-only Article with a banner, without pausing', async ({ page }) => {
  await read(page, 'silent_vid1');
  await expect(page.getByRole('heading', { name: 'Article ready' })).toBeVisible(LONG);
  const banner = page.getByRole('note', { name: 'No speech in this video' });
  await expect(banner).toBeVisible();
  await expect(page.locator('article.wl-prose h1')).toBeVisible();

  await page.getByRole('button', { name: 'New video' }).click();
  await side(page).locator('.wl-lib-item').click();
  await expect(page.getByRole('note', { name: 'No speech in this video' })).toBeVisible();
});

test('a failure before writing offers Resume as the next step', async ({ page }) => {
  await read(page, 'dl_offline_');
  await expect(page.getByRole('heading', { name: "Couldn't finish" })).toBeVisible(LONG);
  await expect(page.locator('.wl-pipe').getByRole('button', { name: 'Resume' })).toBeVisible();
});
