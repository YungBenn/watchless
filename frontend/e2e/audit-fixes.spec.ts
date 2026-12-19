import { expect, openMore, readingView, test, type Page } from './fixtures';

const LONG = { timeout: 20_000 };

async function readArticle(page: Page, id = 'dQw4w9WgXcQ') {
  await page.goto('/');
  await page.getByLabel('YouTube link').fill(`https://youtu.be/${id}`);
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(readingView(page)).toBeVisible(LONG);
}

test('inline Markdown in an Article title is rendered, never shown as raw characters', async ({ page }) => {
  // The fake Writer's title is plain, so the stored Article is served with a styled one.
  await page.route('**/api/library/dQw4w9WgXcQ', async (route) => {
    const response = await route.fetch();
    const entry = (await response.json()) as { article: string };
    entry.article = entry.article.replace(/^# .*/m, '# Lessons in C# (From *Data-Intensive Apps*)');
    await route.fulfill({ response, json: entry });
  });
  await readArticle(page);
  const plain = 'Lessons in C# (From Data-Intensive Apps)';
  await expect(page.locator('article.prose h1')).toHaveText(plain);
  await expect(page.locator('article.prose h1 em')).toHaveText('Data-Intensive Apps');
  await expect(page.locator('.bar__title')).toHaveText(plain);

  await page.getByRole('link', { name: 'Watchless home' }).click();
  await expect(page.getByRole('region', { name: 'Continue reading' }).locator('.card__title')).toHaveText(plain);
});

test('shortcuts work after going back to the start page', async ({ page }) => {
  await readArticle(page);
  await page.getByRole('link', { name: 'Watchless home' }).click();
  const url = page.getByLabel('YouTube link');
  await expect(url).toBeVisible();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await page.keyboard.press('Shift+?');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('[');
  await expect(page.getByLabel('Filter the Library')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(url).toHaveValue('');

  // Asking for a new video is the one way back that puts the cursor in the field.
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('button', { name: '+ Read a new video' }).click();
  await expect(url).toBeFocused();
});

test('"Library" always opens the rail, "Search" the palette and "Home" the start page', async ({ page }) => {
  await readArticle(page);
  const filter = page.getByLabel('Filter the Library');
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('button', { name: 'Library' }).click();
  await expect(filter).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: 'Watchless home' }).click();
  await page.getByRole('button', { name: 'Open Library' }).click();
  await expect(filter).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(filter).toBeHidden();

  const search = page.getByRole('button', { name: 'Search the Library' });
  await expect(search).toContainText('Search');
  await search.click();
  await expect(page.getByRole('dialog', { name: 'Search the Library' })).toBeVisible();
});

test('Regenerate asks first and says what it costs', async ({ page }) => {
  await readArticle(page, 'slow_regen1');
  let started = 0;
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/api/jobs')) started++;
  });
  const dialog = page.getByRole('dialog', { name: 'Regenerate this Article?' });
  const regenerate = page.getByRole('button', { name: 'Regenerate' });

  await (await openMore(page)).getByRole('button', { name: 'Regenerate' }).click();
  await expect(dialog).toContainText(/roughly \$\d+\.\d\d/);
  await expect(dialog).toContainText('stays until the new one is complete');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  expect(started).toBe(0);

  // The start page asks the same question.
  await page.getByRole('link', { name: 'Watchless home' }).click();
  await page.getByLabel('YouTube link').fill('https://youtu.be/slow_regen1');
  await regenerate.click();
  await expect(dialog).toBeVisible();
  expect(started).toBe(0);
  await dialog.getByRole('button', { name: 'Regenerate' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Rewriting this Article' })).toBeVisible();
  expect(started).toBe(1);
});

test('the overall progress moves while the Article is written', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://youtu.be/slow_write1');
  await page.getByRole('button', { name: 'Read it' }).click();
  const overall = page.getByRole('progressbar', { name: 'Overall' });
  const now = async () => Number(await overall.getAttribute('aria-valuenow'));
  await expect(page.locator('.stage[data-stage="write"]')).toHaveClass(/is-running/, LONG);
  await expect.poll(now, LONG).toBeGreaterThan(75);
  expect(await now()).toBeLessThan(100);
  await expect(page.locator('.stage[data-stage="write"] .stage__status')).toHaveText(/^\d+%$/);
  await expect(page).toHaveTitle(/^Writing \d+% · Watchless$/);
});

test('Cancel and the top bar stay in view while the Article streams in', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://youtu.be/slow_stick1');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(page.locator('article.prose h2').nth(1)).toBeVisible(LONG);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('link', { name: 'Watchless home' })).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.stage[data-stage="write"]')).toBeInViewport({ ratio: 1 });
});

test('the selected text size stands out from its track in light and dark', async ({ page }) => {
  await readArticle(page);
  const colours = () =>
    page.locator('.sizes').evaluate((track) => [
      getComputedStyle(track).backgroundColor,
      getComputedStyle(track.querySelector('[aria-pressed="true"]')!).backgroundColor,
    ]);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    expect(await colours()).toEqual(
      colorScheme === 'light' ? ['rgb(246, 246, 247)', 'rgb(255, 255, 255)'] : ['rgb(23, 23, 26)', 'rgb(58, 58, 63)'],
    );
  }
  // The theme switch overrides the system's.
  await page.getByRole('button', { name: 'Switch light or dark' }).click();
  expect(await colours()).toEqual(['rgb(246, 246, 247)', 'rgb(255, 255, 255)']);
});

test('the title fits beside the reading tools at 1024 px, and the menu opens under its button', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await readArticle(page);
  expect(await page.locator('.bar__title').evaluate((t) => t.scrollWidth <= t.clientWidth)).toBe(true);
  const menu = await (await openMore(page)).boundingBox();
  const button = await page.getByRole('button', { name: 'More actions' }).boundingBox();
  expect(menu!.x + menu!.width).toBeCloseTo(button!.x + button!.width, 0);
  expect(menu!.y).toBeGreaterThanOrEqual(button!.y + button!.height);
  await page.mouse.click(300, 500);
  await expect(page.getByRole('group', { name: 'Article actions' })).toBeHidden();
});

test('a phone can download and regenerate an Article', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await readArticle(page);
  const sheet = await openMore(page);
  const box = await sheet.boundingBox();
  expect([box!.x, box!.width, box!.y + box!.height]).toEqual([0, 390, 844]);
  const download = page.waitForEvent('download');
  await sheet.getByRole('button', { name: 'Download .md' }).click();
  expect((await download).suggestedFilename()).toBe('How scene changes become Frames.md');
  await expect(sheet).toBeHidden();
  await (await openMore(page)).getByRole('button', { name: 'Regenerate' }).click();
  await expect(page.getByRole('dialog', { name: 'Regenerate this Article?' })).toBeVisible();
});

test('a link typed by hand is only called wrong once it is entered', async ({ page }) => {
  await page.goto('/');
  const url = page.getByLabel('YouTube link');
  const alert = page.getByRole('alert');
  const button = page.locator('form button[type="submit"]');
  await expect(button).toBeDisabled();
  await expect(button).toHaveCSS('opacity', '0.5');

  let checked = page.waitForResponse((r) => r.url().includes('preview'));
  await url.pressSequentially('https://youtu.be/dQw');
  await checked;
  await expect(button).toHaveText(/Read it/);
  await expect(button).toBeEnabled();
  await expect(alert).toHaveCount(0);
  await button.click();
  await expect(alert).toHaveText("That isn't a YouTube link");
  await expect(button).toBeDisabled();

  // Typing on takes the error back, and the button says when the link is being checked.
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route('**/api/preview**', async (route) => {
    await held;
    await route.continue();
  });
  checked = page.waitForResponse((r) => r.url().includes('preview'));
  await url.fill('https://youtu.be/dQw4w9WgXcQ');
  await expect(alert).toHaveCount(0);
  await expect(button).toHaveText(/Checking…/);
  await expect(button).toBeDisabled();
  release();
  await checked;
  await expect(page.locator('.preview')).toBeVisible();
  await expect(button).toBeEnabled();
});

test('a wrong link that is pasted is called wrong right away', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.evaluate(() => navigator.clipboard.writeText('https://example.com/video'));
  await page.getByLabel('YouTube link').focus();
  await page.keyboard.press('ControlOrMeta+v');
  await expect(page.getByRole('alert')).toHaveText("That isn't a YouTube link");
});

test('the Continue stack shows only the front card, with whole lines of text', async ({ page }) => {
  for (const id of ['stack_vid_1', 'stack_vid_2', 'stack_vid_3']) await readArticle(page, id);
  await page.goto('/');
  const cards = page.locator('.card');
  await expect(cards).toHaveCount(3);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator('.card__title').filter({ visible: true })).toHaveCount(1);
    const text = page.locator('.is-front .card__text');
    const lines = await text.evaluate((t) => t.clientHeight / parseFloat(getComputedStyle(t).lineHeight));
    expect(lines).toBe(Math.round(lines));
    const [excerpt, foot] = await Promise.all([text.boundingBox(), page.locator('.is-front .card__foot').boundingBox()]);
    expect(excerpt!.y + excerpt!.height).toBeLessThan(foot!.y);
  }
});

test('going back from an Article on a phone leaves the link field alone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await readArticle(page);
  await page.getByRole('link', { name: 'Home', exact: true }).click();
  await expect(page.getByLabel('YouTube link')).toBeVisible();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await expect(page.getByLabel('YouTube link')).not.toBeFocused();
});

test('a long channel name never pushes the Continue card footer out of the card', async ({ page }) => {
  await page.route('**/api/library**', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replaceAll('Watchless Fixtures', 'The International Conference on Software Engineering and Design');
    await route.fulfill({ response, body });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await readArticle(page);
  await page.evaluate(() => document.getElementById('section-2')!.scrollIntoView());
  await page.mouse.wheel(0, 40);
  await page.getByRole('link', { name: 'Home', exact: true }).click();
  const label = page.locator('.is-front .card__foot > span').first();
  await expect(label).toHaveText('Resume at section 2 →');
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await label.evaluate((l) => l.clientHeight)).toBe(20); // one line
  }
});
