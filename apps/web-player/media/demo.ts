import { expect, type Page } from '@playwright/test';
import { expectPlaying, login, seek } from '../e2e/helpers';
import { click, showPointer } from './capture';

export const nav = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
export const title = (page: Page, name: string) =>
  page.locator('[data-testid^="browse-"], [data-testid="search-results"], [data-testid="mylist-screen"]').getByRole('button', { name });
export const details = (page: Page) => page.getByRole('dialog');

/** Signed in to the demo library (tools/fake-xtream-server/demo.py), on Home, with the covers loaded. */
export async function start(page: Page) {
  await showPointer(page);
  await login(page);
  await nav(page, 'Movies');
  await expect(title(page, 'Tidewalker')).toBeVisible({ timeout: 60_000 });
  await nav(page, 'Home');
  await page.waitForTimeout(1500);
}

/** Account menu → a group → an entry, by their labels. */
export async function menu(page: Page, group: string | null, item: string) {
  await click(page, page.getByRole('button', { name: 'Account menu' }));
  if (group) await click(page, page.getByRole('menuitem', { name: group, exact: true }));
  await click(page, page.getByRole('menuitem', { name: item }));
}

/** Plays a movie from the Movies page, jumps to `seconds` and leaves it running. */
export async function play(page: Page, name: string, seconds = 0) {
  await nav(page, 'Movies');
  await title(page, name).click();
  await details(page)
    .getByRole('button', { name: /^(Play|Resume)/ })
    .click();
  await expectPlaying(page);
  if (seconds) await seek(page, seconds);
}

/** Leaves the player and the details behind it. */
export async function close(page: Page) {
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}
