import { expect, test } from '@playwright/test';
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

test('guide-reminders', async ({ page }) => {
  await nav(page, 'Live TV');
  const guide = page.getByTestId('live-main');
  await click(page, guide.getByTestId('live-categories').getByRole('tab', { name: 'News', exact: true }));
  await click(page, guide.getByTestId('live-channels').getByTestId('live-channel-0'));
  const cards = guide.getByTestId('epg-schedule').getByTestId(/^epg-programme-/);
  await expect(cards.filter({ has: page.getByText('●') })).toBeVisible();
  const next = cards.nth((await cards.allInnerTexts()).findIndex((text) => text.includes('●')) + 1);
  await pause(page);
  await animation(page, 'guide-reminders', async () => {
    await click(page, next);
    await pause(page);
    await click(page, guide.getByRole('button', { name: 'Remind me' }));
    await expect(next).toContainText('🔔');
    await pause(page, 1800);
  });
  await picture(page, 'guide-reminders');
});
