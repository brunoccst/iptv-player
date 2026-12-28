import { test } from '@playwright/test';
import { animation, pause, picture } from './capture';
import { play, start } from './demo';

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
