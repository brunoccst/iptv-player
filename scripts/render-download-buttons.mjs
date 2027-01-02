#!/usr/bin/env node
// Draws the download buttons of the root README into documentation/buttons (our own icons, no store or system logos).
// Usage: node scripts/render-download-buttons.mjs   (PLAYWRIGHT_CHROMIUM_PATH uses an installed Chromium)
import { statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const out = resolve(dirname(fileURLToPath(import.meta.url)), '../documentation/buttons');

const TV = '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8"/>';
const PHONE = '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18.5h2"/>';
const COMPUTER = '<rect x="4" y="4" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>';
const BUTTONS = [
  { file: 'android-tv', icon: TV, label: 'Android TV' },
  { file: 'android-phone', icon: PHONE, label: 'Android phone' },
  { file: 'windows', icon: COMPUTER, label: 'Windows' },
  { file: 'macos', icon: COMPUTER, label: 'macOS' },
  { file: 'linux', icon: COMPUTER, label: 'Linux' },
];

const html = ({ icon, label }) => `
  <style>
    body { margin: 0 }
    /* The clear strip below keeps stacked buttons apart on a phone. */
    #image { display: inline-block; padding-bottom: 6px; vertical-align: top }
    #button { display: flex; align-items: center; gap: 9px; box-sizing: border-box; width: 168px; height: 52px;
      padding: 0 10px; border-radius: 10px; background: #e50914; color: #fff; font-family: Inter, sans-serif }
    svg { width: 26px; height: 26px; flex: none; fill: none; stroke: #fff; stroke-width: 1.8; stroke-linecap: round }
    small { display: block; font-size: 11px; font-weight: 500; line-height: 14px }
    b { display: block; font-size: 15px; font-weight: 700; line-height: 20px; white-space: nowrap }
  </style>
  <div id="image"><div id="button"><svg viewBox="0 0 24 24">${icon}</svg><span><small>Download for</small><b>${label}</b></span></div></div>`;

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });
const page = await browser.newPage({ deviceScaleFactor: 2 });
for (const button of BUTTONS) {
  const path = resolve(out, `${button.file}.png`);
  await page.setContent(html(button));
  await page.locator('#image').screenshot({ path, omitBackground: true });
  console.log(`${button.file}.png ${(statSync(path).size / 1024).toFixed(1)} KB`);
}
await browser.close();
