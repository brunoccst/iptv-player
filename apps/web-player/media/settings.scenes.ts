import { expect, test } from '@playwright/test';
import { animation, click, pause, picture } from './capture';
import { details, menu, nav, start, title } from './demo';

test.beforeEach(async ({ page }) => start(page));

test('account-menu', async ({ page }) => {
  await animation(page, 'account-menu', async () => {
    await click(page, page.getByRole('button', { name: 'Account menu' }));
    await pause(page);
    await click(page, page.getByRole('menuitem', { name: 'Library & devices' }));
    await pause(page, 1200);
    await picture(page, 'account-menu');
    await click(page, page.getByRole('menuitem', { name: 'Back from Library & devices' }));
    await pause(page);
    await click(page, page.getByRole('menuitem', { name: 'App', exact: true }));
    await pause(page, 1200);
  });
});

test('iptv-account', async ({ page }) => {
  await animation(page, 'iptv-account', async () => {
    await menu(page, null, 'IPTV account');
    await pause(page, 1200);
    await click(page, page.getByRole('button', { name: 'Show' }));
    await pause(page, 1500);
  });
  await picture(page, 'iptv-account');
});

test('backup-and-restore', async ({ page }) => {
  await animation(page, 'backup-and-restore', async () => {
    await menu(page, 'Library & devices', 'Back up & restore');
    await pause(page);
    await click(page, page.getByRole('button', { name: 'Save backup file' }));
    await expect(page.getByRole('dialog').getByRole('status')).toBeVisible();
    await pause(page, 1500);
  });
  await picture(page, 'backup-and-restore');
});

test('offline-downloads', async ({ page }) => {
  await nav(page, 'Movies');
  await animation(page, 'offline-downloads', async () => {
    await click(page, title(page, 'Night Freight'));
    await click(page, details(page).getByRole('button', { name: /Download .* for offline/ }));
    await pause(page, 1500);
    await expect(details(page).getByRole('button', { name: /^Downloaded/ })).toBeVisible({ timeout: 90_000 });
    await page.keyboard.press('Escape');
    await click(page, page.getByRole('button', { name: 'My Downloads' }));
    await pause(page, 1500);
  });
  await picture(page, 'offline-downloads');
});

test('profiles-and-kids', async ({ page }) => {
  await animation(page, 'profiles-and-kids', async () => {
    await menu(page, 'Profiles', 'Manage Profiles');
    await click(page, page.getByRole('button', { name: 'Manage Profiles' }));
    await click(page, page.getByTestId('profile-tile').first());
    const editor = page.getByRole('dialog', { name: 'Edit profile' });
    await click(page, editor.getByRole('radio', { name: 'Robot' }));
    await pause(page);
    await picture(page, 'profiles-and-kids');
    await click(page, editor.getByTestId('profile-save'));
    await pause(page, 1500);
  });
});

test('parental-pin', async ({ page }) => {
  await animation(page, 'parental-pin', async () => {
    await menu(page, 'Profiles', 'Parental PIN');
    await pause(page);
    await picture(page, 'parental-pin');
    await page.keyboard.type('2468', { delay: 300 });
    await pause(page);
    await page.keyboard.type('2468', { delay: 300 });
    await pause(page, 1500);
  });
});

test('content-language-filter', async ({ page }) => {
  await animation(page, 'content-language-filter', async () => {
    await menu(page, 'Profiles', 'Content language filter');
    const dialog = page.getByRole('dialog', { name: /^Content language filter/ });
    await click(page, dialog.getByRole('button', { name: 'German' }));
    await click(page, dialog.getByRole('button', { name: 'English' }));
    await pause(page);
    await picture(page, 'content-language-filter');
    await click(page, dialog.getByRole('button', { name: 'Save' }));
    await nav(page, 'Movies');
    await pause(page, 1500);
  });
});

test('categories-shown', async ({ page }) => {
  await nav(page, 'Movies');
  await animation(page, 'categories-shown', async () => {
    await menu(page, 'Profiles', 'Categories shown');
    const dialog = page.getByRole('dialog', { name: /^Categories shown/ });
    await click(page, dialog.getByRole('checkbox', { name: 'Drama', exact: true }));
    await pause(page);
    await picture(page, 'categories-shown');
    await click(page, dialog.getByRole('button', { name: 'Save' }));
    await pause(page, 1500);
  });
});

test('app-language', async ({ page }) => {
  await animation(page, 'app-language', async () => {
    await menu(page, 'App', 'App language');
    await pause(page);
    await picture(page, 'app-language');
    await click(page, page.getByRole('dialog').getByRole('button', { name: 'Deutsch' }));
    await pause(page, 2000);
  });
});

test('save-and-cancel-in-dialogs', async ({ page }) => {
  await animation(page, 'save-and-cancel-in-dialogs', async () => {
    await menu(page, 'Profiles', 'Content language filter');
    const dialog = page.getByRole('dialog', { name: /^Content language filter/ });
    await click(page, dialog.getByRole('button', { name: 'German' }));
    await pause(page);
    await picture(page, 'save-and-cancel-in-dialogs');
    await click(page, dialog.getByRole('button', { name: 'Cancel' }));
    await pause(page, 1200);
  });
});

test('close-button-in-dialogs', async ({ page }) => {
  await animation(page, 'close-button-in-dialogs', async () => {
    await menu(page, 'App', 'About');
    await pause(page, 1200);
    await picture(page, 'close-button-in-dialogs');
    await click(page, page.getByRole('dialog').getByTestId('dialog-close'));
    await pause(page, 1200);
  });
});

test('about', async ({ page }) => {
  await animation(page, 'about', async () => {
    await menu(page, 'App', 'About');
    await pause(page, 2000);
  });
  await picture(page, 'about');
});

test('diagnostics-log', async ({ page }) => {
  await animation(page, 'diagnostics-log', async () => {
    await menu(page, 'App', 'Log');
    const log = page.getByRole('dialog', { name: 'Log' });
    await pause(page, 1500);
    await log.getByTestId('log-view').hover();
    await page.mouse.wheel(0, -200);
    await pause(page, 1500);
  });
  await picture(page, 'diagnostics-log');
});

test('better-quality-on-my-list', async ({ page }) => {
  // Copper Wolves is only there as CAM; after the refresh the provider also has it in 1080p.
  await nav(page, 'Movies');
  await title(page, 'Copper Wolves').click();
  await details(page).getByRole('button', { name: 'Add Copper Wolves to My List' }).click();
  await page.keyboard.press('Escape');
  await nav(page, 'Home');
  await pause(page, 1500);
  await page.route('**/player_api.php*', async (route) => {
    if (new URL(route.request().url()).searchParams.get('action') !== 'get_vod_streams') return route.continue();
    const answer = await route.fetch();
    const list = await answer.json();
    const cam = list.find((m: { name: string }) => m.name.includes('Copper Wolves'));
    list.push({ ...cam, num: 99, stream_id: 9902, name: 'EN - Copper Wolves (2023) [1080p]' });
    await route.fulfill({ response: answer, json: list });
  });
  await animation(page, 'better-quality-on-my-list', async () => {
    await menu(page, 'Library & devices', 'Refresh library');
    const popup = page.getByRole('dialog', { name: /Better quality/ });
    await expect(popup).toBeVisible({ timeout: 60_000 });
    await pause(page, 2000);
    await picture(page, 'better-quality-on-my-list');
    await click(page, popup.getByRole('button', { name: 'More Info' }));
    await pause(page, 1500);
  });
});
