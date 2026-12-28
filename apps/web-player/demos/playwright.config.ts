import { defineConfig } from '@playwright/test';
import base from '../playwright.config';

/**
 * Remakes the pictures and animations in documentation/media (needs ffmpeg). From apps/web-player:
 * `npx playwright test -c demos/playwright.config.ts`. Same fake panel and build as the end-to-end tests.
 */
export default defineConfig({
  ...base,
  testDir: '.',
  testMatch: '*.demo.ts',
  globalSetup: '../e2e/global-setup.ts',
  use: { ...base.use, viewport: { width: 1280, height: 720 }, trace: 'off' },
});
