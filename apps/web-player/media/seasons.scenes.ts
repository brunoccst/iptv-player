import { expect, test } from '@playwright/test';
import { animation, click, pause, picture } from './capture';
import { details, nav, start, title } from './demo';

test.beforeEach(async ({ page }) => start(page));

test('new-seasons-of-watched-series', async ({ page }) => {
  await nav(page, 'Series');
  await title(page, 'Greenhouse').click();
  await details(page)
    .getByRole('button', { name: /watched/i })
    .first()
    .click();
  await pause(page, 1500);
  await page.keyboard.press('Escape');
  await nav(page, 'Home');
  // The next start notes the seasons the series has now (DECISIONS.md#d-234).
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible({ timeout: 30_000 });
  await pause(page, 8000);
  // From here on the provider has one season more.
  await page.route('**/player_api.php*', async (route) => {
    if (new URL(route.request().url()).searchParams.get('action') !== 'get_series_info') return route.continue();
    const answer = await route.fetch();
    const info = await answer.json();
    const numbers = Object.keys(info.episodes).map(Number);
    const last = Math.max(...numbers);
    info.seasons.push({ season_number: last + 1, name: `Season ${last + 1}` });
    info.episodes[String(last + 1)] = info.episodes[String(last)].map((e: { id: string }) => ({
      ...e,
      id: `9${e.id}`,
      season: last + 1,
    }));
    await route.fulfill({ response: answer, json: info });
  });
  await animation(page, 'new-seasons-of-watched-series', async () => {
    await page.reload();
    const popup = page.getByRole('dialog', { name: 'New seasons' });
    await expect(popup).toBeVisible({ timeout: 60_000 });
    await pause(page, 2000);
    await picture(page, 'new-seasons-of-watched-series');
    await click(page, popup.getByRole('button', { name: 'More Info' }));
    await pause(page, 2000);
  });
});
