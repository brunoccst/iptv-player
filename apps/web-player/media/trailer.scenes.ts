import { test } from '@playwright/test';
import { animation, click, pause, picture } from './capture';
import { details, nav, start, title } from './demo';
import { withTrailers } from './trailers';

test('home-trailer', async ({ page }) => {
  await withTrailers(page);
  await start(page);
  // Home opened again: the trailer's 3 seconds start over while the animation runs.
  await page.reload();
  await page.getByTestId('hero').waitFor();
  await animation(page, 'home-trailer', () => pause(page, 6500));
  await picture(page, 'home-trailer');
});

test('trailer-button', async ({ page }) => {
  await withTrailers(page);
  await start(page);
  await nav(page, 'Movies');
  await animation(page, 'trailer-button', async () => {
    await click(page, title(page, 'Tidewalker'));
    await pause(page);
    await click(page, details(page).getByRole('button', { name: 'Trailer' }));
    await pause(page, 2500);
    await click(page, page.getByRole('button', { name: 'Close trailer' }));
    await pause(page);
  });
  await picture(page, 'trailer-button');
});
