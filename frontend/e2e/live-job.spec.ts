import { expect, readingView, test, type APIRequestContext, type Page } from './fixtures';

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
  await expect(page.locator('.stage[data-stage="transcribe"]')).toHaveClass(/is-running/);
  return (event: string, data: unknown) =>
    page.evaluate(
      ([e, d]) =>
        (window as unknown as { __sources: EventTarget[] }).__sources.forEach((s) =>
          s.dispatchEvent(new MessageEvent(e, { data: d })),
        ),
      [event, JSON.stringify(data)],
    );
}

test('progress shows in the tab title, the bar on other pages and a live region', async ({ page }) => {
  const emit = await driven(page);
  await expect(page).toHaveTitle('Transcribing 42% · Watchless');
  await expect(page.locator('.stage[data-stage="transcribe"] .stage__status')).toHaveText('42%');
  const live = page.locator('.live');
  await expect(live).toHaveCount(0); // the Job's own page shows it already
  const region = page.locator('[role="status"][aria-live="polite"]');
  await expect(region).toHaveText('Transcribing 40%');

  await emit('progress', { stage: 'transcribe', progress: 0.47 });
  await expect(page).toHaveTitle('Transcribing 47% · Watchless');
  await expect(region).toHaveText('Transcribing 40%'); // announced per 10%, not per tick
  await emit('progress', { stage: 'transcribe', progress: 0.5 });
  await expect(region).toHaveText('Transcribing 50%');

  // Other pages show it in the bar, and it leads back to the Job.
  await page.getByRole('link', { name: 'Watchless home' }).click();
  await expect(live).toHaveText('Transcribing 50%');
  await live.click();
  await expect(page.locator('.stage[data-stage="transcribe"]')).toHaveClass(/is-running/);
  await page.getByRole('link', { name: 'Watchless home' }).click();

  await emit('done', {});
  await expect(page).toHaveTitle('Watchless');
  await expect(region).toHaveText('Article ready');
  await expect(live).toHaveCount(0);
});

test('the overall progress stays under 100% until the Article is whole', async ({ page }) => {
  const emit = await driven(page);
  for (const stage of ['transcribe', 'frames']) {
    await emit('progress', { stage, progress: 1 });
    await emit('stage', { stage, status: 'done' });
  }
  await emit('stage', { stage: 'write', status: 'running' });
  await emit('progress', { stage: 'write', progress: 0.99 });
  await emit('article', { text: SECTIONS[0] });
  await expect(page.locator('.stage[data-stage="write"] .stage__status')).toHaveText('99%');
  await expect(page.getByRole('progressbar', { name: 'Overall' })).toHaveAttribute('aria-valuenow', '99');
  await expect(page.locator('.total')).toHaveText('99%');
});

test('the view follows streaming text until I scroll up, then offers Jump to latest', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 500 });
  const emit = await driven(page);
  await emit('stage', { stage: 'transcribe', status: 'done' });
  await emit('stage', { stage: 'write', status: 'running' });
  const jump = page.getByRole('button', { name: 'Jump to latest' });
  const article = page.locator('article.prose');
  const atEnd = () => page.evaluate(() => document.documentElement.scrollHeight - scrollY - innerHeight < 80);

  let sent = 0;
  const stream = async (n: number) => {
    for (const end = sent + n; sent < end; sent++) await emit('article', { text: SECTIONS[sent] });
  };
  await stream(3);
  await expect.poll(atEnd).toBe(true);
  await expect(jump).toHaveCount(0);
  await expect(article.getByRole('heading', { level: 2 })).toHaveText(['Part 1 0:00', 'Part 2 0:01', 'Part 3 0:02']);

  // Scrolling up stops following; new text no longer moves the view.
  await page.mouse.wheel(0, -600);
  await expect(jump).toBeVisible();
  const y = await page.evaluate(() => scrollY);
  await stream(3);
  expect(await page.evaluate(() => scrollY)).toBe(y);
  await expect(article.getByRole('heading', { level: 2 })).toHaveCount(6);

  // Jump to latest follows again.
  await jump.click();
  await expect(jump).toHaveCount(0);
  await expect.poll(atEnd).toBe(true);
  await stream(2);
  await expect.poll(atEnd).toBe(true);
});

test('refreshing mid-Job reconnects and catches up to the finished Article', async ({ page }) => {
  await page.goto('/');
  // A slow Video, so the reload lands while the Job still runs.
  await page.getByLabel('YouTube link').fill('https://youtu.be/slow_reload');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(page.locator('.stage').first()).toBeVisible();
  await page.reload();
  await expect(page.locator('.stage[data-stage="write"]')).toBeVisible();
  await expect(readingView(page)).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('article.prose')).toContainText('The cut to ink');
  await expect(page).toHaveTitle('Watchless');
});

/**
 * Drops the event stream right after its first snapshot, as a flaky connection or a stopping server
 * would, so the page keeps reconnecting. Returns how many times it tried, and a way to let the real
 * stream through again.
 */
async function dropStream(page: Page, request: APIRequestContext) {
  let snapshot: string | undefined;
  const tries = { count: 0 };
  const url = '**/api/jobs/current/events';
  await page.route(url, async (route) => {
    tries.count++;
    snapshot ??= await (await request.get('/api/jobs/current')).text();
    await route.fulfill({ contentType: 'text/event-stream', body: `retry: 200\nevent: snapshot\ndata: ${snapshot}\n\n` });
  });
  return { tries, restore: () => page.unroute(url) };
}

test('a dropped stream that missed the end of the Job catches up once, then stops', async ({ page, request }) => {
  let streams = 0;
  page.on('request', (r) => {
    if (r.url().endsWith('/api/jobs/current/events')) streams++;
  });
  await page.goto('/');
  const { tries, restore } = await dropStream(page, request);
  await page.getByLabel('YouTube link').fill('https://youtu.be/slow_drop01');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect.poll(() => tries.count).toBeGreaterThan(1);
  await expect(page.locator('.stage').first()).toBeVisible();

  // The Job ends while the page is disconnected, so its last event never arrives.
  const status = async () => ((await (await request.get('/api/jobs/current')).json()) as { status: string }).status;
  await expect.poll(status, { timeout: 20_000 }).toBe('done');
  await restore();
  await expect(readingView(page)).toBeVisible();
  await expect(page.locator('article.prose')).toContainText("Don't watch it. Read it.");

  // The finished snapshot closes the stream: no reconnecting every few seconds.
  const after = streams;
  await page.waitForTimeout(4_000);
  expect(streams).toBe(after);
});

test('a server restart mid-Job leaves the page on what the server has now', async ({ page, request }) => {
  await page.goto('/');
  const { tries, restore } = await dropStream(page, request);
  await page.getByLabel('YouTube link').fill('https://youtu.be/slow_restrt');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect.poll(() => tries.count).toBeGreaterThan(1);
  await expect(page.locator('.stage').first()).toBeVisible();

  // The server comes back without the Job: the stream is refused, and the page reads the state.
  await request.post('/api/test/reset');
  await restore();
  await expect(page.locator('.stage')).toHaveCount(0);
  await expect(page.locator('.live')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Read it' })).toBeVisible();
});
