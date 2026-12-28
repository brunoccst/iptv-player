import { expect, test } from '@playwright/test';
import { animation, click, pause, picture } from './capture';
import { details, menu, nav, start, title } from './demo';

test.beforeEach(async ({ page }) => start(page));

test('title-grouping', async ({ page }) => {
  await nav(page, 'Movies');
  await animation(page, 'title-grouping', async () => {
    await click(page, title(page, 'Salt Road'));
    await pause(page);
    await click(page, details(page).getByLabel('Version / Stream Quality'));
    await pause(page, 1500);
  });
  await picture(page, 'title-grouping');
});

test('version-choice-and-best', async ({ page }) => {
  await nav(page, 'Movies');
  await title(page, 'Salt Road').click();
  await pause(page);
  await animation(page, 'version-choice-and-best', async () => {
    const versions = details(page).getByLabel('Version / Stream Quality');
    await click(page, versions);
    await versions.selectOption({ index: 1 });
    await pause(page, 1500);
    await versions.selectOption({ index: 0 });
    await pause(page, 1500);
  });
  await picture(page, 'version-choice-and-best');
});

test('library-updates', async ({ page }) => {
  await page.route('**/player_api.php*', async (route) => {
    if (new URL(route.request().url()).searchParams.get('action') !== 'get_vod_streams') return route.continue();
    const answer = await route.fetch();
    const list = await answer.json();
    list.push({ ...list[0], num: 99, stream_id: 9901, name: 'EN - Winter Atlas (2026) [4K]' });
    await route.fulfill({ response: answer, json: list });
  });
  await animation(page, 'library-updates', async () => {
    await menu(page, 'Library & devices', 'Refresh library');
    await expect(page.getByText(/Library updated|up to date/).first()).toBeVisible({ timeout: 60_000 });
    await pause(page, 1500);
  });
  await picture(page, 'library-updates');
});

test('library-banner', async ({ page }) => {
  // The provider answers with an error page from here on: the app says so over every page (D-227, D-230).
  await page.route('**/player_api.php*', (route) =>
    route.fulfill({
      status: 503,
      headers: { 'access-control-allow-origin': '*' },
      contentType: 'text/html',
      body: '<html><title>Service unavailable</title><body>Down for maintenance.</body></html>',
    }),
  );
  await animation(page, 'library-banner', async () => {
    await page.reload();
    await expect(page.getByText(/unavailable/i).first()).toBeVisible({ timeout: 30_000 });
    await pause(page, 1500);
    await nav(page, 'Movies');
    await pause(page, 1800);
  });
  await picture(page, 'library-banner');
});
