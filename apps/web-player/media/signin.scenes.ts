import { expect, test } from '@playwright/test';
import { E2E } from '../e2e/stack';
import { animation, click, pause, picture, showPointer } from './capture';

test('sign-in', async ({ page }) => {
  await showPointer(page);
  await page.goto('/');
  await pause(page);
  await picture(page, 'sign-in');
  await animation(page, 'sign-in', async () => {
    for (const [label, value] of [
      ['Server URL', E2E.panelUrl],
      ['Username', E2E.username],
      ['Password', E2E.password],
    ]) {
      await click(page, page.getByLabel(label!));
      await page.keyboard.type(value!, { delay: 30 });
    }
    await click(page, page.getByRole('button', { name: 'Sign In' }));
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await pause(page, 1500);
  });
});
