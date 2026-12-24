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

  // Click opens the lightbox on that Frame; left and right page through all inline Frames.
  await images.nth(1).click();
  const box = page.getByRole('dialog', { name: 'Frame viewer' });
  await expect(box).toBeVisible();
  await expect(box.getByRole('img')).toHaveAttribute('alt', /^Frame 2 at 0:02/);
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
