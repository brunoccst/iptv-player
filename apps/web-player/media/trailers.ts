import type { Page } from '@playwright/test';
import { mockYouTube } from './mockYouTube';

/** The fake panel has no trailers: every movie gets one, and our own drawing answers in place of YouTube. */
export async function withTrailers(page: Page) {
  await page.route(/action=get_vod_info/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.info.youtube_trailer = 'demoTrailer';
    await route.fulfill({ response, json: body });
  });
  await page.route(/youtube-nocookie\.com\/embed\//, (route) => route.fulfill({ contentType: 'text/html', body: mockYouTube }));
}
