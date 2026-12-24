import { devices, expect, readingView, test, type Page } from './fixtures';

/** Three (or fewer) unread Articles on the start page, without running a Job for each. */
async function stackOf(page: Page, count = 3) {
  const ids = ['stack_vid_a', 'stack_vid_b', 'stack_vid_c'].slice(0, count);
  const entry = (id: string) => ({
    videoId: id,
    title: `Article ${id.at(-1)!.toUpperCase()}`,
    channel: 'Watchless Fixtures',
    thumbnail: '',
    duration: 60,
    language: 'en',
    state: 'complete',
    partial: false,
    visualsOnly: false,
    active: false,
    nextStage: null,
    frames: [],
  });
  await page.route(/\/api\/library\?q=/, (route) => route.fulfill({ json: ids.map(entry) }));
  await page.route('**/api/library/stack_vid_*', (route) => {
    const e = entry(route.request().url().slice(-11));
    return route.fulfill({ json: { ...e, article: `# ${e.title}\n\n## One\n\n${'Words to read in the excerpt. '.repeat(20)}` } });
  });
  await page.goto('/');
  await expect(page.locator('.card')).toHaveCount(count);
}

const title = (page: Page) => page.locator('.is-front .card__title');
const position = (page: Page) => page.locator('.stack__pos');
const settled = (page: Page) =>
  page.locator('.stack__cards').evaluate((s) => Promise.allSettled(s.getAnimations({ subtree: true }).map((a) => a.finished)));
const offset = (page: Page) => page.locator('.is-front').evaluate((c) => parseFloat(getComputedStyle(c).translate) || 0);
const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

/** Real touch events, so the browser itself decides between a swipe and a scroll. */
async function touch(page: Page, path: [number, number][], { pause = 0, lift = true } = {}) {
  const box = (await page.locator('.is-front').boundingBox())!;
  const at = ([x, y]: [number, number]) => [{ x: box.x + box.width / 2 + x, y: box.y + box.height / 2 + y }];
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at([0, 0]) });
  for (const p of path) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(p) });
  if (pause) await page.waitForTimeout(pause);
  const end = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  if (lift) await end();
  return end;
}
const line = (to: number): [number, number][] => Array.from({ length: 8 }, (_, i) => [(to * (i + 1)) / 8, 0]);

test.describe('touch', () => {
  const { viewport, userAgent, deviceScaleFactor } = devices['iPhone 13'];
  test.use({ viewport, userAgent, deviceScaleFactor, hasTouch: true, isMobile: true });

  test('a swipe either way sends the front card under the stack', async ({ page }) => {
    await stackOf(page);
    await expect(title(page)).toHaveText('Article A');
    await touch(page, line(-160), { pause: 300 });
    await expect(title(page)).toHaveText('Article B');
    await expect(position(page)).toHaveText('2 / 3');
    expect(await noSidewaysScroll(page)).toBe(true);
    await settled(page);
    await touch(page, line(160), { pause: 300 });
    await expect(title(page)).toHaveText('Article C');
    await expect(readingView(page)).toHaveCount(0); // a swipe is not a tap
  });

  test('the card follows the finger, shows the next one, and returns from a short drag', async ({ page }) => {
    await stackOf(page);
    const lift = await touch(page, line(60), { pause: 300, lift: false });
    expect(await offset(page)).toBeGreaterThan(40);
    await expect(page.locator('.is-peek .card__title')).toBeVisible();
    await expect(position(page)).toHaveText('1 / 3');
    await lift();
    await settled(page);
    expect(await offset(page)).toBe(0);
    await expect(title(page)).toHaveText('Article A');
    await expect(page.locator('.card__title').filter({ visible: true })).toHaveCount(1);
  });

  test('a drag taken back before letting go changes nothing', async ({ page }) => {
    await stackOf(page);
    await touch(page, [...line(-180), [-120, 0], [-60, 0], [-10, 0]], { pause: 300 });
    await settled(page);
    await expect(title(page)).toHaveText('Article A');
    expect(await offset(page)).toBe(0);
  });

  test('a quick flick is enough, a tap opens the Article, and an up and down swipe scrolls the page', async ({ page }) => {
    await stackOf(page);
    await touch(page, line(60));
    await expect(title(page)).toHaveText('Article B');
    await settled(page);
    await page.locator('.is-front').scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => scrollY);
    await touch(page, Array.from({ length: 10 }, (_, i): [number, number] => [0, 15 * (i + 1)]));
    await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(before);
    await expect(title(page)).toHaveText('Article B');
    expect(await offset(page)).toBe(0);
    await page.locator('.is-front').tap();
    await expect(readingView(page)).toBeVisible();
  });
});

test('a mouse drag moves the stack without opening the Article', async ({ page }) => {
  await stackOf(page);
  const box = (await page.locator('.is-front').boundingBox())!;
  await page.mouse.move(box.x + 170, box.y + 150);
  await page.mouse.down();
  await page.mouse.move(box.x + 320, box.y + 150, { steps: 6 });
  await page.mouse.up();
  await expect(title(page)).toHaveText('Article B');
  await settled(page);
  await expect(readingView(page)).toHaveCount(0);
  await page.locator('.is-front').click();
  await expect(readingView(page)).toBeVisible();
});

test('the arrow keys move the stack, keep the focus on it, and Enter opens the front card', async ({ page }) => {
  await stackOf(page);
  await page.locator('.is-front').focus();
  await page.keyboard.press('ArrowRight');
  await expect(title(page)).toHaveText('Article B');
  await expect(page.locator('.is-front')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(title(page)).toHaveText('Article C');
  await expect(page.locator('.is-front')).toBeFocused();

  const next = page.getByRole('button', { name: 'Next article' });
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText('Article A');
  await expect(next).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(title(page)).toHaveText('Article B');
  await page.locator('.is-front').press('Enter');
  await expect(readingView(page)).toBeVisible();
});

for (const count of [2, 3])
  test(`fast presses never leave a stack of ${count} out of place`, async ({ page }) => {
    await stackOf(page, count);
    const next = page.getByRole('button', { name: 'Next article' });
    const previous = page.getByRole('button', { name: 'Previous article' });
    const rest = () => page.locator('.is-front').evaluate((c) => JSON.stringify(c.getBoundingClientRect()));
    const before = await rest();
    for (const button of [next, next, previous, next, previous, previous]) await button.click();
    await expect(title(page)).toHaveText('Article A');
    await settled(page);
    expect(await rest()).toBe(before);
    await expect(page.locator('.card__title').filter({ visible: true })).toHaveCount(1);
  });

test('with reduced motion the cards swap at once, by button and by drag', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await stackOf(page);
  const running = () => page.locator('.stack__cards').evaluate((s) => s.getAnimations({ subtree: true }).length);
  await page.getByRole('button', { name: 'Next article' }).click();
  expect(await running()).toBe(0);
  await expect(title(page)).toHaveText('Article B');

  const box = (await page.locator('.is-front').boundingBox())!;
  await page.mouse.move(box.x + 170, box.y + 150);
  await page.mouse.down();
  await page.mouse.move(box.x + 320, box.y + 150, { steps: 6 });
  expect(await offset(page)).toBe(0);
  await expect(page.locator('.card__title').filter({ visible: true })).toHaveCount(1);
  await page.mouse.up();
  expect(await running()).toBe(0);
  await expect(title(page)).toHaveText('Article C');
});
