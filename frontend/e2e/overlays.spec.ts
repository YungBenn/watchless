import { devices, expect, openMore, readingView, settled, test, type Locator, type Page } from './fixtures';

async function readArticle(page: Page) {
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://youtu.be/dQw4w9WgXcQ');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(readingView(page)).toBeVisible({ timeout: 20_000 });
}
const viewer = (page: Page) => page.getByRole('dialog', { name: 'Frame viewer' });

/** One finger from the middle of `on` (or `top` px under its top edge) by dx, dy, with real touch events. */
async function drag(page: Page, on: Locator, dx: number, dy: number, { top, hold = 300 }: { top?: number; hold?: number } = {}) {
  const box = (await on.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + (top ?? box.height / 2);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 8; i++)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / 8, y: y + (dy * i) / 8 }] });
  await page.waitForTimeout(hold); // a held drag, not a flick
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test.describe('on a phone', () => {
  const { viewport, userAgent, deviceScaleFactor } = devices['iPhone 13'];
  test.use({ viewport, userAgent, deviceScaleFactor, hasTouch: true, isMobile: true });

  test('a sheet is pulled down to close, and goes back after a short pull', async ({ page }) => {
    await readArticle(page);
    const open = page.getByRole('navigation', { name: 'Reading tools' }).getByRole('button', { name: 'Contents' });
    const sheet = page.getByRole('dialog', { name: /Contents/ });
    await open.tap();
    await settled(sheet);
    const rest = await sheet.boundingBox();
    expect(rest!.y + rest!.height).toBeCloseTo(viewport.height, 0);
    await drag(page, sheet, 0, 30, { top: 12 });
    await settled(sheet);
    expect(await sheet.boundingBox()).toEqual(rest);
    await drag(page, sheet, 0, 170, { top: 12 });
    await expect(sheet).toBeHidden();
    await open.tap(); // nothing of the pull is left over
    await settled(sheet);
    expect(await sheet.boundingBox()).toEqual(rest);
    await page.touchscreen.tap(195, 80);
    await expect(sheet).toBeHidden();

    const more = await openMore(page);
    await drag(page, more, 0, 120, { top: 12 });
    await expect(more).toBeHidden();
  });

  test('Frames are swiped sideways, and down to close', async ({ page }) => {
    await readArticle(page);
    await page.locator('article.prose figure button').first().tap();
    await expect(viewer(page)).toContainText('1 of 3');
    await page.waitForTimeout(400);
    await drag(page, viewer(page).getByRole('img'), -250, 0);
    await expect(viewer(page)).toContainText('2 of 3');
    await expect(viewer(page).getByRole('img')).toHaveAttribute('alt', /^Frame 2/);
    await page.waitForTimeout(400);
    expect((await viewer(page).getByRole('img').boundingBox())!.width).toBeGreaterThan(viewport.width * 0.9);
    await drag(page, viewer(page).getByRole('img'), 0, 220);
    await expect(viewer(page)).toBeHidden();
    await expect(page.locator('[data-frame="2"]')).toBeInViewport();
  });

  test('the progress of the writing stays in view under the top bar', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('YouTube link').fill('https://youtu.be/slow_write1');
    await page.getByRole('button', { name: 'Read it' }).click();
    await expect(page.locator('article.prose h2').nth(1)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('progressbar', { name: 'Overall' })).not.toBeInViewport();
    await expect(page.locator('.line')).toBeInViewport({ ratio: 1 });
  });
});

for (const reducedMotion of ['no-preference', 'reduce'] as const)
  test(`the Frame viewer goes back to the Frame last seen (motion: ${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    const errors: Error[] = [];
    page.on('pageerror', (e) => errors.push(e));
    await readArticle(page);
    const frames = page.locator('article.prose figure button');
    await frames.first().focus();
    await page.keyboard.press('Enter');
    await expect(viewer(page)).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(viewer(page)).toContainText('3 of 3');
    await page.keyboard.press('Escape');
    await expect(viewer(page)).toBeHidden();
    await expect(frames.nth(2)).toBeInViewport();
    await expect(frames.nth(2)).toBeFocused();

    // The dark around the Frame closes it too; the Frame itself does not.
    await page.keyboard.press('Enter');
    await expect(viewer(page)).toContainText('3 of 3');
    await page.waitForTimeout(400);
    await viewer(page).getByRole('img').click();
    await expect(viewer(page)).toBeVisible();
    await page.mouse.click(20, 400);
    await expect(viewer(page)).toBeHidden();
    expect(errors).toEqual([]);
  });

test('a click outside closes the search and a question, without answering it', async ({ page }) => {
  await readArticle(page);
  await page.keyboard.press('ControlOrMeta+k');
  const palette = page.getByRole('dialog', { name: 'Search the Library' });
  await expect(palette).toBeVisible();
  await page.mouse.click(20, 600);
  await expect(palette).toBeHidden();

  await (await openMore(page)).getByRole('button', { name: 'Regenerate' }).click();
  const question = page.getByRole('dialog', { name: 'Regenerate this Article?' });
  await expect(question).toBeVisible();
  await page.mouse.click(20, 600);
  await expect(question).toBeHidden();
  await expect(page.getByText('Rewriting this Article')).toHaveCount(0);
});

test('with reduced motion overlays open and close at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.keyboard.press('Shift+?');
  const keys = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(keys).toBeVisible();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(keys).toBeHidden();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
