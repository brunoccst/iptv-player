import { test } from '@playwright/test';
import { expectPlaying } from '../e2e/helpers';
import { animation, click, pause, picture } from './capture';
import { nav, start } from './demo';

test.beforeEach(async ({ page }) => start(page));

test('tv-guide', async ({ page }) => {
  await nav(page, 'Live TV');
  await pause(page, 1500);
  await animation(page, 'tv-guide', async () => {
    const guide = page.getByTestId('live-main');
    await click(page, guide.getByTestId('live-categories').getByRole('tab', { name: 'Sports' }));
    await pause(page);
    await click(page, page.getByTestId('guide-later'));
    await pause(page, 1500);
  });
  await picture(page, 'tv-guide');
});

test('favorite-channels', async ({ page }) => {
  await nav(page, 'Live TV');
  await pause(page, 1500);
  await animation(page, 'favorite-channels', async () => {
    const guide = page.getByTestId('live-main');
    await click(page, guide.getByTestId('live-channels').getByTestId('live-channel-0'));
    await click(page, guide.getByRole('button', { name: /^Add .+ to favorites$/ }));
    await pause(page);
    await click(page, guide.getByTestId('live-categories').getByRole('tab', { name: 'Favorites' }));
    await pause(page, 1500);
  });
  await picture(page, 'favorite-channels');
});

test('catch-up', async ({ page }) => {
  await nav(page, 'Live TV');
  const guide = page.getByTestId('live-main');
  await guide.getByTestId('live-categories').getByRole('tab', { name: 'Sports' }).click();
  await guide.getByTestId('live-channels').getByTestId('live-channel-0').hover();
  await page.getByTestId('guide-earlier').click();
  await pause(page, 1200);
  await page.getByTestId('guide-earlier').click();
  await pause(page, 1500);
  await picture(page, 'catch-up');
  await animation(page, 'catch-up', async () => {
    await click(
      page,
      guide
        .getByTestId('epg-schedule')
        .getByTestId(/^epg-programme-/)
        .filter({ hasText: '↺' })
        .first(),
    );
    await pause(page, 1200);
    await click(page, page.getByTestId('preview-catchup-button'));
    await expectPlaying(page, 1);
    await pause(page, 1500);
  });
});

test('guide-over-the-playing-channel', async ({ page }) => {
  await nav(page, 'Live TV');
  const channel = page.getByTestId('live-channels').getByTestId('live-channel-0');
  await channel.click();
  await channel.click();
  await expectPlaying(page, 1);
  await animation(page, 'guide-over-the-playing-channel', async () => {
    await page.mouse.move(640, 400, { steps: 5 });
    await click(page, page.getByRole('button', { name: 'Guide', exact: true }));
    await pause(page, 1500);
    const panel = page.getByRole('complementary', { name: 'Guide' });
    await click(page, panel.getByTestId(/^guide-open-/).first());
    await pause(page, 2000);
  });
  await picture(page, 'guide-over-the-playing-channel');
});

test('channels-watched-last', async ({ page }) => {
  await nav(page, 'Live TV');
  for (const index of [0, 1]) {
    const channel = page.getByTestId('live-channels').getByTestId(`live-channel-${index}`);
    await channel.click();
    await channel.click();
    await expectPlaying(page, 1);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
  }
  await animation(page, 'channels-watched-last', async () => {
    await click(page, page.getByRole('button', { name: 'Home', exact: true }));
    await page.getByTestId('row-live').scrollIntoViewIfNeeded();
    await pause(page, 2000);
  });
  await picture(page, 'channels-watched-last');
});
