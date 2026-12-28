import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { repoRoot } from '../e2e/stack';

/** Files and limits of documentation/media (scripts/check-features.mjs). Needs ffmpeg with libwebp. */
const MEDIA = path.join(repoRoot, 'documentation/media');
const FFMPEG = process.env.FFMPEG || 'ffmpeg';

function encode(input: string[], output: string, maxKb: number, extra: string[]) {
  for (let quality = 80; quality >= 20; quality -= 10) {
    const result = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', ...input, ...extra, '-q:v', String(quality), output]);
    if (result.status !== 0) throw new Error(`ffmpeg: ${result.stderr}`);
    if (statSync(output).size <= maxKb * 1024) return;
  }
  throw new Error(`${output} is over ${maxKb} KB at the lowest quality`);
}

/** A dot where the mouse is, red ring while it presses: screenshots have no cursor. */
export async function showPointer(page: Page) {
  await page.addInitScript(() => {
    addEventListener('DOMContentLoaded', () => {
      const dot = document.createElement('div');
      dot.style.cssText =
        'position:fixed;z-index:2147483647;width:22px;height:22px;margin:-11px;border-radius:50%;' +
        'background:#fffc;border:3px solid #e50914;pointer-events:none;left:-50px;top:-50px';
      document.documentElement.append(dot);
      addEventListener('mousemove', (e) => ((dot.style.left = `${e.clientX}px`), (dot.style.top = `${e.clientY}px`)), true);
      addEventListener('mousedown', () => (dot.style.background = '#e50914'), true);
      addEventListener('mouseup', () => (dot.style.background = '#fffc'), true);
    });
  });
}

/** Moves the pointer there and clicks, slowly enough to follow. */
export async function click(page: Page, target: Locator, options: { button?: 'left' | 'right' } = {}) {
  await target.waitFor();
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 10 });
  await page.waitForTimeout(300);
  await page.mouse.down(options);
  await page.waitForTimeout(80);
  await page.mouse.up(options);
}

export const pause = (page: Page, ms = 900) => page.waitForTimeout(ms);

/** `documentation/media/<name>.webp`: what is on screen now, without the pointer. */
export async function picture(page: Page, name: string) {
  const directory = mkdtempSync(path.join(tmpdir(), 'picture-'));
  const file = path.join(directory, 'still.png');
  await page.screenshot({ path: file, style: 'body ~ div { display: none !important }' });
  mkdirSync(MEDIA, { recursive: true });
  encode(['-i', file], path.join(MEDIA, `${name}.webp`), 150, ['-vf', 'scale=960:-2:flags=lanczos', '-c:v', 'libwebp']);
  rmSync(directory, { recursive: true });
}

/** `documentation/media/<name>-demo.webp`: the screen while `scene` runs, about 8 frames a second. */
export async function animation(page: Page, name: string, scene: () => Promise<void>) {
  const directory = mkdtempSync(path.join(tmpdir(), 'animation-'));
  const frames: { file: string; at: number }[] = [];
  let recording = true;
  const loop = (async () => {
    while (recording) {
      const at = Date.now();
      const file = path.join(directory, `${frames.length}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 92 });
      frames.push({ file, at });
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, 120 - (Date.now() - at))));
    }
  })();
  try {
    await pause(page, 600);
    await scene();
    await pause(page, 600);
  } finally {
    recording = false;
    await loop;
  }
  // The last frame stays a moment before the animation starts over.
  const list = frames.map(({ file, at }, i) => `file '${file}'\nduration ${((frames[i + 1]?.at ?? at + 1500) - at) / 1000}`);
  list.push(`file '${frames.at(-1)!.file}'`);
  writeFileSync(path.join(directory, 'list.txt'), list.join('\n'));
  mkdirSync(MEDIA, { recursive: true });
  encode(['-f', 'concat', '-safe', '0', '-i', path.join(directory, 'list.txt')], path.join(MEDIA, `${name}-demo.webp`), 500, [
    ...['-vf', 'scale=960:-2:flags=lanczos', '-c:v', 'libwebp_anim', '-loop', '0', '-fps_mode', 'vfr'],
  ]);
  rmSync(directory, { recursive: true });
}
