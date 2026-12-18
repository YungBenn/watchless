import { expect, test } from './fixtures';

const CASES = [
  ['dl_blocked_', 'YouTube blocked the request. Wait a few minutes and try again, or update yt-dlp.'],
  ['dl_offline_', "Watchless can't reach YouTube. Check your internet connection and try again."],
] as const;

for (const [id, message] of CASES) {
  test(`a failed download (${id}) explains what happened and what to do`, async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('YouTube link').fill(`https://youtu.be/${id}`);
    await page.getByRole('button', { name: 'Read it' }).click();

    await expect(page.getByRole('heading', { name: "Couldn't finish the download" })).toBeVisible();
    const download = page.locator('.stage[data-stage="download"]');
    await expect(download).toHaveClass(/is-failed/);
    await expect(download.locator('.stage__detail')).toHaveText(message);
    await expect(page.locator('.stage[data-stage="transcribe"]')).toHaveClass(/is-waiting/);
  });
}
