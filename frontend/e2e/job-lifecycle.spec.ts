import { expect, openRail, readingView, test, type Page } from './fixtures';

// The fake Writer streams slowly for ids starting with "slow", long enough to cancel.
const VIDEO = 'slow_cycle1';
const LONG = { timeout: 20_000 };

const step = (page: Page, stage: string) => page.locator(`.stage[data-stage="${stage}"]`);

test('one Job at a time, cancel keeps finished Stages, then Resume and Regenerate', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  const input = page.getByLabel('YouTube link');
  const home = page.getByRole('link', { name: 'Watchless home' });

  await input.fill(`https://youtu.be/${VIDEO}`);
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(step(page, 'write')).toHaveClass(/is-running/);

  // A second Video is refused while this one runs, with a way back to the running Job.
  await home.click();
  await input.fill('https://youtu.be/second_vid1');
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(page.getByRole('alert')).toContainText('A video is already processing');
  await page.getByRole('button', { name: 'Go to the running Job →' }).click();
  await expect(step(page, 'write')).toHaveClass(/is-running/);

  // The entry being processed can't be deleted.
  const rail = await openRail(page);
  const item = rail.locator('.rail__row'); // the Library starts empty: this Video is its only entry
  await expect(item).toContainText('Processing');
  await expect(item.getByRole('button', { name: /^Delete / })).toBeDisabled();
  await page.keyboard.press('Escape');

  // Cancel asks first: keeping going leaves the Job running.
  const progress = page.getByRole('region', { name: 'Article' });
  await progress.getByRole('button', { name: 'Cancel' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cancel this Job?' });
  await expect(dialog).toContainText('The Stages that finished are kept');
  await dialog.getByRole('button', { name: 'Keep going' }).click();
  await expect(dialog).toBeHidden();
  await expect(step(page, 'write')).toHaveClass(/is-running/);

  await progress.getByRole('button', { name: 'Cancel' }).click();
  await dialog.getByRole('button', { name: 'Cancel Job' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Job cancelled' })).toBeVisible();
  for (const done of ['download', 'transcribe', 'frames']) await expect(step(page, done)).toHaveClass(/is-done/);
  await expect(step(page, 'write')).toHaveClass(/is-waiting/);
  await openRail(page);
  await expect(item).toContainText('Stopped before Write article');
  await expect(item.getByRole('button', { name: /^Delete / })).toBeEnabled();

  // The opened entry explains where it stopped.
  await item.locator('.rail__item').click();
  const missing = page.locator('main.missing');
  await expect(missing).toContainText('it stopped before Write article');
  await expect(missing.getByRole('button', { name: 'Resume from Write article' })).toBeVisible();

  // The preview offers Resume for an incomplete entry, which runs only the unfinished write Stage.
  await home.click();
  await input.fill(`https://youtu.be/${VIDEO}`);
  await expect(page.getByText('Already in the Library, stopped before Write article.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Read it' })).toHaveCount(0);
  await page.locator('form').getByRole('button', { name: 'Resume' }).click();
  for (const done of ['download', 'transcribe', 'frames']) await expect(step(page, done)).toHaveClass(/is-done/);
  await expect(readingView(page)).toBeVisible(LONG);

  // A complete entry offers Open article or Regenerate. While the new Article is written, the old
  // one stays readable in full under a notice; a cancelled Regenerate keeps it.
  await home.click();
  await input.fill(`https://youtu.be/${VIDEO}`);
  await expect(page.getByRole('button', { name: 'Open article' })).toBeVisible();
  await page.getByRole('button', { name: 'Regenerate' }).click();
  await page.getByRole('dialog', { name: 'Regenerate this Article?' }).getByRole('button', { name: 'Regenerate' }).click();
  const rewriting = page.getByRole('status').filter({ hasText: 'Rewriting this Article' });
  await expect(rewriting).toBeVisible();
  await expect(page.locator('article.prose')).toContainText("Don't watch it. Read it.");
  await expect(page.locator('article.prose')).not.toHaveAttribute('aria-busy', 'true');

  await rewriting.getByRole('button', { name: 'See progress →' }).click();
  await expect(step(page, 'write')).toHaveClass(/is-running/);
  for (const done of ['download', 'transcribe', 'frames']) await expect(step(page, done)).toHaveClass(/is-done/);
  await progress.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toContainText('The old Article stays as it is.');
  await dialog.getByRole('button', { name: 'Cancel Job' }).click();
  await expect(page.getByRole('heading', { name: 'Job cancelled' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Regenerate' })).toBeVisible();

  await openRail(page);
  await expect(item.locator('.badge')).toHaveCount(0); // still complete
  await item.locator('.rail__item').click();
  await expect(page.locator('article.prose h1')).toHaveText('How scene changes become Frames');
  await expect(page.locator('article.prose')).toContainText("Don't watch it. Read it.");
});

test('a cancel that comes too late still ends on the finished Article', async ({ page, request }) => {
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
  await page.getByRole('region', { name: 'Article' }).getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('dialog', { name: 'Cancel this Job?' }).getByRole('button', { name: 'Cancel Job' }).click();
  await expect(readingView(page)).toBeVisible(LONG);
  await expect(page.locator('article.prose')).toContainText("Don't watch it. Read it.");
});
