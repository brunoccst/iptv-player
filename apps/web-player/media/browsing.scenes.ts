import { expect, test } from '@playwright/test';
import { expectPlaying } from '../e2e/helpers';
import { animation, click, pause, picture } from './capture';
import { close, details, nav, play, start, title } from './demo';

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

test('home', async ({ page }) => {
  await animation(page, 'home', async () => {
    for (let i = 0; i < 5; i++) {
      await page.mouse.wheel(0, 320);
      await pause(page, 700);
    }
    await page.mouse.wheel(0, -3000);
    await pause(page);
  });
  await picture(page, 'home');
});

test('continue-watching', async ({ page }) => {
  await play(page, 'Night Freight', 240);
  await pause(page, 1500);
  await close(page);
  await nav(page, 'Home');
  await pause(page, 1500);
  await page.mouse.wheel(0, 250);
  await pause(page, 800);
  await picture(page, 'continue-watching');
  await animation(page, 'continue-watching', async () => {
    await click(page, page.getByRole('region', { name: 'Continue Watching' }).getByRole('button', { name: 'Night Freight' }));
    await expectPlaying(page, 240);
    await pause(page, 1500);
  });
});

test('movies-and-series', async ({ page }) => {
  await nav(page, 'Movies');
  await animation(page, 'movies-and-series', async () => {
    await click(
      page,
      page
        .getByRole('button', { name: /Recently added/ })
        .or(page.getByRole('combobox'))
        .first(),
    );
    await pause(page);
    await page.getByRole('combobox').first().selectOption({ label: 'Highest rated' });
    await pause(page, 1500);
    await click(page, page.getByRole('button', { name: 'Series', exact: true }));
    await pause(page, 1500);
  });
  await picture(page, 'movies-and-series');
});

test('category-chips', async ({ page }) => {
  await page.setViewportSize({ width: 560, height: 720 });
  await nav(page, 'Movies');
  await pause(page);
  await animation(page, 'category-chips', async () => {
    await click(page, page.getByRole('button', { name: 'Show all categories' }));
    await pause(page, 1500);
    await click(page, page.getByRole('tablist', { name: 'Categories' }).getByRole('tab', { name: 'Family' }));
    await pause(page, 1500);
  });
  await picture(page, 'category-chips');
});

test('page-address-desktop', async ({ page }) => {
  await nav(page, 'Movies');
  await animation(page, 'page-address-desktop', async () => {
    await click(page, title(page, 'Salt Road'));
    await pause(page, 1200);
    await page.reload();
    await expect(details(page)).toBeVisible();
    await pause(page, 1500);
  });
  await picture(page, 'page-address-desktop');
});

test('card-menu', async ({ page }) => {
  await nav(page, 'Movies');
  await animation(page, 'card-menu', async () => {
    await click(page, title(page, 'Salt Road'), { button: 'right' });
    await pause(page, 600);
    await picture(page, 'card-menu');
    await click(page, page.getByRole('dialog').getByRole('button', { name: 'Add to My List' }));
    await pause(page, 1200);
  });
});

test('watched-tag', async ({ page }) => {
  await nav(page, 'Movies');
  await animation(page, 'watched-tag', async () => {
    await click(page, title(page, 'Night Freight'), { button: 'right' });
    await pause(page);
    await click(page, page.getByRole('dialog').getByRole('button', { name: 'Mark as watched' }));
    await pause(page, 1500);
  });
  await picture(page, 'watched-tag');
});

test('quality-tag', async ({ page }) => {
  await nav(page, 'Movies');
  await pause(page);
  await animation(page, 'quality-tag', async () => {
    await click(page, title(page, 'Copper Wolves'));
    await pause(page, 1500);
    await page.keyboard.press('Escape');
    await pause(page);
  });
  await picture(page, 'quality-tag');
});

test('titles-channels-and-programmes', async ({ page }) => {
  await nav(page, 'Home');
  await animation(page, 'titles-channels-and-programmes', async () => {
    await click(page, page.getByPlaceholder('Titles, series'));
    await page.keyboard.type('Harbour', { delay: 150 });
    await pause(page, 2000);
    await click(page, page.getByRole('tablist', { name: 'Search' }).getByRole('tab', { name: 'Live TV' }));
    await pause(page, 1500);
  });
  await picture(page, 'titles-channels-and-programmes');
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
