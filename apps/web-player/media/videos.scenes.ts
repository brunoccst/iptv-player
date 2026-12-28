import { expect, test } from '@playwright/test';
import { expectPlaying } from '../e2e/helpers';
import { click, pause } from './capture';
import { details, start, title } from './demo';
import { withTrailers } from './trailers';
import { listen, video } from './video';

/** Videos with sound need the virtual screen of record.sh. */
test.skip(!process.env.DEMO_VIDEO, 'run media/record.sh');
test.use({
  headless: false,
  launchOptions: {
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined,
    args: ['--autoplay-policy=no-user-gesture-required', '--window-position=0,0'],
  },
});

test.beforeEach(async ({ page }) => {
  await listen(page);
  await start(page);
});

test('playback-controls', async ({ page }) => {
  await video(page, 'playback-controls', async () => {
    await click(page, page.getByRole('button', { name: 'Movies', exact: true }));
    await pause(page);
    await click(page, title(page, 'Night Freight'));
    await pause(page);
    await click(page, details(page).getByRole('button', { name: 'Play' }));
    await expectPlaying(page);
    await pause(page, 3000);
    await page.mouse.move(640, 420, { steps: 5 });
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('ArrowRight');
      await pause(page, 600);
    }
    await pause(page, 1500);
    const rail = (await page.getByTestId('timeline-rail').boundingBox())!;
    await page.mouse.move(rail.x + rail.width * 0.6, rail.y + 2, { steps: 10 });
    await expect(page.getByTestId('player-preview-frame')).toBeVisible();
    await pause(page, 1500);
    await click(page, page.getByTestId('timeline-rail'));
    await page.mouse.move(640, 420, { steps: 5 });
    await pause(page, 3000);
    await page.keyboard.press('Space');
    await pause(page, 1200);
  });
});

test('audio-subtitles-versions-and-episodes', async ({ page }) => {
  await video(page, 'audio-subtitles-versions-and-episodes', async () => {
    await click(page, page.getByRole('button', { name: 'Series', exact: true }));
    await click(page, title(page, 'Signal North'));
    await click(
      page,
      details(page)
        .getByRole('button', { name: /^Play .*Pilot/ })
        .first(),
    );
    await expectPlaying(page);
    await pause(page, 2500);
    await page.mouse.move(640, 420, { steps: 5 });
    await click(page, page.getByRole('button', { name: 'Audio', exact: true }));
    await pause(page, 1500);
    const panel = page.getByRole('dialog', { name: /Audio, subtitles/ });
    await click(page, panel.getByRole('button', { name: 'Episodes' }));
    await pause(page, 1500);
    await click(page, panel.getByRole('button', { name: /S01E02/ }));
    await expectPlaying(page);
    await pause(page, 3000);
  });
});

test('picture-in-picture', async ({ page }) => {
  await video(page, 'picture-in-picture', async () => {
    await click(page, page.getByRole('button', { name: 'Movies', exact: true }));
    await click(page, title(page, 'Night Freight'));
    await click(page, details(page).getByRole('button', { name: 'Play' }));
    await expectPlaying(page);
    await pause(page, 2000);
    await page.mouse.move(640, 420, { steps: 5 });
    await click(page, page.getByRole('button', { name: 'Picture in picture' }));
    await expect(page.getByRole('button', { name: 'Exit picture in picture' })).toBeVisible();
    await pause(page, 3500);
    await click(page, page.getByRole('button', { name: 'Exit picture in picture' }));
    await pause(page, 1500);
  });
});

test('catch-up', async ({ page }) => {
  await video(page, 'catch-up', async () => {
    await click(page, page.getByRole('button', { name: 'Live TV' }));
    const guide = page.getByTestId('live-main');
    await click(page, guide.getByTestId('live-categories').getByRole('tab', { name: 'Sports' }));
    await guide.getByTestId('live-channels').getByTestId('live-channel-0').hover();
    // The programme on now, from its start; then back to an ended one.
    await click(page, page.getByTestId('guide-restart'));
    await expectPlaying(page, 1);
    await pause(page, 3000);
    await page.keyboard.press('Escape');
    await guide.getByTestId('live-channels').getByTestId('live-channel-0').hover();
    await click(page, page.getByTestId('guide-earlier'));
    await pause(page, 1200);
    await click(page, page.getByTestId('guide-earlier'));
    await pause(page, 1200);
    await click(
      page,
      guide
        .getByTestId('epg-schedule')
        .getByTestId(/^epg-programme-/)
        .filter({ hasText: '↺' })
        .first(),
    );
    await click(page, page.getByTestId('preview-catchup-button'));
    await expectPlaying(page, 1);
    await pause(page, 4000);
  });
});

test('guide-over-the-playing-channel', async ({ page }) => {
  await video(page, 'guide-over-the-playing-channel', async () => {
    await click(page, page.getByRole('button', { name: 'Live TV' }));
    const channel = page.getByTestId('live-channels').getByTestId('live-channel-0');
    await click(page, channel);
    await click(page, channel);
    await expectPlaying(page, 1);
    await pause(page, 2000);
    await page.mouse.move(640, 400, { steps: 5 });
    await click(page, page.getByRole('button', { name: 'Guide', exact: true }));
    await pause(page, 1500);
    const panel = page.getByRole('complementary', { name: 'Guide' });
    await click(page, panel.getByTestId(/^guide-open-/).first());
    await pause(page, 2000);
    await page.keyboard.press('Escape');
    await click(page, panel.getByTestId(/^guide-channel-/).nth(1));
    await pause(page, 3000);
  });
});

test('trailer-button', async ({ page }) => {
  await withTrailers(page);
  await video(page, 'trailer-button', async () => {
    await click(page, page.getByRole('button', { name: 'Movies', exact: true }));
    await click(page, title(page, 'Tidewalker'));
    await pause(page);
    await click(page, details(page).getByRole('button', { name: 'Trailer' }));
    // Ends on the trailer: its sound is read from the player, which closing removes.
    await pause(page, 6000);
  });
});
