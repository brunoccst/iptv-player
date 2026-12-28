import { test } from '@playwright/test';
import { animation, click, pause, picture } from './capture';
import { details, nav, start, title } from './demo';
import { withTrailers } from './trailers';

test.beforeEach(async ({ page }) => start(page));

test('movie-and-series-details', async ({ page }) => {
  await nav(page, 'Movies');
  await animation(page, 'movie-and-series-details', async () => {
    await click(page, title(page, 'Harbour of Glass'));
    await pause(page, 1500);
    await click(page, details(page).getByRole('button', { name: 'Mark as watched' }));
    await pause(page, 1500);
  });
  await picture(page, 'movie-and-series-details');
});

test('seasons-and-episodes', async ({ page }) => {
  await nav(page, 'Series');
  await title(page, 'Signal North').click();
  await pause(page);
  await animation(page, 'seasons-and-episodes', async () => {
    const episodes = details(page).getByRole('region', { name: 'Episodes' });
    await episodes.getByRole('combobox').first().selectOption({ label: 'Season 2' });
    await pause(page, 1500);
    await click(page, episodes.getByRole('button', { name: /^More options for / }).first());
    await pause(page, 1500);
  });
  await picture(page, 'seasons-and-episodes');
});

// A narrow window. The pictures of this feature in documentation/FEATURES.md come from a phone (apps/tv-app/media).
test('buttons-in-the-details-desktop', async ({ page }) => {
  await withTrailers(page);
  await page.reload();
  await nav(page, 'Movies');
  await page.setViewportSize({ width: 400, height: 700 });
  await title(page, 'Harbour of Glass').click();
  await pause(page, 1200);
  await animation(page, 'buttons-in-the-details-desktop', async () => {
    await click(page, details(page).getByRole('button', { name: 'More options' }));
    await pause(page, 1500);
    await click(page, page.getByRole('menuitem', { name: 'Add to My List' }));
    await pause(page);
    await click(page, details(page).getByRole('button', { name: 'More options' }));
    await pause(page, 1500);
  });
  await picture(page, 'buttons-in-the-details-desktop');
});
