import { expect, test, type Page } from './fixtures';

// The fake Writer streams slowly for ids starting with "slow", long enough to cancel.
const VIDEO = 'slow_cycle1';
const LONG = { timeout: 20_000 };

const step = (page: Page, stage: string) => page.locator(`.wl-step[data-stage="${stage}"]`);

test('one Job at a time, cancel keeps finished Stages, then Resume and Regenerate', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  const input = page.getByLabel('YouTube link');
  const side = page.getByRole('complementary', { name: 'Library' });
  const item = side.locator('.side__row'); // the Library starts empty: this Video is its only entry

  await input.fill(`https://youtu.be/${VIDEO}`);
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(step(page, 'write')).toHaveClass(/is-running/);

  // A second Video is refused while this one runs.
  await input.fill('https://youtu.be/second_vid1');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(page.getByRole('alert')).toHaveText('A video is already processing');
  await input.fill('');

  // The entry being processed can't be deleted.
  await expect(item).toContainText('Processing');
  await expect(item.getByRole('button', { name: /^Delete / })).toBeDisabled();

  // Cancel asks first: keeping going leaves the Job running.
  await page.locator('.wl-pipe').getByRole('button', { name: 'Cancel' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cancel this job?' });
  await expect(dialog).toContainText('The Stages that finished are kept');
  await dialog.getByRole('button', { name: 'Keep going' }).click();
  await expect(dialog).toBeHidden();
  await expect(step(page, 'write')).toHaveClass(/is-running/);

  await page.locator('.wl-pipe').getByRole('button', { name: 'Cancel' }).click();
  await dialog.getByRole('button', { name: 'Cancel job' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Cancelled' })).toBeVisible();
  for (const done of ['download', 'transcribe', 'frames']) await expect(step(page, done)).toHaveClass(/is-done/);
  await expect(step(page, 'write')).toHaveClass(/is-waiting/);
  await expect(item).toContainText('Incomplete');
  await expect(item.locator('.wl-badge')).toHaveAttribute('title', 'Stopped before Write article');
  await expect(item.getByRole('button', { name: /^Delete / })).toBeEnabled();

  // The opened entry explains where it stopped.
  await item.locator('.wl-lib-item').click();
  await expect(page.locator('.entry__missing')).toContainText('it stopped before Write article');
  await expect(page.locator('.entry__missing').getByRole('button', { name: 'Resume' })).toBeVisible();

  // The preview offers Resume for an incomplete entry, which runs only the unfinished write Stage.
  await input.fill(`https://youtu.be/${VIDEO}`);
  await expect(page.getByText('Already in the Library, stopped before Write article.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Read it' })).toHaveCount(0);
  await page.locator('form').getByRole('button', { name: 'Resume' }).click();
  for (const done of ['download', 'transcribe', 'frames']) await expect(step(page, done)).toHaveClass(/is-done/);
  await expect(page.getByRole('heading', { name: 'Article ready' })).toBeVisible(LONG);
  await expect(item).toContainText('Complete');

  // A complete entry offers Open article or Regenerate; a cancelled Regenerate keeps the old Article.
  await input.fill(`https://youtu.be/${VIDEO}`);
  await expect(page.getByRole('button', { name: 'Open article' })).toBeVisible();
  await page.getByRole('button', { name: 'Regenerate' }).click();
  await expect(step(page, 'write')).toHaveClass(/is-running/);
  for (const done of ['download', 'transcribe', 'frames']) await expect(step(page, done)).toHaveClass(/is-done/);
  // While the new Article is written, the old one stays readable in full.
  await expect(page.locator('article.wl-prose')).toHaveCount(1);
  await expect(page.locator('article.wl-prose')).toContainText("Don't watch it. Read it.");
  await expect(page.locator('article.wl-prose')).not.toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('.wl-pipe')).toBeVisible();
  await page.locator('.wl-pipe').getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toContainText('The old Article stays as it is.');
  await dialog.getByRole('button', { name: 'Cancel job' }).click();
  await expect(page.getByRole('heading', { name: 'Cancelled' })).toBeVisible();
  await expect(page.locator('.wl-pipe').getByRole('button', { name: 'Regenerate' })).toBeVisible();

  await expect(item).toContainText('Complete');
  await item.locator('.wl-lib-item').click();
  await expect(page.locator('article.wl-prose h1')).toHaveText('How scene changes become Frames');
  await expect(page.locator('article.wl-prose')).toContainText("Don't watch it. Read it.");
});

test('a cancel that comes too late still shows how the Job ended', async ({ page, request }) => {
  await page.goto('/');
  await page.getByLabel('YouTube link').fill('https://youtu.be/slow_late01');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(step(page, 'write')).toHaveClass(/is-running/);

  // The Job finishes before the cancel reaches the server, which answers 404.
  await page.route('**/api/jobs/current', async (route) => {
    if (route.request().method() !== 'DELETE') return route.continue();
    const status = async () => ((await (await request.get('/api/jobs/current')).json()) as { status: string }).status;
    await expect.poll(status, LONG).toBe('done');
    await route.continue();
  });
  await page.locator('.wl-pipe').getByRole('button', { name: 'Cancel' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cancel this job?' });
  await dialog.getByRole('button', { name: 'Cancel job' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('No video is processing', LONG);
  await dialog.getByRole('button', { name: 'Keep going' }).click();
  await expect(page.getByRole('heading', { name: 'Article ready' })).toBeVisible();
  await expect(page.locator('article.wl-prose')).toContainText("Don't watch it. Read it.");
});
