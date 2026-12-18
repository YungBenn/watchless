import { expect, readingView, test, type Page } from './fixtures';

const LONG = { timeout: 20_000 };

async function readArticle(page: Page, id = 'dQw4w9WgXcQ') {
  await page.goto('/');
  await page.getByLabel('YouTube link').fill(`https://youtu.be/${id}`);
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(readingView(page)).toBeVisible(LONG);
}

test('inline Markdown in an Article title is rendered, never shown as raw characters', async ({ page }) => {
  // The fake Writer's title is plain, so the stored Article is served with a styled one.
  await page.route('**/api/library/dQw4w9WgXcQ', async (route) => {
    const response = await route.fetch();
    const entry = (await response.json()) as { article: string };
    entry.article = entry.article.replace(/^# .*/m, '# Lessons in C# (From *Data-Intensive Apps*)');
    await route.fulfill({ response, json: entry });
  });
  await readArticle(page);
  const plain = 'Lessons in C# (From Data-Intensive Apps)';
  await expect(page.locator('article.prose h1')).toHaveText(plain);
  await expect(page.locator('article.prose h1 em')).toHaveText('Data-Intensive Apps');
  await expect(page.locator('.bar__title')).toHaveText(plain);

  await page.getByRole('link', { name: 'Watchless home' }).click();
  await expect(page.getByRole('region', { name: 'Continue reading' }).locator('.card__title')).toHaveText(plain);
});

test('shortcuts work after going back to the start page', async ({ page }) => {
  await readArticle(page);
  await page.getByRole('link', { name: 'Watchless home' }).click();
  const url = page.getByLabel('YouTube link');
  await expect(url).toBeVisible();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await page.keyboard.press('Shift+?');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('[');
  await expect(page.getByLabel('Filter the Library')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(url).toHaveValue('');

  // Asking for a new video is the one way back that puts the cursor in the field.
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('button', { name: '+ Read a new video' }).click();
  await expect(url).toBeFocused();
});

test('"Library" always opens the rail, "Search" the palette and "Home" the start page', async ({ page }) => {
  await readArticle(page);
  const filter = page.getByLabel('Filter the Library');
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('button', { name: 'Library' }).click();
  await expect(filter).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: 'Watchless home' }).click();
  await page.getByRole('button', { name: 'Open Library' }).click();
  await expect(filter).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(filter).toBeHidden();

  const search = page.getByRole('button', { name: 'Search the Library' });
  await expect(search).toContainText('Search');
  await search.click();
  await expect(page.getByRole('dialog', { name: 'Search the Library' })).toBeVisible();
});

test('Regenerate asks first and says what it costs', async ({ page }) => {
  await readArticle(page, 'slow_regen1');
  let started = 0;
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/api/jobs')) started++;
  });
  const dialog = page.getByRole('dialog', { name: 'Regenerate this Article?' });
  const regenerate = page.getByRole('button', { name: 'Regenerate' });

  await regenerate.click();
  await expect(dialog).toContainText(/roughly \$\d+\.\d\d/);
  await expect(dialog).toContainText('stays until the new one is complete');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  expect(started).toBe(0);

  // The start page asks the same question.
  await page.getByRole('link', { name: 'Watchless home' }).click();
  await page.getByLabel('YouTube link').fill('https://youtu.be/slow_regen1');
  await regenerate.click();
  await expect(dialog).toBeVisible();
  expect(started).toBe(0);
  await dialog.getByRole('button', { name: 'Regenerate' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Rewriting this Article' })).toBeVisible();
  expect(started).toBe(1);
});

test('the overall progress moves while the Article is written', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://youtu.be/slow_write1');
  await page.getByRole('button', { name: 'Read it' }).click();
  const overall = page.getByRole('progressbar', { name: 'Overall' });
  const now = async () => Number(await overall.getAttribute('aria-valuenow'));
  await expect(page.locator('.stage[data-stage="write"]')).toHaveClass(/is-running/, LONG);
  await expect.poll(now, LONG).toBeGreaterThan(75);
  expect(await now()).toBeLessThan(100);
  await expect(page.locator('.stage[data-stage="write"] .stage__status')).toHaveText(/^\d+%$/);
  await expect(page).toHaveTitle(/^Writing \d+% · Watchless$/);
});
