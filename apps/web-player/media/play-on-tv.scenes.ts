import { expect, test } from '@playwright/test';
import { iconPaths } from '../../../packages/shared/src/design/icons';
import { expectPlaying } from '../e2e/helpers';
import path from 'node:path';
import { details, nav, start, title } from './demo';

/** The screens play-on-tv.py puts into its filmed-by-hand mock of Play on TV (run media/play-on-tv.sh). */
const out = (name: string) => ({ path: path.join(process.env.MOCK_OUT!, `${name}.png`) });
test.skip(!process.env.MOCK_OUT, 'run media/play-on-tv.sh');

test.describe('phone', () => {
  test.use({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2 });

  test('play-on-tv phone screens', async ({ page }) => {
    await start(page);
    await nav(page, 'Movies');
    await title(page, 'Night Freight').click();
    const play = details(page).getByRole('button', { name: /^Play/ });
    await expect(play).toBeVisible();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(1500);
    // The button only the phone app has (D-061), drawn as it draws it: its round button with the "tv" icon after Play.
    const box = await details(page)
      .getByTestId('details-mylist')
      .evaluate((bookmark, icon) => {
        const button = bookmark.cloneNode(true) as HTMLElement;
        button.querySelector('path')!.setAttribute('d', icon);
        button.id = 'play-on-tv';
        const row = bookmark.parentElement!;
        row.insertBefore(button, row.children[1]!);
        const { x, y, width, height } = button.getBoundingClientRect();
        return { x: x + width / 2, y: y + height / 2 };
      }, iconPaths.tv);
    await page.screenshot({ ...out('details'), style: 'body ~ div { display: none !important }' });
    console.log(`BUTTON ${box.x} ${box.y}`);
  });
});

test('play-on-tv player screen', async ({ page }) => {
  await start(page);
  await nav(page, 'Movies');
  await title(page, 'Night Freight').click();
  await details(page).getByRole('button', { name: /^Play/ }).click();
  await expectPlaying(page);
  await page.mouse.move(640, 360, { steps: 3 });
  await page.waitForTimeout(400);
  // The controls alone, over black: the mock lays them over the film.
  await page.screenshot({ ...out('player'), style: '.player__video, body ~ div { visibility: hidden !important }' });
});
