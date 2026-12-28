import { expect, test } from '@playwright/test';
import { login, waitForLibrary } from '../e2e/helpers';
import { animation, still } from './media';
import { mockYouTube } from './mockYouTube';

test('Home trailer', async ({ page }) => {
  // The fake panel has no trailers: give every movie one, and answer for YouTube ourselves.
  await page.route(/action=get_vod_info/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.info.youtube_trailer = 'demoTrailer';
    await route.fulfill({ response, json: body });
  });
  await page.route(/youtube-nocookie\.com\/embed\//, (route) => route.fulfill({ contentType: 'text/html', body: mockYouTube }));
  await login(page);
  await waitForLibrary(page);
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(page.getByTestId('hero')).toBeVisible();
  await animation(page, 'trailer-home-desktop', 8);
  await still(page, 'trailer-home-desktop-still');
});
