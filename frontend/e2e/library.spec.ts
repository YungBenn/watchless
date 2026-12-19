import { expect, openMore, openRail, readingView, test, type Page } from './fixtures';

/** The reading view: its facts and actions, contents, progress bar and the reading font size. */
async function expectReadingView(page: Page) {
  await expect(page.locator('.facts')).toHaveText(/Watchless Fixtures · 0:06 · English · 1 min read/);
  await expect(page.getByRole('complementary', { name: 'About this video' })).toContainText(/Words\s*\d+/);
  const more = await openMore(page);
  for (const name of ['Copy Markdown', 'Download .md', 'Regenerate'])
    await expect(more.getByRole('button', { name })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(more).toBeHidden();
  await expect(readingView(page)).toBeAttached();
  await expect(page.getByRole('navigation', { name: 'Contents' }).getByRole('link')).toHaveText([
    'The ember slide',
    'The cut to ink',
    'Ending on paper',
  ]);
  await expect(page.locator('article.prose')).toHaveAttribute('data-size', /.+/);
}

test('the Library lists, searches, opens and deletes entries', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://youtu.be/lib_entry_1');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(readingView(page)).toBeVisible();
  await expectReadingView(page);

  // The rail lists the new entry with its title and channel; a complete entry needs no badge.
  const rail = await openRail(page);
  const items = rail.locator('.rail__item');
  await expect(items).toHaveCount(1);
  const entry = items.first();
  await expect(entry).toContainText('How scene changes become Frames');
  await expect(entry).toContainText('Watchless Fixtures');
  await expect(entry).toHaveAttribute('aria-current', 'page');
  await expect(entry.locator('.badge')).toHaveCount(0);

  // Search by title or channel.
  const search = rail.getByLabel('Filter the Library');
  await search.fill('zzz nothing');
  await expect(rail.getByText('No matching videos')).toBeVisible();
  await search.fill('fixtures');
  await expect(items).toHaveCount(1);
  await search.fill('SCENE CHANGES');
  await expect(items).toHaveCount(1);
  await search.fill('');
  await page.keyboard.press('Escape');
  await expect(search).toBeHidden();

  // The start page lists it, and opening it shows the Article straight away, without a Job.
  await page.getByRole('link', { name: 'Watchless home' }).click();
  const shelf = page.getByRole('region', { name: /Recently read/ });
  await expect(shelf).toContainText('How scene changes become Frames');
  await shelf.getByRole('button', { name: /How scene changes/ }).click();
  await expect(page.locator('.stage')).toHaveCount(0);
  await expect(page.locator('article.prose').getByRole('heading', { level: 1 })).toHaveText('How scene changes become Frames');
  await expectReadingView(page);

  // ⌘K finds it too, after a reload.
  await page.reload();
  await page.keyboard.press('ControlOrMeta+k');
  const palette = page.getByRole('dialog', { name: 'Search the Library' });
  await palette.getByLabel('Search title or channel').fill('scene');
  await expect(palette.locator('mark')).toHaveText('scene');
  await page.keyboard.press('Enter');
  await expect(palette).toBeHidden();
  await expectReadingView(page);

  // A Video already in the Library offers "Open article" instead of processing again.
  await page.getByRole('link', { name: 'Watchless home' }).click();
  await page.getByLabel('YouTube link').fill('https://youtu.be/lib_entry_1');
  await expect(page.getByRole('button', { name: 'Open article' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Read it' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Open article' }).click();
  await expect(page.locator('article.prose')).toBeVisible();
  await expect(page.locator('.stage')).toHaveCount(0);

  // Deleting asks first; Cancel keeps the entry, Delete removes it and leaves the reading view.
  await openRail(page);
  await entry.hover();
  await rail.getByRole('button', { name: /^Delete / }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete this entry?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(items).toHaveCount(1);

  await entry.hover();
  await rail.getByRole('button', { name: /^Delete / }).click();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(dialog).toBeHidden();
  await expect(items).toHaveCount(0);
  await expect(page.locator('article.prose')).toHaveCount(0);
  await expect(page.getByLabel('YouTube link')).toBeVisible();

  const gone = await page.request.get('/api/library/lib_entry_1');
  expect(gone.status()).toBe(404);
});

test('the start page offers to continue an Article where it was left', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 500 });
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://youtu.be/lib_entry_1');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(readingView(page)).toBeVisible();

  // Reading into the second section is remembered.
  await page.evaluate(() => document.getElementById('section-2')!.scrollIntoView());
  await page.mouse.wheel(0, 40);
  await expect(page.getByRole('navigation', { name: 'Contents' }).locator('[aria-current="true"]')).toHaveText('The cut to ink');

  await page.getByRole('link', { name: 'Watchless home' }).click();
  const card = page.getByRole('region', { name: 'Continue reading' }).getByRole('button');
  await expect(card).toContainText('Continue reading');
  await expect(card).toContainText('Resume at section 2');
  await expect(card).toContainText('Then the picture cuts to ink');

  // Opening it goes back to that section.
  await card.click();
  await expect(page.getByRole('navigation', { name: 'Contents' }).locator('[aria-current="true"]')).toHaveText('The cut to ink');
});
