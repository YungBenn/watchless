import { readFile } from 'node:fs/promises';
import { expect, test } from './fixtures';

test('a finished Article reads comfortably: timestamps, contents, progress, header, Markdown', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 1600, height: 400 });
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(page.getByRole('heading', { name: 'Article ready' })).toBeVisible();
  const article = page.locator('article.wl-prose');

  // Timestamps link to the YouTube Video at that moment, in text and in headings.
  const stamp = article.getByRole('link', { name: '0:02' });
  await expect(stamp).toHaveCount(2);
  await expect(stamp.first()).toHaveAttribute('href', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=2s');
  await expect(article.getByRole('link', { name: '0:04' }).first()).toHaveAttribute('href', /&t=4s$/);
  await expect(article.getByRole('heading', { level: 2 }).first().getByRole('link')).toHaveText('0:00');

  // The header: Article language, word count, reading time.
  const facts = page.getByRole('list', { name: 'Article details' });
  await expect(facts).toContainText('English');
  await expect(facts).toContainText(/\d+ words/);
  await expect(facts).toContainText('1 min read');

  // The table of contents highlights the current section as the page scrolls.
  const toc = page.getByRole('navigation', { name: 'Table of contents' });
  await expect(toc.getByRole('link')).toHaveText(['The ember slide', 'The cut to ink', 'Ending on paper']);
  // Beside the open sidebar on laptop widths the contents stay, clear of the Article and the
  // window edge, and the Article keeps a comfortable measure. Narrower windows hide them.
  await expect(page.locator('.wl-app')).toHaveAttribute('data-sidebar', 'open');
  for (const width of [1280, 1440, 1512, 1600]) {
    await page.setViewportSize({ width, height: 400 });
    await expect(toc).toBeVisible();
    const [text, contents] = await Promise.all([article.boundingBox(), toc.boundingBox()]);
    expect(contents!.x).toBeGreaterThanOrEqual(text!.x + text!.width + 24);
    expect(contents!.x + contents!.width).toBeLessThanOrEqual(width - 24);
    expect(text!.width).toBeGreaterThanOrEqual(700);
  }
  await page.setViewportSize({ width: 1200, height: 400 });
  await expect(toc).toBeHidden();
  await page.setViewportSize({ width: 1600, height: 400 });
  const bar = page.getByRole('progressbar', { name: 'Reading progress' });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(bar).toHaveAttribute('aria-valuenow', '0');
  await expect(toc.locator('[aria-current="true"]')).toHaveCount(0);

  await page.evaluate(() => document.getElementById('section-2')!.scrollIntoView());
  await expect(toc.locator('[aria-current="true"]')).toHaveText('The cut to ink');
  const mid = Number(await bar.getAttribute('aria-valuenow'));
  expect(mid).toBeGreaterThan(0);
  expect(mid).toBeLessThan(100);

  // The progress indicator reflects scroll position.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(bar).toHaveAttribute('aria-valuenow', '100');
  await expect(toc.locator('[aria-current="true"]')).toHaveText('Ending on paper');

  // Copy as Markdown by shortcut and by button, and download as .md.
  await page.keyboard.press('Meta+Shift+C');
  await expect(page.getByRole('button', { name: /Copied/ })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(/^# How scene changes become Frames\n/);
  expect(copied).toContain('## The ember slide [0:00]');

  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: /Cop(y Markdown|ied)/ }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(copied);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download .md' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('How scene changes become Frames.md');
  expect(await readFile((await file.path())!, 'utf8')).toBe(copied);
});
