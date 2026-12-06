import { expect, test } from '@playwright/test';

test('paste a URL, watch the Stages, read the Article', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: "Don't watch it. Read it." })).toBeVisible();

  await page.getByLabel('YouTube link').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await page.getByRole('button', { name: 'Read it' }).click();

  const steps = page.locator('.wl-step');
  await expect(steps).toHaveText([/Download/, /Transcribe/, /Analyze screens/, /Write article/]);

  // The Article streams in: the caret shows while it is being written.
  const article = page.locator('article.wl-prose');
  await expect(article.locator('.wl-caret')).toBeVisible();

  await expect(page.getByRole('heading', { name: 'Article ready' })).toBeVisible();
  for (const step of await steps.all()) await expect(step).toHaveClass(/is-done/);
  await expect(article.locator('.wl-caret')).toHaveCount(0);

  // Rendered Markdown, not raw text.
  await expect(article.getByRole('heading', { level: 1 })).toHaveText('How scene changes become Frames');
  await expect(article.getByRole('heading', { level: 2 })).toHaveCount(3);
  await expect(article.locator('strong')).toHaveText('one warm colour');
  await expect(article.getByRole('listitem')).toHaveCount(2);
  await expect(article.locator('blockquote')).toHaveText("Don't watch it. Read it.");
  await expect(article).not.toContainText('##');

  // A reload catches up from the snapshot.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Article ready' })).toBeVisible();
  await expect(article.getByRole('heading', { level: 1 })).toHaveText('How scene changes become Frames');
});

// These share the first test's server, which only ever sees one fresh page load, so they stay below it.
test('Frames show inline and open in a lightbox', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await page.getByRole('button', { name: 'Read it' }).click();

  const article = page.locator('article.wl-prose');
  await expect(page.getByRole('heading', { name: 'Article ready' })).toBeVisible();

  // [[F<n>]] became the matching Frame image, not text.
  await expect(article).not.toContainText('[[F');
  const images = article.locator('figure img');
  await expect(images).toHaveCount(3);
  await expect(images.first()).toHaveAttribute('src', '/api/library/dQw4w9WgXcQ/frames/0001.jpg');
  await expect.poll(() => images.first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1024);

  // Click opens the lightbox on that Frame; left and right page through all inline Frames.
  await images.nth(1).click();
  const box = page.getByRole('dialog', { name: 'Frame viewer' });
  await expect(box).toBeVisible();
  await expect(box.locator('img')).toHaveAttribute('alt', /^Frame 2 at 0:02/);
  await page.keyboard.press('ArrowRight');
  await expect(box.locator('img')).toHaveAttribute('alt', /^Frame 3 at 0:04/);
  await page.keyboard.press('ArrowRight');
  await expect(box.locator('img')).toHaveAttribute('alt', /^Frame 3/);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(box.locator('img')).toHaveAttribute('alt', /^Frame 1 at 0:00/);

  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
});

test('a Frame appears while the Article is still streaming', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://www.youtube.com/watch?v=aaaaaaaaaaa');
  await page.getByRole('button', { name: 'Read it' }).click();

  const article = page.locator('article.wl-prose');
  await expect(article.locator('.wl-caret')).toBeVisible();
  await expect(article.locator('figure img').first()).toBeVisible();
  await expect(article).not.toContainText('[[F');
});

test('an invalid link shows an inline error', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://example.com/video');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(page.getByRole('alert')).toHaveText("That isn't a YouTube link");
});

for (const [scheme, bg] of [
  ['light', 'rgb(246, 244, 239)'],
  ['dark', 'rgb(20, 19, 17)'],
] as const) {
  test(`design tokens and fonts apply in ${scheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/');
    await expect(page.locator('body')).toHaveCSS('background-color', bg);
    await expect(page.locator('body')).toHaveCSS('font-family', /^Geist/);
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready;
      const uiFont = [...document.fonts].some((f) => f.family.replaceAll('"', '') === 'Geist' && f.status === 'loaded');
      const readingFont = (await document.fonts.load('19px Literata')).length > 0;
      return { uiFont, readingFont };
    });
    expect(loaded).toEqual({ uiFont: true, readingFont: true });
  });
}
