import { expect, openRail, readingView, test, type Page } from './fixtures';

const LONG = { timeout: 20_000 };
const cutOff = (page: Page) => page.getByRole('note', { name: 'This Article is cut off' });

async function read(page: Page, id: string) {
  await page.goto('/');
  await page.getByLabel('YouTube link').fill(`https://youtu.be/${id}`);
  await page.getByRole('button', { name: 'Read it' }).click();
}

test('a failure partway keeps a cut-off Article, and Regenerate rewrites it whole', async ({ page }) => {
  await read(page, 'flaky_vid_1');
  await expect(page.getByRole('heading', { name: "Couldn't finish the Article" })).toBeVisible(LONG);
  await expect(page.locator('.stopped__body')).toContainText('Writing stopped partway');
  await expect(cutOff(page)).toBeVisible();
  await expect(page.locator('article.prose h1')).toHaveText('How scene changes become Frames');
  await expect(page.locator('article.prose')).not.toContainText("Don't watch it");
  const rail = await openRail(page);
  await expect(rail.locator('.rail__row')).toContainText('Partial');

  // Opening the entry from the Library shows the same marked, readable Article.
  await rail.locator('.rail__item').click();
  await expect(cutOff(page)).toBeVisible();
  await expect(page.locator('article.prose h1')).toBeVisible();

  // Regenerate keeps the Partial Article on screen, then shows the whole one.
  await cutOff(page).getByRole('button', { name: 'Regenerate' }).click();
  await page.getByRole('dialog', { name: 'Regenerate this Article?' }).getByRole('button', { name: 'Regenerate' }).click();
  await expect(page.locator('article.prose')).toContainText("Don't watch it", LONG);
  await expect(cutOff(page)).toHaveCount(0);
  await openRail(page);
  await expect(rail.locator('.rail__row')).not.toContainText('Partial');
});

test('a refusal keeps the Partial Article with the cut-off notice and Regenerate', async ({ page }) => {
  await read(page, 'writeRefuse');
  await expect(page.locator('.stopped__body')).toContainText('Claude declined to write an article about this video.', LONG);
  await expect(cutOff(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Regenerate' })).toBeVisible();
  const rail = await openRail(page);
  await expect(rail.locator('.rail__row')).toContainText('Partial');
});

test('losing the network while writing explains it and says what to do next', async ({ page }) => {
  await read(page, 'writeNoWifi');
  const write = page.locator('.stage[data-stage="write"]');
  await expect(write).toContainText("Couldn't reach Anthropic. Check the internet connection", LONG);
  await expect(cutOff(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Regenerate' })).toBeVisible();
});

test('a video with no speech gets a Visuals-only Article with a notice, without pausing', async ({ page }) => {
  await read(page, 'silent_vid1');
  await expect(readingView(page)).toBeVisible(LONG);
  await expect(page.getByRole('note', { name: 'No speech in this video' })).toBeVisible();
  await expect(page.locator('article.prose h1')).toBeVisible();

  await page.reload();
  const rail = await openRail(page);
  await rail.locator('.rail__item').click();
  await expect(page.getByRole('note', { name: 'No speech in this video' })).toBeVisible();
});

test('a failure before writing offers Resume as the next step', async ({ page }) => {
  await read(page, 'dl_offline_');
  await expect(page.getByRole('heading', { name: "Couldn't finish the download" })).toBeVisible(LONG);
  await expect(page.getByRole('button', { name: 'Resume from Download' })).toBeVisible();
});
