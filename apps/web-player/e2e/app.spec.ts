import { expect, test } from '@playwright/test';
import { expectPlaying, login, seek, titleGrid, videoTime, waitForLibrary } from './helpers';

test.beforeEach(async ({ page }) => {
  await login(page);
  await waitForLibrary(page);
});

test('library is deduplicated into master titles with a version selector', async ({ page }) => {
  const grid = titleGrid(page);
  await expect(grid.getByRole('button', { name: 'Big Test Movie' })).toHaveCount(1);
  await expect(grid.getByRole('button', { name: 'Sequel Test 2' })).toBeVisible();
  await expect(grid.getByRole('button', { name: 'Sequel Test 3' })).toBeVisible();

  await grid.getByRole('button', { name: 'Big Test Movie' }).click();
  const options = page.getByRole('dialog').getByLabel('Version / Stream Quality').locator('option');
  await expect(options).toHaveText(['4K · ENG (best)', '1080p', 'CAM']);
});

test('plays HLS through the relay with keyboard skip, hover frame preview and version switch', async ({ page }) => {
  await page.getByRole('button', { name: 'Big Test Movie' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Play' }).click();
  await expectPlaying(page);

  const before = await videoTime(page);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => videoTime(page)).toBeGreaterThan(before + 8);

  const rail = await page.getByTestId('timeline-rail').boundingBox();
  await page.mouse.move(rail!.x + rail!.width * 0.5, rail!.y + 2);
  await expect(page.getByTestId('player-preview-frame')).toBeVisible();
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const canvas = document.querySelector<HTMLCanvasElement>('.timeline__frame')!;
          const pixels = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height).data;
          return pixels.reduce((sum, value, index) => (index % 4 === 3 ? sum : sum + value), 0);
        }),
      { timeout: 20_000 },
    )
    .toBeGreaterThan(10_000);

  // The TV's panel (D-210): Audio, Subtitles and Versions tabs.
  await page.getByRole('button', { name: 'Audio', exact: true }).click();
  const tracks = page.getByRole('dialog', { name: 'Audio, subtitles and version' });
  await tracks.getByRole('button', { name: 'Versions' }).click();
  await tracks.getByRole('button', { name: '1080p' }).click();
  await expect(page.getByTestId('player-subtitle')).toHaveText(/^1080p/);
  await expectPlaying(page);
});

test('the player has a picture-in-picture button for the video (D-256)', async ({ page }) => {
  // The browser's own window cannot be driven by a test: the request is recorded instead.
  await page.evaluate(() => {
    Object.defineProperty(document, 'pictureInPictureEnabled', { get: () => true });
    HTMLVideoElement.prototype.requestPictureInPicture = function () {
      this.dataset.pictureInPicture = 'asked';
      this.dispatchEvent(new Event('enterpictureinpicture'));
      return Promise.resolve({} as PictureInPictureWindow);
    };
  });
  await page.getByRole('button', { name: 'Big Test Movie' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Play' }).click();
  await expectPlaying(page);
  await page.mouse.move(100, 100);
  await page.getByRole('button', { name: 'Picture in picture' }).click();
  await expect(page.locator('.player__video')).toHaveAttribute('data-picture-in-picture', 'asked');
  await expect(page.getByRole('button', { name: 'Exit picture in picture' })).toBeVisible();
});

test('MKV-only titles explain they need the TV app', async ({ page }) => {
  await page.getByRole('button', { name: 'Matroska Only' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Play' }).click();
  await expect(page.getByRole('alert')).toContainText('only available as MKV', { timeout: 60_000 });
});

test('episodes: skip ahead, continue watching + resume, next-episode countdown', async ({ page }) => {
  await page.getByRole('button', { name: 'Series', exact: true }).click();
  await titleGrid(page).getByRole('button', { name: 'Test Series' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Version / Stream Quality').selectOption({ label: 'ENG' });
  // Only the chosen version's episodes (D-272).
  await expect(dialog.getByRole('button', { name: /^Play .*Pilot/ })).toHaveCount(1);
  await expect(dialog.getByLabel(/^Version of /)).toHaveCount(0);
  await dialog
    .getByRole('button', { name: /^Play .*Pilot/ })
    .first()
    .click();

  // "Skip ahead" opens 30 s … 3 min; Escape (or the button again) closes the options without skipping.
  const skipAhead = page.getByRole('button', { name: 'Skip ahead: choose how far' });
  await expect(skipAhead).toBeVisible({ timeout: 20_000 });
  await skipAhead.click();
  await expect(page.getByRole('button', { name: 'Skip ahead 30 seconds' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Skip ahead 30 seconds' })).toBeHidden();
  await expect(page.getByTestId('player')).toBeVisible();
  await skipAhead.click();
  await page.getByRole('button', { name: 'Skip ahead 2 minutes' }).click();
  await expect.poll(() => videoTime(page)).toBeGreaterThanOrEqual(124);

  // → three times in a row skips 10 s, 30 s, then 1 min (D-128).
  const beforeSkips = await videoTime(page);
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await expect(page.locator('.skip-flash')).toHaveText('+1:00');
  await expect.poll(() => videoTime(page)).toBeGreaterThanOrEqual(beforeSkips + 100);

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Home' }).click();
  const resumeCard = page.getByRole('region', { name: 'Continue Watching' }).getByRole('button', { name: 'Test Series' });
  await expect(resumeCard).toBeVisible();

  await resumeCard.click();
  await expect.poll(() => videoTime(page), { timeout: 30_000 }).toBeGreaterThanOrEqual(85);

  const duration = await page.evaluate(() => document.querySelector<HTMLVideoElement>('.player__video')!.duration);
  await seek(page, duration - 7);
  await expect(page.getByText(/Next episode in \d+/)).toBeVisible();
  await page.getByRole('button', { name: 'Play Now' }).click();
  await expect(page.getByTestId('player-subtitle')).toContainText('S01:E02');
  await expectPlaying(page);

  // Previous / next episode around ±10 s, and "from the beginning" (D-077, as on TV).
  await page.getByRole('button', { name: 'Previous episode: S01:E01' }).click();
  await expect(page.getByTestId('player-subtitle')).toContainText('S01:E01');
  await expectPlaying(page);
  await expect(page.getByRole('button', { name: /^Previous episode/ })).toHaveCount(0);
  await seek(page, 60);
  await expect.poll(() => videoTime(page)).toBeGreaterThanOrEqual(59);
  await page.getByRole('button', { name: 'Play from the beginning' }).click();
  await expect.poll(() => videoTime(page)).toBeLessThan(15);
  await seek(page, 90);
  await expect.poll(() => videoTime(page)).toBeGreaterThanOrEqual(89);

  // Started from Continue Watching, Back shows the series' details rather than Home (issue #166).
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(dialog.getByLabel('Version / Stream Quality')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Right-click on a Continue Watching card: its options (holding OK on TV, D-078, D-079).
  await page.getByRole('button', { name: 'Home' }).click();
  const continueRow = page.getByRole('region', { name: 'Continue Watching' });
  await continueRow.getByRole('button', { name: 'Test Series' }).click({ button: 'right' });
  const menu = page.getByRole('dialog', { name: 'Options for Test Series' });
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await continueRow.getByRole('button', { name: 'Test Series' }).click({ button: 'right' });
  await menu.getByRole('button', { name: 'Remove from Continue Watching' }).click();
  await expect(continueRow).toBeHidden();
});

test('live TV guide shows what is on and plays a channel', async ({ page }) => {
  await page.getByRole('button', { name: 'Live TV' }).click();
  const guide = page.getByTestId('live-main');
  // Five channels, each with a programme on now; "Test Arena" has no XMLTV id and comes from short EPG.
  const epgSchedule = guide.getByTestId('epg-schedule');
  // Current programmes have the live badge ● and progress bar
  const currentProgrammes = epgSchedule.getByTestId(/^epg-programme-/).filter({ has: page.getByText('●') });
  await expect(currentProgrammes.first()).toBeVisible();
  // The preview video stays inside its box, clear of the guide below it (issue #414).
  await guide.getByTestId('live-channels').getByTestId('live-channel-0').click();
  const video = guide.getByTestId('video-preview').locator('video');
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.videoWidth)).toBeGreaterThan(0);
  const box = (await guide.getByTestId('video-preview').boundingBox())!;
  const shown = (await video.boundingBox())!;
  expect(shown.width).toBeLessThanOrEqual(box.width + 1);
  expect(shown.height).toBeLessThanOrEqual(box.height + 1);
  await page.screenshot({ path: 'test-results/guide.png' });

  const onNow = currentProgrammes.first();
  const title = (await onNow.getAttribute('aria-label'))!.split(',')[0]!;
  await onNow.click();
  // Clicking a current programme plays it directly (no Programme details dialog in new layout)
  await expect(page.getByTestId('player-live')).toBeVisible();
  await expect(page.getByTestId('player-subtitle')).toContainText(title);
  await expectPlaying(page, 1);

  // Guide over the playing channel (D-058, D-252, D-253): G or the Guide button; a click on a channel plays it, its ›
  // button opens its programme beside the list, the category name above the list opens the categories.
  const playing = (await page.getByTestId('player-title').textContent())!;
  await page.keyboard.press('g');
  const panel = page.getByRole('complementary', { name: 'Guide' });
  await expect(panel.getByRole('button', { name: /, playing$/ })).toContainText(playing);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await page.getByRole('button', { name: 'Guide', exact: true }).click();
  // The guide is the overlay shared with the TV app (D-209); a channel's name comes first in its label.
  const other = panel
    .getByTestId(/^guide-channel-/)
    .filter({ hasNotText: playing })
    .first();
  const otherName = (await other.getAttribute('aria-label'))!.split(', ')[0]!;
  const otherId = (await other.getAttribute('data-testid'))!.replace('guide-channel-', '');
  await panel.getByTestId(`guide-open-${otherId}`).click();
  const programme = page.getByTestId('guide-programme');
  await expect(programme).toContainText(otherName);
  await page.screenshot({ path: 'test-results/guide-overlay.png' });
  // Escape goes back to the list first, then closes.
  await page.keyboard.press('Escape');
  await expect(programme).toBeHidden();
  await expect(panel).toBeVisible();
  // The categories open beside the list, and Escape closes them too.
  await panel.getByTestId('guide-category').click();
  await expect(page.getByTestId('guide-categories')).toBeVisible();
  await page.screenshot({ path: 'test-results/guide-categories.png' });
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('guide-categories')).toBeHidden();
  await other.click();
  await expect(panel).toBeHidden();
  await expect(page.getByTestId('player-title')).toHaveText(otherName);
  await expectPlaying(page, 1);
});

test('favorite channels: add one on Live TV, see it in Favorites and in the overlay, remove it there (issue #337)', async ({ page }) => {
  await page.getByRole('button', { name: 'Live TV' }).click();
  const guide = page.getByTestId('live-main');
  const categories = guide.getByTestId('live-categories');
  await categories.getByRole('tab', { name: 'Sports', exact: true }).click();
  const channel = guide.getByTestId('live-channels').getByTestId('live-channel-0');
  const name = (await channel.getAttribute('aria-label'))!.replace(/^Watch /, '');
  await channel.click();
  await guide.getByRole('button', { name: `Add ${name} to favorites` }).click();
  await expect(guide.getByRole('button', { name: `Remove ${name} from favorites` })).toBeVisible();
  await categories.getByRole('tab', { name: 'Favorites' }).click();
  await expect(guide.getByTestId('live-channels').getByRole('button', { name: `Watch ${name}` })).toBeVisible();

  await guide.getByTestId('live-channels').getByTestId('live-channel-0').click();
  await guide.getByTestId('live-channels').getByTestId('live-channel-0').click();
  await expect(page.getByTestId('player-live')).toBeVisible();
  await page.keyboard.press('g');
  const panel = page.getByRole('complementary', { name: 'Guide' });
  await panel.getByTestId('guide-category').click();
  await page.getByTestId('guide-categories').getByRole('button', { name: 'Favorites' }).click();
  await page.screenshot({ path: 'test-results/guide-favorites.png' });
  await panel.getByRole('button', { name: `Remove ${name} from favorites` }).click();
  // The row stays until the category is chosen again, so it can be added back.
  await expect(panel.getByRole('button', { name: `Add ${name} to favorites` })).toBeVisible();
  await panel.getByTestId('guide-category').click();
  await expect(page.getByTestId('guide-categories').getByRole('button', { name: 'Favorites' })).toHaveCount(0);
});

test('the channel guide stays open when the connection check answers after it (issue #392)', async ({ page }) => {
  await page.getByRole('button', { name: 'Live TV' }).click();
  const guide = page.getByTestId('live-main');
  await guide.getByTestId('live-categories').getByRole('tab', { name: 'Sports', exact: true }).click();
  const channel = guide.getByTestId('live-channels').getByTestId('live-channel-0');
  await expect(channel).toBeVisible();
  // Hold the account request (no `action`): the player asks it before loading the stream.
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route('**/player_api.php*', async (route) => {
    if (!new URL(route.request().url()).searchParams.get('action')) await held;
    await route.continue();
  });
  await channel.click();
  await channel.click();
  await expect(page.getByTestId('player-live')).toBeVisible();
  await page.keyboard.press('g');
  const panel = page.getByRole('complementary', { name: 'Guide' });
  await expect(panel).toBeVisible();
  answer();
  await expectPlaying(page, 1);
  await expect(panel).toBeVisible();
});

test('a reminder is set and cleared on a programme that has not started (issue #408)', async ({ page }) => {
  await page.getByRole('button', { name: 'Live TV' }).click();
  const guide = page.getByTestId('live-main');
  await guide.getByTestId('live-categories').getByRole('tab', { name: 'Sports', exact: true }).click();
  await guide.getByTestId('live-channels').getByTestId('live-channel-0').click();
  const schedule = guide.getByTestId('epg-schedule');
  // The card after the one on now (●) has not started.
  const cards = schedule.getByTestId(/^epg-programme-/);
  await expect(cards.filter({ has: page.getByText('●') })).toBeVisible();
  const labels = await cards.allInnerTexts();
  const next = cards.nth(labels.findIndex((text) => text.includes('●')) + 1);
  await next.click();
  await schedule.getByRole('button', { name: 'Remind me' }).click();
  await expect(next).toContainText('🔔');
  await page.screenshot({ path: 'test-results/guide-reminder.png' });
  await schedule.getByRole('button', { name: 'Cancel reminder' }).click();
  await expect(next).not.toContainText('🔔');
});

test("catch-up: a past programme plays from the channel's recording, with seeking and no LIVE tag (issue #226)", async ({ page }) => {
  page.on('console', (msg) => console.log(`[BROWSER] ${msg.type()}: ${msg.text()}`));
  await page.getByRole('button', { name: 'Live TV' }).click();
  const guide = page.getByTestId('live-main');
  // Select the Sports category (Test Sports FHD has catchup) by name: its position moved when "All channels" was removed.
  await guide.getByTestId('live-categories').getByRole('tab', { name: 'Sports', exact: true }).click();
  // Wait for the channel list to load, then hover the first channel (Test Sports FHD) to select it without playing.
  const channelList = guide.getByTestId('live-channels');
  await expect(channelList.getByTestId(/^live-channel-/).first()).toBeVisible();
  await channelList.getByTestId('live-channel-0').hover();
  // Wait for EPG schedule to render for the selected channel
  await expect(
    guide
      .getByTestId('epg-schedule')
      .getByTestId(/^epg-programme-/)
      .first(),
  ).toBeVisible();
  // Navigate to earlier programmes using the guide-earlier button
  await page.getByTestId('guide-earlier').click();
  // Wait for EPG to reload for the new time window
  await expect(
    guide
      .getByTestId('epg-schedule')
      .getByTestId(/^epg-programme-/)
      .first(),
  ).toBeVisible();
  await page.getByTestId('guide-earlier').click();
  await expect(
    guide
      .getByTestId('epg-schedule')
      .getByTestId(/^epg-programme-/)
      .first(),
  ).toBeVisible();
  // Only Test Sports FHD keeps recordings: its ended programmes carry the ↺ mark.
  const epgSchedule = guide.getByTestId('epg-schedule');
  const recorded = epgSchedule.getByTestId(/^epg-programme-/).filter({ hasText: '↺' });
  await expect(recorded.first()).toBeVisible();
  const recordedEl = recorded.first();
  const title = (await recordedEl.getAttribute('aria-label'))!.split(',')[0]!;
  const programmeTestId = await recordedEl.getAttribute('data-testid');
  await recordedEl.click();
  // Wait for the programme card to show as selected (blue border) - confirms state propagated
  if (programmeTestId) {
    await expect(page.getByTestId(programmeTestId)).toHaveCSS('border-color', 'rgb(30, 136, 229)');
  }
  // In the new layout, selecting a past programme with catchup shows it in the preview;
  // the VideoPreview shows a "Watch recording" button when there's a playable catchup source.
  // Check for the catchup button in the video overlay (bottom bar)
  const button = page.getByTestId('preview-catchup-button');
  await expect(button).toBeVisible();
  await button.click();
  await expect(page.getByTestId('player-title')).toHaveText(title);
  await expectPlaying(page, 1);
  await expect(page.getByTestId('player-live')).toHaveCount(0);
  await seek(page, 20);
  await expect.poll(() => videoTime(page)).toBeGreaterThan(19);
});

test('catch-up: the programme on now can be watched from its start (issue #413)', async ({ page }) => {
  await page.getByRole('button', { name: 'Live TV' }).click();
  const guide = page.getByTestId('live-main');
  await guide.getByTestId('live-categories').getByRole('tab', { name: 'Sports', exact: true }).click();
  await guide.getByTestId('live-channels').getByTestId('live-channel-0').hover();
  await page.getByTestId('guide-restart').click();
  await expectPlaying(page, 1);
  await expect(page.getByTestId('player-live')).toHaveCount(0);
  await seek(page, 20);
  await expect.poll(() => videoTime(page)).toBeGreaterThan(19);
});

test('downloads are encrypted in-app and play offline, even after reload', async ({ page, context }) => {
  await page.getByRole('button', { name: 'Another Film' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Download .* for offline/ })
    .click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Downloaded/ })).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Big Test Movie' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Download .* for offline/ })
    .click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Downloaded/ })).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press('Escape');

  // Stored chunks are ciphertext, not media: no ftyp/moov box signature at the start of any chunk.
  const plaintextChunks = await page.evaluate(async () => {
    const cache = await caches.open('offline-media-v1');
    let plain = 0;
    for (const request of await cache.keys()) {
      if (!request.url.includes('/part/')) continue;
      const head = new TextDecoder('latin1').decode(new Uint8Array(await (await cache.match(request))!.arrayBuffer()).slice(0, 64));
      if (head.includes('ftyp') || head.includes('moof') || head.includes('moov')) plain++;
    }
    return plain;
  });
  expect(plaintextChunks).toBe(0);

  await page.getByRole('button', { name: 'My Downloads' }).click();
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Play Another Film' }).click();
  await expectPlaying(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Play Big Test Movie' }).click();
  await expectPlaying(page);
  await page.keyboard.press('Escape');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'My Downloads' })).toBeVisible();
  // The offline warning shows on My Downloads too, without blocking it (DECISIONS.md#d-230).
  await expect(page.getByText("You're offline")).toBeVisible();
  await page.getByRole('button', { name: 'Play Big Test Movie' }).click();
  await expectPlaying(page);
});

test('My List: save a title from its details and find it on the My List page', async ({ page }) => {
  await titleGrid(page).getByRole('button', { name: 'Big Test Movie' }).click();
  const details = page.getByRole('dialog');
  await details.getByRole('button', { name: 'Add Big Test Movie to My List' }).click();
  await expect(details.getByRole('button', { name: 'Remove Big Test Movie from My List' })).toBeVisible();
  await page.keyboard.press('Escape');

  // Saved titles keep their cover's quality tag, in the Home row and on the My List page.
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  const row = page.getByRole('region', { name: 'My List' });
  await expect(row.getByRole('button', { name: 'Big Test Movie' })).toContainText('4K');
  await page.getByRole('button', { name: 'My List', exact: true }).click();
  // The page is the screen shared with the TV app, through React Native Web (issue #237, D-193).
  const screen = page.getByTestId('mylist-screen');
  await expect(screen.getByRole('heading', { name: 'My List' })).toBeVisible();
  const saved = screen.getByRole('button', { name: 'Big Test Movie' });
  await expect(saved).toContainText('4K');
  await expect(saved.getByLabel('On My List')).toBeVisible();
  // Right-click: the card's menu; a click: its details.
  await saved.click({ button: 'right' });
  await expect(
    page
      .getByRole('dialog', { name: /^Options for/ })
      .getByRole('button')
      .filter({ hasText: /\S/ }),
  ).toHaveText(['Go to details', 'Mark as watched', 'Remove from My List', 'Cancel']);
  await page.keyboard.press('Escape');
  await saved.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove Big Test Movie from My List' }).click();
  await page.keyboard.press('Escape');
  await expect(screen.getByText('Add movies and series with the + button')).toBeVisible();
});

test('optional parental PIN guards opening a regular profile from the picker', async ({ page }) => {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Profiles' }).click();
  // A group shows only its own items, under its name with a back arrow.
  await expect(page.getByRole('menuitem', { name: /^Sign out/ })).toBeHidden();
  await page.getByRole('menuitem', { name: 'Back from Profiles' }).click();
  await page.getByRole('menuitem', { name: 'Profiles' }).click();
  await page.getByRole('menuitem', { name: 'Parental PIN' }).click();
  // The TV's keypad (D-219): digits typed on the keyboard or clicked; 4 digits submit.
  await expect(page.getByRole('dialog', { name: 'Choose a 4-digit parental PIN' })).toBeVisible();
  await page.keyboard.type('2468');
  const again = page.getByRole('dialog', { name: 'Enter the new PIN again' });
  for (const digit of '2468') await again.getByRole('button', { name: digit, exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Parental PIN' });
  await expect(settings.getByRole('status')).toHaveText(/^PIN set\./);
  await settings.getByTestId('dialog-close').click();

  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Profiles' }).click();
  await page.getByRole('menuitem', { name: 'Manage Profiles' }).click();
  await expect(page.getByRole('heading', { name: "Who's watching?" })).toBeVisible();
  await page.getByTestId('profile-tile').first().click();
  const prompt = page.getByRole('dialog', { name: /Enter the parental PIN/ });
  await expect(prompt).toBeVisible();
  await page.keyboard.type('1111');
  await expect(prompt.getByRole('alert')).toHaveText('Wrong PIN.');
  await page.keyboard.type('2468');
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
});

test('profiles: the editor opens from Manage Profiles and Escape closes it (D-200)', async ({ page }) => {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Profiles' }).click();
  await page.getByRole('menuitem', { name: 'Manage Profiles' }).click();
  await page.getByRole('button', { name: 'Manage Profiles' }).click();
  await expect(page.getByRole('heading', { name: 'Manage Profiles' })).toBeVisible();
  await page.getByTestId('profile-tile').first().click();
  const editor = page.getByRole('dialog', { name: 'Edit profile' });
  await expect(editor.getByLabel('Name')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(editor).toBeHidden();
});

test('profiles: a kid-friendly picture picked in the editor shows on the tile and in the top bar (D-254)', async ({ page }) => {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Profiles' }).click();
  await page.getByRole('menuitem', { name: 'Manage Profiles' }).click();
  await page.getByRole('button', { name: 'Manage Profiles' }).click();
  await page.getByTestId('profile-tile').first().click();
  const editor = page.getByRole('dialog', { name: 'Edit profile' });
  await expect(editor.getByRole('radio', { name: 'No picture' })).toBeChecked();
  await editor.getByRole('radio', { name: 'Robot' }).click();
  await expect(editor.getByRole('radio', { name: 'Robot' })).toBeChecked();
  await editor.getByTestId('profile-save').click();
  await expect(editor).toBeHidden();
  await expect(page.getByTestId('profile-tile').first().getByTestId('avatar-picture-robot')).toBeVisible();

  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByTestId('profile-tile').first().click();
  await expect(page.getByRole('button', { name: 'Account menu' }).getByTestId('avatar-picture-robot')).toBeVisible();
});

test('back up to a file and restore it in another browser, without a password (D-056, D-263)', async ({ page, browser }) => {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Library & devices' }).click();
  await page.getByRole('menuitem', { name: 'Back up & restore' }).click();
  const dialog = page.getByRole('dialog', { name: 'Back up and restore' });
  const downloading = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Save backup file' }).click();
  const file = await (await downloading).path();
  await expect(dialog.getByRole('status')).toHaveText('Backup saved to your downloads.');

  const other = await browser.newPage();
  await other.goto('/');
  await other.getByRole('button', { name: 'Restore from a backup' }).click();
  const restore = other.getByRole('dialog', { name: 'Restore from backup' });
  const choosing = other.waitForEvent('filechooser');
  await restore.getByRole('button', { name: 'Choose backup file' }).click();
  await (await choosing).setFiles(file);
  await expect(restore.getByRole('button', { name: /^File: / })).toBeVisible();
  await expect(restore.getByLabel('Backup password')).toHaveCount(0);
  await restore.getByRole('button', { name: 'Restore backup' }).click();
  await expect(other.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await other.close();
});

test('account menu → App: About and the diagnostics log, as on TV (D-079)', async ({ page }) => {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'App' }).click();
  await page.getByRole('menuitem', { name: 'About' }).click();
  const about = page.getByRole('dialog', { name: 'About' });
  await expect(about).toContainText('Development build (browser)');
  await expect(about).not.toContainText('My server');
  await about.getByRole('button', { name: 'Close', exact: true }).first().click();

  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'App' }).click();
  await page.getByRole('menuitem', { name: 'Log' }).click();
  const log = page.getByRole('dialog', { name: 'Log' });
  await expect(log.getByTestId('log-view')).toContainText('[app]');
  const saving = page.waitForEvent('download');
  await log.getByRole('button', { name: 'Save log' }).click();
  expect((await saving).suggestedFilename()).toMatch(/-log-\d{4}-\d{2}-\d{2}\.txt$/);
  // The X at its top right closes it (D-237).
  await log.getByTestId('dialog-close').click();
  await expect(log).toBeHidden();
});

test('right-click on a movie: Mark as watched tags the cover and the details; Mark as not watched removes it (D-081)', async ({ page }) => {
  // The cover is the shared screen's card (D-195): the button itself, its tag found by test id.
  const card = titleGrid(page).getByRole('button', { name: 'Sequel Test 2' });
  const tag = page.getByTestId('card-Sequel Test 2-watched');
  await expect(card).toBeVisible();
  await expect(tag).toHaveCount(0);

  await card.click({ button: 'right' });
  const menu = page.getByRole('dialog', { name: 'Options for Sequel Test 2' });
  // The menu's own buttons, not the X that closes it (D-237).
  await expect(menu.getByRole('button').filter({ hasText: /\S/ })).toHaveText([
    'Go to details',
    'Mark as watched',
    'Add to My List',
    'Cancel',
  ]);
  await menu.getByRole('button', { name: 'Mark as watched' }).click();
  await expect(tag).toHaveText('Watched');

  await card.click({ button: 'right' });
  await menu.getByRole('button', { name: 'Go to details' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('details-watched')).toBeVisible();
  await page.keyboard.press('Escape');

  await card.click({ button: 'right' });
  await menu.getByRole('button', { name: 'Mark as not watched' }).click();
  await expect(tag).toHaveCount(0);

  // The details' eye button does the same (D-081).
  await card.click();
  await dialog.getByRole('button', { name: 'Mark as watched' }).click();
  await expect(dialog.getByTestId('details-watched')).toBeVisible();
  await dialog.getByRole('button', { name: 'Mark as not watched' }).click();
  await expect(dialog.getByTestId('details-watched')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // My List from the card menu (D-078).
  await card.click({ button: 'right' });
  await menu.getByRole('button', { name: 'Add to My List' }).click();
  await card.click({ button: 'right' });
  await expect(menu.getByRole('button', { name: 'Remove from My List' })).toBeVisible();
  await menu.getByRole('button', { name: 'Remove from My List' }).click();
});

test('series: Mark series as watched tags the cover and every episode; unwatching one episode (its … menu) clears the series tag (D-081, D-078)', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Series', exact: true }).click();
  const card = titleGrid(page).getByRole('button', { name: 'Test Series' });
  const tag = page.getByTestId('card-Test Series-watched');
  await card.click({ button: 'right' });
  const menu = page.getByRole('dialog', { name: 'Options for Test Series' });
  // The menu's own buttons, not the X that closes it (D-237).
  await expect(menu.getByRole('button').filter({ hasText: /\S/ })).toHaveText([
    'Go to details',
    'Mark series as watched',
    'Add to My List',
    'Cancel',
  ]);
  await menu.getByRole('button', { name: 'Mark series as watched' }).click();
  await expect(tag).toBeVisible();

  await card.click();
  const dialog = page.getByRole('dialog');
  const episodes = dialog.getByRole('region', { name: 'Episodes' });
  await expect(dialog.getByTestId('details-watched')).toBeVisible();
  await expect(episodes.getByTestId(/^episode-.*-watched$/).first()).toBeVisible();

  // One episode back to not watched: its tag and the series tag go.
  const count = await episodes.getByTestId(/^episode-.*-watched$/).count();
  // The whole season is watched: its button says so (issue #132).
  await expect(episodes.getByRole('button', { name: 'Mark season as not watched' })).toBeVisible();
  // The row has Play and "…" (D-078); the episode's options are in its menu.
  await expect(episodes.getByRole('button', { name: /^Mark (?!season)/ })).toHaveCount(0);
  await episodes
    .getByRole('button', { name: /^More options for / })
    .first()
    .click();
  const episodeMenu = page.getByRole('dialog', { name: /^Options for/ });
  await expect(episodeMenu.getByRole('button', { name: /^(Download|Downloaded)$/ })).toBeVisible();
  await episodeMenu.getByRole('button', { name: 'Mark as not watched' }).click();
  await expect(episodes.getByTestId(/^episode-.*-watched$/)).toHaveCount(count - 1);
  await expect(dialog.getByTestId('details-watched')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(tag).toHaveCount(0);
});

test('details: two columns on a wide window, the panel on a narrow one (D-158)', async ({ page }) => {
  await page.getByRole('button', { name: 'Series', exact: true }).click();
  await titleGrid(page).getByRole('button', { name: 'Test Series' }).click();
  const dialog = page.getByRole('dialog', { name: 'Test Series' });
  const left = dialog.getByTestId('details-left');
  const right = dialog.getByTestId('details-right');
  await expect(left.getByRole('heading', { name: 'Test Series' })).toBeVisible();
  await expect(left.getByRole('button', { name: /^Play/ })).toBeVisible();
  await expect(right.getByRole('region', { name: 'Episodes' })).toBeVisible();
  // The panel covers the window and the columns sit side by side.
  const panel = await dialog.boundingBox();
  expect(panel).toMatchObject({ x: 0, y: 0, width: 1440, height: 900 });
  const [l, r] = [await left.boundingBox(), await right.boundingBox()];
  expect(r!.x).toBeGreaterThanOrEqual(l!.x + l!.width - 1);
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeVisible();
  // Only the episode list scrolls; the title, season Watched button and season choice stay above it (D-158).
  const list = right.getByTestId('episode-list');
  await expect(list).toHaveCSS('overflow-y', 'auto');
  await expect(list.getByRole('button', { name: 'Mark season as watched' })).toHaveCount(0);
  await expect(right.getByRole('button', { name: 'Mark season as watched' })).toBeVisible();

  // A narrow window: the panel with the episodes under the rest.
  await page.setViewportSize({ width: 560, height: 900 });
  await expect(left).toHaveCount(0);
  await expect(dialog.getByTestId('details-hero').getByRole('button', { name: /^Play/ })).toBeVisible();
  await expect(dialog.getByRole('region', { name: 'Episodes' })).toBeAttached();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('details: a movie keeps its facts in one column, 2/3 of a wide window (D-158)', async ({ page }) => {
  await titleGrid(page).getByRole('button', { name: 'Big Test Movie' }).click();
  const dialog = page.getByRole('dialog', { name: 'Big Test Movie' });
  const left = dialog.getByTestId('details-left');
  await expect(left.getByText('Cast:')).toBeVisible();
  await expect(left.getByText('Source:')).toBeVisible();
  await expect(dialog.getByTestId('details-right')).toHaveCount(0);
  expect((await left.boundingBox())!.width).toBeCloseTo(960, -1);
});

test('app language (D-084): the whole app switches, and the choice stays after a reload', async ({ page }) => {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'App' }).click();
  await page.getByRole('menuitem', { name: 'App language' }).click();
  await page.getByRole('dialog', { name: 'App language' }).getByRole('button', { name: 'Deutsch' }).click();
  const nav = page.getByRole('navigation', { name: 'Hauptmenü' });
  await expect(nav.getByRole('button', { name: 'Startseite' })).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Meine Liste' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Hauptmenü' }).getByRole('button', { name: 'Filme' })).toBeVisible();
  // Titles keep the provider's names.
  await expect(page.getByRole('button', { name: 'Big Test Movie' }).first()).toBeVisible();
  // The menu names it in English too, so it can be found in any language.
  await page.getByRole('button', { name: 'Kontomenü' }).click();
  await page.getByRole('menuitem', { name: 'App', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'App-Sprache · App language' })).toBeVisible();
});

test('Home rows show the left arrow only once scrolled, the right one until the end (D-040)', async ({ page }) => {
  // Narrow enough that the fake panel's rows do not fit.
  await page.setViewportSize({ width: 560, height: 900 });
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  // Home is the screen shared with the TV app (D-197): arrows are buttons named after their row.
  const first = page.getByRole('button', { name: /^Scroll .+ right$/ }).first();
  await expect(first).toBeAttached();
  const title = (await first.getAttribute('aria-label'))!.replace(/^Scroll (.+) right$/, '$1');
  const row = page.getByRole('region', { name: title, exact: true });
  const left = row.getByRole('button', { name: `Scroll ${title} left` });
  const right = row.getByRole('button', { name: `Scroll ${title} right` });
  await row.scrollIntoViewIfNeeded();
  await row.hover();
  await expect(left).toHaveCount(0);
  await right.click();
  await expect(left).toBeVisible();
  // Back at the beginning, the left arrow goes again.
  await left.click();
  await expect(left).toHaveCount(0);
  await expect(right).toBeVisible();
});

test('Home row titles take the mouse over their whole text, above the cards’ hover room (D-047)', async ({ page }) => {
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  const link = page.getByRole('link', { name: 'Open Action' });
  // The next rows come as the end of the page scrolls near (D-040).
  await expect(async () => {
    await page.mouse.wheel(0, 1500);
    await expect(link).toBeAttached({ timeout: 500 });
  }).toPass();
  await link.scrollIntoViewIfNeeded();
  // Rows load as they come near the screen and grow when they do: measure once the ones around it are in.
  await expect(page.getByRole('region', { name: 'Action' }).locator('[data-testid^="card-"]').first()).toBeVisible();
  await expect(page.getByRole('region', { name: 'Series', exact: true }).locator('[data-testid^="card-"]').first()).toBeAttached();
  await link.scrollIntoViewIfNeeded();
  const box = (await link.boundingBox())!;
  for (const [fx, fy] of [
    [0.1, 0.2],
    [0.5, 0.5],
    [0.9, 0.8],
  ]) {
    const onTitle = await page.evaluate(
      ([x, y]) => !!document.elementFromPoint(x!, y!)?.closest('[aria-label="Open Action"]'),
      [box.x + box.width * fx!, box.y + box.height * fy!],
    );
    expect(onTitle).toBe(true);
  }
  await link.click();
  await expect(page.getByRole('tab', { name: 'Action' })).toHaveAttribute('aria-selected', 'true');
});

test('category chips stay on one line with Show all / Show less when they do not fit (D-047)', async ({ page }) => {
  await page.setViewportSize({ width: 300, height: 800 });
  await page.getByRole('button', { name: 'Movies', exact: true }).first().click();
  const chips = page.getByRole('tablist', { name: 'Categories' });
  const tops = async () =>
    new Set(await chips.getByRole('tab').evaluateAll((tabs) => tabs.map((tab) => Math.round(tab.getBoundingClientRect().top))));
  expect((await tops()).size).toBe(1);

  await page.getByRole('button', { name: 'Show all categories' }).click();
  expect((await tops()).size).toBeGreaterThan(1);
  // Expanded, the chips use the full width in a box of at most half the screen, under "Show less" (D-047).
  const box = (await chips.boundingBox())!;
  const less = (await page.getByRole('button', { name: 'Show fewer categories' }).boundingBox())!;
  expect(box.height).toBeLessThanOrEqual(400);
  expect(less.y + less.height).toBeLessThanOrEqual(box.y);
  await chips.getByRole('tab', { name: 'Drama' }).click();
  // Picking a chip returns to the line, with the chosen chip in view.
  await expect(page.getByRole('button', { name: 'Show all categories' })).toBeVisible();
  expect((await tops()).size).toBe(1);
  await expect(chips.getByRole('tab', { name: 'Drama' })).toBeInViewport();
});

test('search: All, Movies, Series or Live TV shows only those results (D-130)', async ({ page }) => {
  await page.getByPlaceholder('Titles, series').fill('Test');
  await expect(page.getByRole('heading', { name: 'Results for “Test”' })).toBeVisible();
  const filter = page.getByRole('tablist', { name: 'Search' });
  const grid = (name: string) => titleGrid(page).getByRole('button', { name });
  await expect(grid('Big Test Movie')).toBeVisible();
  await expect(grid('Test Series')).toBeVisible();

  await filter.getByRole('tab', { name: 'Series' }).click();
  await expect(grid('Test Series')).toBeVisible();
  await expect(grid('Big Test Movie')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Movies' })).toHaveCount(0);

  await filter.getByRole('tab', { name: 'Movies' }).click();
  await expect(grid('Big Test Movie')).toBeVisible();
  await expect(grid('Test Series')).toHaveCount(0);

  await filter.getByRole('tab', { name: 'Live TV' }).click();
  await expect(grid('Test News HD')).toBeVisible();
  await expect(grid('Big Test Movie')).toHaveCount(0);
});

test('search finds programmes of the TV guide and plays the channel that shows them (issue #119)', async ({ page }) => {
  await page.getByPlaceholder('Titles, series').fill('Storm');
  await expect(page.getByRole('heading', { name: 'On TV' })).toBeVisible();
  const programme = page
    .getByTestId('row-programme-search')
    .getByRole('button', { name: /Storm Watch/ })
    .first();
  await expect(programme).toBeVisible();
  await expect(page.getByTestId('row-programme-search')).toContainText('Test Weather');
  await programme.click();
  await expect(page.getByRole('heading', { name: 'Test Weather' })).toBeVisible();
});

test('automatic subtitles: set up once, then a movie gets an OpenSubtitles subtitle, on and listed (D-111)', async ({ page }) => {
  const calls: string[] = [];
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await page.route('https://api.opensubtitles.com/**', async (route) => {
    const url = route.request().url();
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    calls.push(url.replace('https://api.opensubtitles.com/api/v1', ''));
    if (url.includes('/subtitles?'))
      return route.fulfill({
        headers: cors,
        json: { data: [{ id: '1', attributes: { language: 'en', download_count: 9, files: [{ file_id: 42 }] } }] },
      });
    return route.fulfill({ headers: cors, json: { link: 'https://dl.opensubtitles.com/42.srt', remaining: 4 } });
  });
  await page.route('https://dl.opensubtitles.com/**', (route) =>
    route.fulfill({ headers: cors, body: '1\n00:00:00,000 --> 00:59:00,000\nHello from OpenSubtitles\n' }),
  );

  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'App' }).click();
  await page.getByRole('menuitem', { name: 'Automatic subtitles' }).click();
  const dialog = page.getByRole('dialog', { name: 'Automatic subtitles' });
  await dialog.getByRole('button', { name: 'Off' }).click();
  await dialog.getByLabel('API key').fill('test-key');
  await dialog.getByRole('button', { name: 'Save' }).click();

  await page.getByRole('button', { name: 'Big Test Movie' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Play' }).click();
  await expect(page.getByRole('status')).toHaveText('Subtitles: English · OpenSubtitles');
  expect(calls).toEqual(['/subtitles?languages=en&query=big+test+movie&type=movie&year=2020', '/download']);
  await page.getByRole('button', { name: 'Audio', exact: true }).click();
  const tracks = page.getByRole('dialog', { name: 'Audio, subtitles and version' });
  await tracks.getByRole('button', { name: 'Subtitles', exact: true }).click();
  await expect(tracks.getByRole('button', { name: '✓ English · OpenSubtitles' })).toBeVisible();
});

test('Categories shown: an unchecked category leaves browsing, but search still finds its titles (D-110)', async ({ page }) => {
  await page.getByRole('button', { name: 'Movies', exact: true }).first().click();
  const grid = titleGrid(page);
  await expect(grid.getByRole('button', { name: 'Matroska Only' })).toBeVisible();

  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Profiles' }).click();
  await page.getByRole('menuitem', { name: 'Categories shown' }).click();
  const dialog = page.getByRole('dialog', { name: /^Categories shown/ });
  await dialog.getByRole('checkbox', { name: 'Drama' }).uncheck();
  await dialog.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('tablist', { name: 'Categories' }).getByRole('tab', { name: 'Drama' })).toHaveCount(0);
  await expect(grid.getByRole('button', { name: 'Matroska Only' })).toHaveCount(0);
  await expect(grid.getByRole('button', { name: 'Big Test Movie' })).toBeVisible();

  await page.getByPlaceholder('Titles, series').fill('Matroska');
  await expect(grid.getByRole('button', { name: 'Matroska Only' })).toBeVisible();
});

test('short window: the categories list scrolls inside Categories shown and Save stays in view (D-231)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 360 });
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Profiles' }).click();
  await page.getByRole('menuitem', { name: 'Categories shown' }).click();
  const dialog = page.getByRole('dialog', { name: /^Categories shown/ });
  await expect(dialog.getByRole('checkbox', { name: 'Select all' })).toBeVisible();
  const panel = (await dialog.boundingBox())!;
  const save = (await dialog.getByRole('button', { name: 'Save' }).boundingBox())!;
  expect(panel.y + panel.height).toBeLessThanOrEqual(360);
  expect(save.y + save.height).toBeLessThanOrEqual(panel.y + panel.height);
  // At the right of the panel.
  expect(save.x).toBeGreaterThan(panel.x + panel.width / 2);
  // Beside the list (D-233), whose last category is cut off at the bottom of its visible part.
  const all = (await dialog.getByRole('checkbox', { name: 'Select all' }).boundingBox())!;
  expect(save.x).toBeGreaterThanOrEqual(all.x + all.width);
  await expect(dialog.getByRole('checkbox').last()).not.toBeInViewport({ ratio: 1 });
});

test('short window: the content language filter keeps Save and Cancel in view in a column on the right; Cancel drops the change (D-232, D-233)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 400 });
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Profiles' }).click();
  await page.getByRole('menuitem', { name: 'Content language filter' }).click();
  const dialog = page.getByRole('dialog', { name: /^Content language filter/ });
  const panel = (await dialog.boundingBox())!;
  const save = (await dialog.getByRole('button', { name: 'Save' }).boundingBox())!;
  const cancel = (await dialog.getByRole('button', { name: 'Cancel' }).boundingBox())!;
  expect(save.y + save.height).toBeLessThanOrEqual(panel.y + panel.height);
  expect(save.x).toBeGreaterThan(panel.x + panel.width / 2);
  // Cancel under Save, both right of the list.
  expect(cancel.y).toBeGreaterThan(save.y);
  const all = (await dialog.getByRole('button', { name: '✓ All languages' }).boundingBox())!;
  expect(save.x).toBeGreaterThanOrEqual(all.x + all.width);
  await expect(dialog.getByRole('button', { name: 'Done' })).toHaveCount(0);

  await dialog.getByRole('button', { name: 'German' }).click();
  await expect(dialog.getByRole('button', { name: '✓ 1. German' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Profiles' }).click();
  await page.getByRole('menuitem', { name: 'Content language filter' }).click();
  await expect(dialog.getByRole('button', { name: '✓ All languages' })).toBeVisible();
});

test('details: a narrow window has "…" on one line, a wide one the round buttons (D-279)', async ({ page }) => {
  await page.getByRole('button', { name: 'Big Test Movie' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Big Test Movie' });
  await expect(dialog.getByTestId('details-icon-actions')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'More options' })).toHaveCount(0);

  await page.setViewportSize({ width: 340, height: 800 });
  await expect(dialog.getByTestId('details-icon-actions')).toHaveCount(0);
  const more = dialog.getByRole('button', { name: 'More options' });
  const play = (await dialog.getByRole('button', { name: 'Play' }).boundingBox())!;
  const dots = (await more.boundingBox())!;
  expect(Math.abs(play.y + play.height / 2 - (dots.y + dots.height / 2))).toBeLessThan(4);
  // The title is all on the picture.
  const hero = (await dialog.getByTestId('details-hero').boundingBox())!;
  expect((await dialog.getByRole('heading', { name: 'Big Test Movie' }).boundingBox())!.y).toBeGreaterThanOrEqual(hero.y);

  await more.click();
  await expect(page.getByRole('menuitem', { name: 'Add to My List' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Mark as watched' })).toBeVisible();
  // Escape closes the list only.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menuitem')).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await more.click();
  await page.getByRole('menuitem', { name: 'Add to My List' }).click();
  await more.click();
  await page.getByRole('menuitem', { name: 'Remove from My List' }).click();
});

test('a reload keeps the page and the open details; Back then shows the page under them (issue #221)', async ({ page }) => {
  await titleGrid(page).getByRole('button', { name: 'Big Test Movie' }).click();
  await expect(page.getByRole('dialog', { name: 'Big Test Movie' })).toBeVisible();
  await expect(page).toHaveURL(/#\/movies\?details=movies%3A/);

  await page.reload();
  await expect(page.getByRole('dialog', { name: 'Big Test Movie' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(/#\/movies$/);
  await expect(titleGrid(page).getByRole('button', { name: 'Big Test Movie' })).toBeVisible();
});

test('details: Trailer plays full screen; Escape closes only it and the focus returns (D-278)', async ({ page }) => {
  // The fake panel has no trailers, and YouTube is answered here.
  await page.route(/action=get_vod_info/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.info.youtube_trailer = 'demoTrailer';
    await route.fulfill({ response, json: body });
  });
  await page.route(/youtube-nocookie\.com\/embed\//, (route) => route.fulfill({ contentType: 'text/html', body: '<p>player</p>' }));
  await page.reload();
  await page.getByRole('button', { name: 'Big Test Movie' }).click();
  const button = page.getByRole('dialog').getByRole('button', { name: 'Trailer', exact: true });
  await button.click();
  await expect(page.locator('iframe[aria-label="Big Test Movie trailer"]')).toHaveAttribute('src', /demoTrailer\?autoplay=1/);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('trailer-player')).toHaveCount(0);
  await expect(button).toBeFocused();
});
