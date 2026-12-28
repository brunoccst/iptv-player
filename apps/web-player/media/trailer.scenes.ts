import { test } from '@playwright/test';
import { animation, pause, picture } from './capture';
import { start } from './demo';
import { mockYouTube } from './mockYouTube';

test('home-trailer', async ({ page }) => {
  // The fake panel has no trailers: give every movie one, and answer for YouTube with our own drawing.
  await page.route(/action=get_vod_info/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.info.youtube_trailer = 'demoTrailer';
    await route.fulfill({ response, json: body });
  });
  await page.route(/youtube-nocookie\.com\/embed\//, (route) => route.fulfill({ contentType: 'text/html', body: mockYouTube }));
  await start(page);
  // Home opened again: the trailer's 3 seconds start over while the animation runs.
  await page.reload();
  await page.getByTestId('hero').waitFor();
  await animation(page, 'home-trailer', () => pause(page, 6500));
  await picture(page, 'home-trailer');
});
