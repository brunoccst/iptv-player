import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/**
 * Takes the pictures and animations of documentation/FEATURES.md from the desktop app's screens (DECISIONS.md#d-276):
 * `npm run media --workspace=@iptv/web-player`, or `-- -g <feature>` for one. Writes documentation/media.
 */
process.env.FAKE_PANEL_DEMO = '1';

export default defineConfig(base, {
  testDir: './media',
  testMatch: '*.scenes.ts',
  timeout: 120_000,
  use: { viewport: { width: 1280, height: 720 }, trace: 'off' },
});
