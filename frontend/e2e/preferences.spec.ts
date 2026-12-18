import { expect, openRail, readingView, test, type Page } from './fixtures';

async function readArticle(page: Page) {
  await page.getByLabel('YouTube link').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(readingView(page)).toBeVisible();
}

test('theme and reading font size persist between visits', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const html = page.locator('html');
  const toggle = page.getByRole('button', { name: 'Switch light or dark' });
  await expect(html).not.toHaveAttribute('data-theme', /.*/);

  await toggle.click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(14, 14, 16)');
  await readArticle(page);
  const prose = page.locator('article.prose');
  await page.getByRole('button', { name: 'Large text' }).click();
  await expect(page.getByRole('button', { name: 'Large text' })).toHaveAttribute('aria-pressed', 'true');
  await expect(prose.locator('> p').first()).toHaveCSS('font-size', '21px');
  await page.getByRole('button', { name: 'Small text' }).click();
  await expect(prose.locator('> p').first()).toHaveCSS('font-size', '17px');
  await page.getByRole('button', { name: 'Large text' }).click();

  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await toggle.click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.getByRole('region', { name: 'Continue reading' }).getByRole('button').click();
  await expect(page.getByRole('button', { name: 'Large text' })).toHaveAttribute('aria-pressed', 'true');
});

test('system theme follows the OS colour scheme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const bg = await page.locator('body').evaluate((b) => getComputedStyle(b).backgroundColor);
  await page.emulateMedia({ colorScheme: 'light' });
  expect(await page.locator('body').evaluate((b) => getComputedStyle(b).backgroundColor)).not.toBe(bg);

  // The switch goes to the opposite of what shows now.
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByRole('button', { name: 'Switch light or dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('keyboard shortcuts: Cmd+K, brackets, question mark and Esc', async ({ page }) => {
  await page.goto('/');
  const palette = page.getByRole('dialog', { name: 'Search the Library' });

  await page.keyboard.press('ControlOrMeta+k');
  await expect(palette).toBeVisible();
  await expect(palette.getByLabel('Search title or channel')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(palette).toBeHidden();

  // Brackets show and hide the Library rail, but are plain text while typing.
  const url = page.getByLabel('YouTube link');
  await url.fill('');
  await url.press('[');
  await expect(url).toHaveValue('[');
  await url.fill('');
  const rail = await openRail(page);
  await expect(rail.getByLabel('Filter the Library')).toBeFocused();
  await expect(rail.getByLabel('Filter the Library')).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(rail.getByLabel('Filter the Library')).toBeHidden();

  await page.keyboard.press('Shift+?');
  const sheet = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText('Hide or show the Library rail');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  // Esc closes the lightbox too; the reading view has a button for the shortcut list.
  await readArticle(page);
  await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('article.prose figure img').first().click();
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
      const name = el.getAttribute('aria-label') ?? el.textContent?.trim() ?? '';
      return { tag: el.tagName, name, ring };
    });
    if (info.tag === 'BODY') break;
    expect(info.name, `control ${info.tag} has an accessible name`).not.toBe('');
    expect(info.ring, `${info.name} shows a focus ring`).toBe(true);
    seen.add(info.name);
  }
  for (const name of ['Watchless home', 'Library', 'Medium text', 'Copy Markdown', 'Keyboard shortcuts', 'The ember slide'])
    expect([...seen].some((n) => n.startsWith(name)), `${name} in ${[...seen].join(' | ')}`).toBe(true);

  // Frames open from the keyboard.
  await page.locator('article.prose figure button').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Frame viewer' })).toBeVisible();
});

test('reduced motion removes animations and transitions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://youtu.be/slow_motion');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(page.locator('.stage.is-running')).toBeVisible();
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

  const overflow = (page: Page) =>
    page.evaluate(() =>
      [...document.querySelectorAll('body *')]
        .filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1)
        .map((e) => `${e.tagName}.${e.className}`),
    );

  test('nothing overflows, reading tools float, and the Library is a search', async ({ page }) => {
    await page.goto('/');
    expect(await overflow(page)).toEqual([]);
    await readArticle(page);
    expect(await overflow(page)).toEqual([]);
    await expect(page.locator('article.prose > p').first()).toHaveCSS('font-size', '18px');

    // The floating tools: contents in a sheet, text size, copy.
    const tools = page.getByRole('navigation', { name: 'Reading tools' });
    await tools.getByRole('button', { name: 'Contents' }).click();
    const sheet = page.getByRole('dialog', { name: /Contents/ });
    await sheet.getByRole('button', { name: /The cut to ink/ }).click();
    await expect(sheet).toBeHidden();
    await tools.getByRole('button', { name: 'Text size, now Medium' }).click();
    await expect(page.locator('article.prose > p').first()).toHaveCSS('font-size', '20px');

    // Back to the start page, then the Library from the search button.
    await page.getByRole('link', { name: 'Library', exact: true }).click();
    await expect(page.getByLabel('YouTube link')).toBeVisible();
    expect(await overflow(page)).toEqual([]);
    await page.getByRole('button', { name: 'Search the Library' }).click();
    const palette = page.getByRole('dialog', { name: 'Search the Library' });
    await expect(palette).toBeVisible();
    expect(await overflow(page)).toEqual([]);
    await palette.getByRole('option').first().click();
    await expect(palette).toBeHidden();
    await expect(page.locator('article.prose')).toBeVisible();
  });
});
