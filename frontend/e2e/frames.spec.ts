import { expect, readingView, test } from './fixtures';

test('Frames show inline and open in a lightbox', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await page.getByRole('button', { name: 'Read it' }).click();

  const article = page.locator('article.prose');
  await expect(readingView(page)).toBeVisible();

  // [[F<n>]] became the matching Frame image, not text.
  await expect(article).not.toContainText('[[F');
  const images = article.locator('figure img');
  await expect(images).toHaveCount(3);
  await expect(images.first()).toHaveAttribute('src', '/api/library/dQw4w9WgXcQ/frames/0001.jpg');
  await expect.poll(() => images.first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1024);

  // Each shows its caption; one without (as in older Articles) shows its number.
  const captions = article.locator('figcaption');
  await expect(captions.nth(0)).toContainText('The ember slide, one warm colour from edge to edge');
  await expect(captions.nth(2)).toContainText('Frame 3');

  // Click opens the lightbox on that Frame; left and right page through all inline Frames.
  await images.nth(1).click();
  const box = page.getByRole('dialog', { name: 'Frame viewer' });
  await expect(box).toBeVisible();
  await expect(box.getByRole('img')).toHaveAttribute('alt', /^Frame 2 at 0:02: The ink slide/);
  await expect(box).toContainText('The ink slide right after the cut');
  await page.keyboard.press('ArrowRight');
  await expect(box.getByRole('img')).toHaveAttribute('alt', /^Frame 3 at 0:04/);
  await page.keyboard.press('ArrowRight');
  await expect(box.getByRole('img')).toHaveAttribute('alt', /^Frame 3/);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(box.getByRole('img')).toHaveAttribute('alt', /^Frame 1 at 0:00/);
  await expect(box).toContainText('1 of 3');

  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
});

test('a Frame appears while the Article is still streaming', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://www.youtube.com/watch?v=aaaaaaaaaaa');
  await page.getByRole('button', { name: 'Read it' }).click();

  const article = page.locator('article.prose');
  await expect(article.locator('.caret')).toBeVisible();
  await expect(article.locator('figure img').first()).toBeVisible();
  await expect(article).not.toContainText('[[F');
});

test('a caption is shown as plain text, with any brackets and markup in it', async ({ page }) => {
  const caption = 'Reading <b>"items"</b> & more from a[0]';
  await page.route('**/api/library/dQw4w9WgXcQ', async (route) => {
    const response = await route.fetch();
    const entry = (await response.json()) as { article: string };
    entry.article = `# Captions\n\n## Code [0:00]\n\nText.\n\n[[F1: ${caption}]]\n\nMore.\n`;
    await route.fulfill({ response, json: entry });
  });
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(readingView(page)).toBeVisible();
  const shown = page.locator('article.prose figcaption');
  await expect(shown).toContainText(caption);
  await expect(page.locator('article.prose')).toContainText('More.');
});
