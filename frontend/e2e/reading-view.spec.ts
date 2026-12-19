import { readFile } from 'node:fs/promises';
import { expect, openMore, readingView, test } from './fixtures';

test('a finished Article reads comfortably: timestamps, contents, progress, header, Markdown', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 1600, height: 400 });
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(readingView(page)).toBeVisible();
  const article = page.locator('article.prose');

  // Timestamps link to the YouTube Video at that moment, in text and in headings.
  const stamp = article.getByRole('link', { name: '0:02' });
  await expect(stamp).toHaveCount(2);
  await expect(stamp.first()).toHaveAttribute('href', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=2s');
  await expect(article.getByRole('link', { name: '0:04' }).first()).toHaveAttribute('href', /&t=4s$/);
  await expect(article.getByRole('heading', { level: 2 }).first().getByRole('link')).toHaveText('0:00');

  // The facts under the title, and the breadcrumb.
  await expect(page.locator('.facts')).toHaveText(/English · 1 min read/);
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('How scene changes become Frames');
  await expect(page.getByRole('link', { name: 'Open video ↗' })).toHaveAttribute('href', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');

  // The contents sit left of the Article and the facts right of it, clear of both; narrower windows
  // drop the facts, then the contents, which move to the floating tools.
  const toc = page.getByRole('navigation', { name: 'Contents' });
  const about = page.getByRole('complementary', { name: 'About this video' });
  await expect(toc.getByRole('link')).toHaveText(['The ember slide', 'The cut to ink', 'Ending on paper']);
  for (const width of [1280, 1440, 1600]) {
    await page.setViewportSize({ width, height: 400 });
    const [text, contents, facts] = await Promise.all([article.boundingBox(), toc.boundingBox(), about.boundingBox()]);
    expect(contents!.x + contents!.width).toBeLessThanOrEqual(text!.x - 48);
    expect(facts!.x).toBeGreaterThanOrEqual(text!.x + text!.width + 48);
    expect(text!.width).toBeGreaterThanOrEqual(560);
  }
  await page.setViewportSize({ width: 1100, height: 400 });
  await expect(about).toBeHidden();
  await expect(toc).toBeVisible();
  await page.setViewportSize({ width: 900, height: 400 });
  await expect(toc).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Reading tools' })).toBeVisible();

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
  await expect(page.getByRole('status').filter({ hasText: 'Copied the Article as Markdown' })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(/^# How scene changes become Frames\n/);
  expect(copied).toContain('## The ember slide [0:00]');

  await page.evaluate(() => navigator.clipboard.writeText(''));
  await (await openMore(page)).getByRole('button', { name: 'Copy Markdown' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(copied);

  const download = page.waitForEvent('download');
  await (await openMore(page)).getByRole('button', { name: 'Download .md' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('How scene changes become Frames.md');
  expect(await readFile((await file.path())!, 'utf8')).toBe(copied);
});
