import { test } from '@playwright/test';
import { animation, click, pause, picture } from './capture';
import { details, nav, start, title } from './demo';

test.beforeEach(async ({ page }) => start(page));

test('watchlist', async ({ page }) => {
  await nav(page, 'Movies');
  await animation(page, 'watchlist', async () => {
    await click(page, title(page, 'Tidewalker'));
    await pause(page);
    await click(page, details(page).getByRole('button', { name: 'Add Tidewalker to My List' }));
    await pause(page);
    await page.keyboard.press('Escape');
    await click(page, page.getByRole('button', { name: 'My List', exact: true }));
    await pause(page, 1200);
  });
  await picture(page, 'watchlist');
});
