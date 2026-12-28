import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { E2E, repoRoot } from '../e2e/stack';
import { animation, click, pause, picture, showPointer } from './capture';
import { details, menu, nav, title } from './demo';

/**
 * The features only the desktop app has, filmed in the app itself. Needs a display (`xvfb-run -a`), Electron
 * (`npm install` in apps/desktop) and the built web player (`npm run build --workspace=@iptv/web-player`).
 */
const desktopDir = path.join(repoRoot, 'apps/desktop');
const electronPath = () => createRequire(path.join(desktopDir, 'package.json'))('electron') as string;
const installed =
  existsSync(path.join(desktopDir, 'node_modules/electron/dist')) && existsSync(path.join(repoRoot, 'apps/web-player/dist/index.html'));
test.skip(!process.env.DISPLAY || !installed, 'needs a display, Electron in apps/desktop and the built web player');

const temp = () => mkdtempSync(path.join(tmpdir(), 'iptv-media-'));
const apps: ElectronApplication[] = [];

/** `build-config.json` as `npm start` writes it; `updateRepo` is only set for the update scene. */
function prepare(updateRepo = '') {
  spawnSync(process.execPath, ['scripts/prepare.mjs'], { cwd: desktopDir, env: { ...process.env, APP_UPDATE_REPO: updateRepo } });
}

/** A stand-in for VLC, so the app finds one: it only has to start. */
function fakeVlc() {
  const directory = temp();
  writeFileSync(path.join(directory, 'vlc'), '#!/bin/sh\nsleep 3\n');
  chmodSync(path.join(directory, 'vlc'), 0o755);
  return directory;
}

async function launch(args: string[] = []) {
  const app = await electron.launch({
    executablePath: electronPath(),
    args: [desktopDir, '--no-sandbox', ...args],
    env: {
      ...process.env,
      PATH: `${fakeVlc()}:${process.env.PATH}`,
      IPTV_DESKTOP_USER_DATA: temp(),
      XDG_CONFIG_HOME: temp(),
    } as Record<string, string>,
  });
  apps.push(app);
  const page = await app.firstWindow();
  app.process().stderr?.on('data', (d) => console.log('ERR', String(d).slice(0, 300)));
  await page.waitForURL(/^http:\/\/127\.0\.0\.1:\d+\//);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setContentSize(1280, 720));
  await app.evaluate(homeNetwork);
  await showPointer(page);
  await page.reload();
  return { app, page };
}

/**
 * A home network on a machine that has none: the app sees a home address as its own, and requests to it stay on this
 * machine. The app only pairs with home addresses.
 */
function homeNetwork() {
  const HOME = '10.0.0.2';
  const os = process.getBuiltinModule('node:os');
  os.networkInterfaces = () => ({
    eth0: [{ family: 'IPv4', address: HOME, internal: false, netmask: '255.255.255.0', mac: '', cidr: null }],
  });
  process.getBuiltinModule('node:module').syncBuiltinESMExports();
  const agent = process.getBuiltinModule('node:http').globalAgent as unknown as {
    createConnection(options: { host?: string }, done: unknown): unknown;
  };
  const connect = agent.createConnection.bind(agent);
  agent.createConnection = (options, done) => connect(options.host === HOME ? { ...options, host: '127.0.0.1' } : options, done);
}

/** Scans the code with the camera and goes on to the app. */
async function scan(page: Page) {
  await click(page, page.getByTestId('login-scan'));
  await expect(page.getByText('Signed in as demo.', { exact: false })).toBeVisible({ timeout: 60_000 });
  await pause(page, 2500);
  await click(page, page.getByRole('button', { name: 'Done' }));
  await click(page, page.getByTestId('profile-tile').first());
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible({ timeout: 60_000 });
}

async function signIn(page: Page) {
  await page.getByLabel('Server URL').fill(E2E.panelUrl);
  await page.getByLabel('Username').fill(E2E.username);
  await page.getByLabel('Password').fill(E2E.password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await loaded(page);
}

async function loaded(page: Page) {
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible({ timeout: 30_000 });
  await nav(page, 'Movies');
  await expect(title(page, 'Tidewalker')).toBeVisible({ timeout: 60_000 });
  await nav(page, 'Home');
  await page.waitForTimeout(1500);
}

test.beforeEach(() => prepare());
test.afterEach(async () => {
  for (const app of apps.splice(0)) await app.close().catch(() => undefined);
});

test('split-or-merge-titles', async () => {
  const { page } = await launch();
  await signIn(page);
  await nav(page, 'Movies');
  await animation(page, 'split-or-merge-titles', async () => {
    await click(page, title(page, 'Salt Road'));
    await click(page, details(page).getByRole('button', { name: 'Split or merge' }));
    await pause(page, 1500);
    await picture(page, 'split-or-merge-titles');
    await click(page, page.getByRole('button', { name: /^Split off this version/ }));
    await pause(page, 1500);
    await page.keyboard.press('Escape');
    await pause(page, 1800);
  });
});

test('open-in-another-player', async () => {
  const { page } = await launch();
  await signIn(page);
  await nav(page, 'Movies');
  await animation(page, 'open-in-another-player', async () => {
    await click(page, title(page, 'Night Freight'));
    await pause(page, 1200);
    await picture(page, 'open-in-another-player');
    await click(page, details(page).getByRole('button', { name: /VLC/ }));
    await pause(page, 2000);
  });
});

test('start-with-the-computer-desktop', async () => {
  const { page } = await launch();
  await signIn(page);
  await animation(page, 'start-with-the-computer-desktop', async () => {
    await menu(page, 'App', 'Start with the computer');
    const dialog = page.getByRole('dialog', { name: 'Start with the computer' });
    await pause(page);
    await click(page, dialog.getByTestId('startup-toggle'));
    await pause(page);
    await picture(page, 'start-with-the-computer-desktop');
    await click(page, dialog.getByTestId('startup-save'));
    await pause(page, 1200);
  });
});

test('app-updates', async () => {
  prepare('demo/iptv-player');
  const { app, page } = await launch();
  await signIn(page);
  // The newest release as GitHub would answer it, and the download's progress as the installer reports it.
  await app.evaluate(({ net }) => {
    net.fetch = async () => new Response(JSON.stringify({ body: 'Desktop app 9.9.0' }));
  });
  await animation(page, 'app-updates', async () => {
    await menu(page, 'App', 'Check for updates');
    await pause(page, 1500);
    for (const percent of [5, 24, 47, 68, 89, 100]) {
      await app.evaluate(
        ({ BrowserWindow }, p) =>
          BrowserWindow.getAllWindows()[0]?.webContents.send('iptv:update-progress', { version: '9.9.0', percent: p }),
        percent,
      );
      if (percent === 47) await picture(page, 'app-updates');
      await pause(page, 700);
    }
  });
  prepare();
});

/** The code on screen as a camera would see it: a video file for Chromium's fake webcam. */
async function filmCode(page: Page) {
  const directory = temp();
  const png = path.join(directory, 'code.png');
  await page.getByTestId('pairing-qr').screenshot({ path: png });
  const video = path.join(directory, 'camera.y4m');
  const filter = 'scale=360:360:flags=neighbor,pad=640:480:140:60:white,format=yuv420p';
  const made = spawnSync(process.env.FFMPEG || 'ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-loop',
    '1',
    '-i',
    png,
    '-t',
    '2',
    '-r',
    '10',
    '-vf',
    filter,
    video,
  ]);
  expect(made.status).toBe(0);
  return video;
}

const camera = (video: string) => [
  '--use-fake-device-for-media-stream',
  '--use-fake-ui-for-media-stream',
  `--use-file-for-fake-video-capture=${video}`,
];

/** Signed in, showing its code: stands in for the TV (a computer shows the same code). */
async function other() {
  const tv = await launch();
  await signIn(tv.page);
  await menu(tv.page, 'Library & devices', 'Sync with another device');
  await expect(tv.page.getByTestId('pairing-qr')).toBeVisible();
  return tv;
}

test('sign-in-and-sync-by-qr-code', async () => {
  const tv = await other();
  const video = await filmCode(tv.page);
  const { page } = await launch(camera(video));
  await expect(page.getByTestId('login-scan')).toBeVisible({ timeout: 30_000 });
  await picture(page, 'sign-in-and-sync-by-qr-code');
  await animation(page, 'sign-in-and-sync-by-qr-code', async () => {
    await pause(page, 1200);
    await scan(page);
    await pause(page, 2000);
  });
});

test('staying-in-sync-with-the-tv', async () => {
  const tv = await other();
  const video = await filmCode(tv.page);
  const { app, page } = await launch(camera(video));
  await scan(page);
  await nav(page, 'My List');
  await tv.page.keyboard.press('Escape');
  // The other device adds a title; this one asks again when its window comes back (at most once a minute).
  await nav(tv.page, 'Movies');
  await title(tv.page, 'Tidewalker').click();
  await details(tv.page).getByRole('button', { name: 'Add Tidewalker to My List' }).click();
  await page.waitForTimeout(62_000);
  await animation(page, 'staying-in-sync-with-the-tv', async () => {
    await pause(page, 1200);
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.blur();
      BrowserWindow.getAllWindows()[0]?.focus();
    });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(title(page, 'Tidewalker')).toBeVisible({ timeout: 30_000 });
    await pause(page, 2000);
    await picture(page, 'staying-in-sync-with-the-tv');
  });
});

/** The TV's screens for the Play on TV mock (play-on-tv.py): a computer shows the same code, with its own words. */
test('play-on-tv tv screens', async () => {
  test.skip(!process.env.MOCK_OUT, 'run media/play-on-tv.sh');
  const { page } = await launch();
  await signIn(page);
  await page.screenshot({ path: path.join(process.env.MOCK_OUT!, 'tv-home.png'), style: 'body ~ div { display: none !important }' });
  await menu(page, 'Library & devices', 'Sync with another device');
  await expect(page.getByTestId('pairing-qr')).toBeVisible();
  await page
    .getByRole('dialog')
    .locator('p')
    .first()
    .evaluate((text) => {
      text.textContent =
        'Scan this code with the app on another phone or tablet: account menu → Sync with another device → Scan a code. Profiles, My List and watch progress are merged on both devices; playback settings stay on each device.';
    });
  await page.mouse.move(0, 0);
  const code = (await page.getByTestId('pairing-qr').boundingBox())!;
  await page.screenshot({ path: path.join(process.env.MOCK_OUT!, 'tv-code.png'), style: 'body ~ div { display: none !important }' });
  console.log(`CODE ${code.x} ${code.y} ${code.width} ${code.height}`);
});
