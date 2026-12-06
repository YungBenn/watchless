import { expect, test, type Page } from './fixtures';

/** The reading view: header facts and actions, contents, progress bar and the reading font size. */
async function expectReadingView(page: Page) {
  const facts = page.getByRole('list', { name: 'Article details' });
  await expect(facts).toContainText('English');
  await expect(facts).toContainText(/\d+ words/);
  await expect(facts).toContainText('1 min read');
  await expect(page.getByRole('button', { name: /Copy Markdown/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download .md' })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Reading progress' })).toBeAttached();
  await expect(page.getByRole('navigation', { name: 'Table of contents' }).getByRole('link')).toHaveText([
    'The ember slide',
    'The cut to ink',
    'Ending on paper',
  ]);
  await expect(page.locator('article.wl-prose')).toHaveAttribute('data-size', /.+/);
}

test('the Library lists, searches, opens and deletes entries', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 720 }); // room for the contents beside the open sidebar
  await page.goto('/');
  const side = page.getByRole('complementary', { name: 'Library' });
  const items = side.locator('.wl-lib-item');
  const before = await items.count();

  await page.getByLabel('YouTube link').fill('https://youtu.be/lib_entry_1');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(page.getByRole('heading', { name: 'Article ready' })).toBeVisible();

  // The new entry is listed, complete, with its title and channel.
  await expect(items).toHaveCount(before + 1);
  const entry = items.first();
  await expect(entry).toContainText('How scene changes become Frames');
  await expect(entry).toContainText('Watchless Fixtures');
  await expect(entry).toContainText('Complete');

  // Search by title or channel.
  const search = side.getByLabel('Search the Library');
  await search.fill('zzz nothing');
  await expect(side.getByText('No matching videos')).toBeVisible();
  await search.fill('fixtures');
  await expect(items).toHaveCount(before + 1);
  await search.fill('SCENE CHANGES');
  await expect(items).toHaveCount(before + 1);
  await search.fill('');

  // Opening a complete entry shows its Article straight away, without a Job.
  await side.getByRole('button', { name: 'New video' }).click();
  await expect(page.locator('.wl-pipe')).toHaveCount(1); // the finished Job stays readable
  await entry.click();
  await expect(entry).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.wl-pipe')).toHaveCount(0);
  await expect(page.locator('article.wl-prose').getByRole('heading', { level: 1 })).toHaveText(
    'How scene changes become Frames',
  );
  await expectReadingView(page);

  // After a reload, the entry opened from the sidebar reads the same way.
  await page.reload();
  await entry.click();
  await expectReadingView(page);

  // A Video already in the Library offers "Open article" instead of processing again.
  await page.getByLabel('YouTube link').fill('https://youtu.be/lib_entry_1');
  await expect(page.getByRole('button', { name: 'Open article' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Read it' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Open article' }).click();
  await expect(page.locator('article.wl-prose')).toBeVisible();
  await expect(page.locator('.wl-pipe')).toHaveCount(0);
  await expect(page.getByLabel('YouTube link')).toHaveValue('');

  // Deleting asks first; Cancel keeps the entry, Delete removes it.
  await entry.hover();
  await side.getByRole('button', { name: /^Delete / }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Delete this entry?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(items).toHaveCount(before + 1);

  await entry.hover();
  await side.getByRole('button', { name: /^Delete / }).first().click();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(dialog).toBeHidden();
  await expect(items).toHaveCount(before);
  await expect(page.locator('article.wl-prose')).toHaveCount(0);

  const gone = await page.request.get('/api/library/lib_entry_1');
  expect(gone.status()).toBe(404);
});
