import { expect, test, type Page } from './fixtures';

const SECTIONS = Array.from({ length: 12 }, (_, i) => `## Part ${i + 1} [0:0${i % 10}]\n\n${'word '.repeat(150)}\n\n`);

/** Replaces the server's event stream with one the test drives, over a fabricated running Job. */
async function driven(page: Page) {
  const snapshot = {
    videoId: 'dQw4w9WgXcQ',
    kind: 'new',
    status: 'running',
    stages: [
      { name: 'download', status: 'done', progress: 1 },
      { name: 'transcribe', status: 'running', progress: 0.42 },
      { name: 'frames', status: 'waiting', progress: 0 },
      { name: 'write', status: 'waiting', progress: 0 },
    ],
    frames: [],
    language: null,
    article: '',
    error: null,
  };
  await page.route('**/api/jobs/current', (route) => route.fulfill({ json: snapshot }));
  await page.addInitScript(() => {
    const w = window as unknown as { __sources: EventTarget[]; EventSource: unknown };
    w.__sources = [];
    w.EventSource = class extends EventTarget {
      constructor() {
        super();
        w.__sources.push(this);
      }
      close() {}
    };
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Turning the video into an article' })).toBeVisible();
  return (event: string, data: unknown) =>
    page.evaluate(
      ([e, d]) =>
        (window as unknown as { __sources: EventTarget[] }).__sources.forEach((s) =>
          s.dispatchEvent(new MessageEvent(e, { data: d })),
        ),
      [event, JSON.stringify(data)],
    );
}

test('progress shows in the tab title, the sidebar and a live region', async ({ page }) => {
  const emit = await driven(page);
  await expect(page).toHaveTitle('Transcribing 42% · Watchless');
  const live = page.locator('.side__live');
  await expect(live).toHaveText('Transcribing 42%');
  const region = page.locator('[role="status"][aria-live="polite"]');
  await expect(region).toHaveText('Transcribing 40%');

  await emit('progress', { stage: 'transcribe', progress: 0.47 });
  await expect(page).toHaveTitle('Transcribing 47% · Watchless');
  await expect(region).toHaveText('Transcribing 40%'); // announced per 10%, not per tick
  await emit('progress', { stage: 'transcribe', progress: 0.5 });
  await expect(region).toHaveText('Transcribing 50%');

  // The sidebar status stays in other views.
  await page.getByRole('button', { name: 'New video' }).click();
  await expect(live).toBeVisible();

  await emit('done', {});
  await expect(page).toHaveTitle('Watchless');
  await expect(region).toHaveText('Article ready');
  await expect(live).toHaveCount(0);
});

test('the view follows streaming text until I scroll up, then offers Jump to latest', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 });
  const emit = await driven(page);
  await emit('stage', { stage: 'transcribe', status: 'done' });
  await emit('stage', { stage: 'write', status: 'running' });
  const jump = page.getByRole('button', { name: 'Jump to latest' });
  const toc = page.getByRole('navigation', { name: 'Table of contents' });
  const atEnd = () => page.evaluate(() => document.documentElement.scrollHeight - scrollY - innerHeight < 80);

  let sent = 0;
  const stream = async (n: number) => {
    for (const end = sent + n; sent < end; sent++) await emit('article', { text: SECTIONS[sent] });
  };
  await stream(3);
  await expect.poll(atEnd).toBe(true);
  await expect(jump).toHaveCount(0);
  await expect(toc.getByRole('link')).toHaveText(['Part 1', 'Part 2', 'Part 3']);

  // Scrolling up stops following; new text no longer moves the view.
  await page.mouse.wheel(0, -600);
  await expect(jump).toBeVisible();
  const y = await page.evaluate(() => scrollY);
  await stream(3);
  expect(await page.evaluate(() => scrollY)).toBe(y);
  await expect(toc.getByRole('link')).toHaveCount(6);

  // Jump to latest follows again.
  await jump.click();
  await expect(jump).toHaveCount(0);
  await expect.poll(atEnd).toBe(true);
  await stream(2);
  await expect.poll(atEnd).toBe(true);
});

test('refreshing mid-Job reconnects and catches up to the finished Article', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(page.locator('.side__live')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Article ready' })).toBeVisible();
  await expect(page.locator('article.wl-prose')).toContainText('The cut to ink');
  await expect(page).toHaveTitle('Watchless');
});
