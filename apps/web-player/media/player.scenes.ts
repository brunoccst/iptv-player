import { expect, test } from '@playwright/test';
import { expectPlaying } from '../e2e/helpers';
import { animation, click, pause, picture } from './capture';
import { details, menu, nav, play, start, title } from './demo';

test.beforeEach(async ({ page }) => start(page));

test('playback-controls', async ({ page }) => {
  await play(page, 'Night Freight', 60);
  await page.mouse.move(640, 400);
  await animation(page, 'playback-controls', async () => {
    await page.mouse.move(640, 420, { steps: 5 });
    await pause(page, 800);
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('ArrowRight');
      await pause(page, 600);
    }
    const rail = (await page.getByTestId('timeline-rail').boundingBox())!;
    await page.mouse.move(rail.x + rail.width * 0.6, rail.y + 2, { steps: 10 });
    await pause(page, 1500);
  });
  await page.mouse.move(600, 500, { steps: 3 });
  await pause(page, 500);
  await picture(page, 'playback-controls');
});

test('audio-subtitles-versions-and-episodes', async ({ page }) => {
  await nav(page, 'Series');
  await title(page, 'Signal North').click();
  await details(page)
    .getByRole('button', { name: /^Play .*Pilot/ })
    .first()
    .click();
  await expectPlaying(page);
  await animation(page, 'audio-subtitles-versions-and-episodes', async () => {
    await page.mouse.move(640, 400, { steps: 5 });
    await click(page, page.getByRole('button', { name: 'Audio', exact: true }));
    await pause(page);
    const panel = page.getByRole('dialog', { name: /Audio, subtitles/ });
    await click(page, panel.getByRole('button', { name: 'Episodes' }));
    await pause(page, 1500);
  });
  await picture(page, 'audio-subtitles-versions-and-episodes');
});

test('picture-in-picture', async ({ page }) => {
  await play(page, 'Night Freight', 60);
  await animation(page, 'picture-in-picture', async () => {
    await page.mouse.move(640, 400, { steps: 5 });
    await pause(page);
    await page.mouse.move(1100, 660, { steps: 10 });
    await pause(page, 1500);
  });
  await page.mouse.move(600, 500, { steps: 3 });
  await pause(page, 500);
  await picture(page, 'picture-in-picture');
});

test('playback-errors', async ({ page }) => {
  await page.route('**/{movie,media}/**', (route) => route.fulfill({ status: 404 }));
  await nav(page, 'Movies');
  await title(page, 'Night Freight').click();
  await animation(page, 'playback-errors', async () => {
    await click(page, details(page).getByRole('button', { name: 'Play' }));
    await expect(page.getByRole('alert').first()).toBeVisible({ timeout: 60_000 });
    await pause(page, 2000);
  });
  await picture(page, 'playback-errors');
});

test('connection-limit', async ({ page }) => {
  await page.route('**/player_api.php*', async (route) => {
    if (new URL(route.request().url()).searchParams.get('action')) return route.continue();
    const answer = await route.fetch();
    const body = await answer.json();
    body.user_info.active_cons = body.user_info.max_connections;
    await route.fulfill({ response: answer, json: body });
  });
  await nav(page, 'Movies');
  await title(page, 'Night Freight').click();
  await animation(page, 'connection-limit', async () => {
    await click(page, details(page).getByRole('button', { name: 'Play' }));
    await expect(page.getByTestId('player-connection-limit')).toBeVisible();
    await pause(page, 2000);
  });
  await picture(page, 'connection-limit');
});

test('automatic-subtitles', async ({ page }) => {
  await animation(page, 'automatic-subtitles', async () => {
    await menu(page, 'App', 'Automatic subtitles');
    const dialog = page.getByRole('dialog', { name: 'Automatic subtitles' });
    await click(page, dialog.getByRole('button', { name: 'Off' }));
    await click(page, dialog.getByLabel('API key'));
    await page.keyboard.type('your-opensubtitles-key', { delay: 40 });
    await pause(page);
    await picture(page, 'automatic-subtitles');
    await click(page, dialog.getByRole('button', { name: 'Save' }));
    await pause(page);
  });
});
