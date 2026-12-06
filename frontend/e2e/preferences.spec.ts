import { expect, test, type Page } from './fixtures';

async function readArticle(page: Page) {
  await page.getByLabel('YouTube link').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(page.getByRole('heading', { name: 'Article ready' })).toBeVisible();
}

test('theme and reading font size persist between visits', async ({ page }) => {
  await page.goto('/');
  const html = page.locator('html');
  await expect(page.getByRole('radio', { name: 'System theme' })).toBeChecked();
  await expect(html).not.toHaveAttribute('data-theme', /.*/);

  await page.getByRole('radio', { name: 'Dark theme' }).click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await readArticle(page);
  await page.getByRole('radio', { name: 'Larger text' }).click();
  const prose = page.locator('article.wl-prose');
  await expect(prose).toHaveCSS('font-size', '20px');
  await page.getByRole('radio', { name: 'Smaller text' }).click();
  await expect(prose).toHaveCSS('font-size', '18px');
  await page.getByRole('radio', { name: 'Larger text' }).click();

  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('radio', { name: 'Dark theme' })).toBeChecked();
  await page.getByRole('radio', { name: 'Light theme' }).click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.getByRole('radio', { name: 'System theme' }).click();
  await expect(html).not.toHaveAttribute('data-theme', /.*/);
  await expect(page.getByRole('radio', { name: 'Larger text' })).toBeChecked();
});

test('system theme follows the OS colour scheme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const bg = await page.locator('body').evaluate((b) => getComputedStyle(b).backgroundColor);
  await page.emulateMedia({ colorScheme: 'light' });
  expect(await page.locator('body').evaluate((b) => getComputedStyle(b).backgroundColor)).not.toBe(bg);
});

test('keyboard shortcuts: Cmd+K, brackets, question mark and Esc', async ({ page }) => {
  await page.goto('/');
  const url = page.getByLabel('YouTube link');
  const search = page.getByLabel('Search the Library');

  await page.keyboard.press('Control+k');
  await expect(url).toBeFocused();
  await page.keyboard.press('Control+k');
  await expect(search).toBeFocused();

  // Brackets toggle the sidebar, but are plain text while typing.
  await page.keyboard.type('[');
  await expect(search).toHaveValue('[');
  await search.fill('');
  await page.getByRole('heading', { level: 1 }).click();
  await page.keyboard.press('[');
  await expect(search).toBeHidden();
  await page.keyboard.press(']');
  await expect(search).toBeVisible();

  await page.keyboard.press('Shift+?');
  const sheet = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText('Focus the link input or the Library search');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');

  // Esc closes the lightbox too.
  await readArticle(page);
  await page.locator('article.wl-prose figure img').first().click();
  const box = page.getByRole('dialog', { name: 'Frame viewer' });
  await expect(box).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
});

test('the whole app is reachable by keyboard, with focus rings and labels', async ({ page }) => {
  await page.goto('/');
  await readArticle(page);

  const seen = new Set<string>();
  await page.getByRole('link', { name: 'Skip to content' }).focus();
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const style = getComputedStyle(el);
      const ring = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
      const wrapRing = !!el.closest('.side__search, .wl-url') && getComputedStyle(el.closest('.side__search, .wl-url')!).boxShadow !== 'none';
      const name = el.getAttribute('aria-label') ?? el.textContent?.trim() ?? '';
      return { tag: el.tagName, name, ring: ring || wrapRing || el.matches('.wl-url__field') };
    });
    if (info.tag === 'BODY') break;
    expect(info.name, `control ${info.tag} has an accessible name`).not.toBe('');
    expect(info.ring, `${info.name} shows a focus ring`).toBe(true);
    seen.add(info.name);
  }
  for (const name of ['Library sidebar', 'YouTube link', 'Search the Library', 'Keyboard shortcuts', 'Copy Markdown'])
    expect([...seen].some((n) => n.startsWith(name)), `${name} in ${[...seen].join(' | ')}`).toBe(true);

  // Frames open from the keyboard.
  await page.locator('article.wl-prose figure button').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Frame viewer' })).toBeVisible();
});

test('reduced motion removes animations and transitions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await expect(page.getByRole('button', { name: 'Read it' })).toBeEnabled();
  const durations = await page.evaluate(() =>
    [...document.querySelectorAll('*')].map((el) => {
      const s = getComputedStyle(el);
      return `${s.transitionDuration}|${s.animationName === 'none' ? '0s' : s.animationDuration}`;
    }),
  );
  const moving = durations.filter((d) => d.split('|').some((t) => t.split(', ').some((x) => parseFloat(x) > 0)));
  expect(moving).toEqual([]);
});

test.describe('at 375 px wide', () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test('nothing overflows, and the Library is a drawer', async ({ page }) => {
    await page.goto('/');
    await readArticle(page);
    const overflow = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('body *')]
          .filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1)
          .map((e) => `${e.tagName}.${e.className}`),
      );
    expect(await overflow()).toEqual([]);
    await expect(page.locator('article.wl-prose')).toHaveCSS('font-size', '18px');

    const search = page.getByLabel('Search the Library');
    await expect(search).toBeHidden();
    await page.getByRole('button', { name: 'Library sidebar' }).click();
    await expect(search).toBeVisible();
    expect(await overflow()).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(search).toBeHidden();

    // Picking an entry closes the drawer and opens it.
    await page.getByRole('button', { name: 'Library sidebar' }).click();
    await page.locator('.wl-lib-item').first().click();
    await expect(search).toBeHidden();
    await expect(page.locator('article.wl-prose')).toBeVisible();
  });
});
