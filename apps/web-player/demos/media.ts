import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { repoRoot } from '../e2e/stack';

const OUT = path.join(repoRoot, 'documentation/media');

function ffmpeg(args: string[]) {
  const result = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error('ffmpeg failed');
}

/** documentation/media/<name>.webp: the page as it is now, 960 px wide (AGENTS.md section 5, item 7). */
export async function still(page: Page, name: string) {
  mkdirSync(OUT, { recursive: true });
  const dir = mkdtempSync(path.join(os.tmpdir(), 'demo-'));
  await page.screenshot({ path: path.join(dir, 'still.png') });
  ffmpeg(['-i', path.join(dir, 'still.png'), '-vf', 'scale=960:-2', '-c:v', 'libwebp', '-quality', '80', path.join(OUT, `${name}.webp`)]);
  rmSync(dir, { recursive: true });
}

/** documentation/media/<name>.webp, animated: `seconds` of the page, 960 px wide. */
export async function animation(page: Page, name: string, seconds: number) {
  mkdirSync(OUT, { recursive: true });
  const dir = mkdtempSync(path.join(os.tmpdir(), 'demo-'));
  const frames: { file: string; at: number }[] = [];
  const start = Date.now();
  while (Date.now() - start < seconds * 1000) {
    const file = path.join(dir, `${frames.length}.jpg`);
    frames.push({ file, at: Date.now() });
    await page.screenshot({ path: file, type: 'jpeg', quality: 90 });
    await page.waitForTimeout(60);
  }
  // Each frame is shown for as long as it really was.
  const list = frames.map((frame, i) => `file '${frame.file}'\nduration ${((frames[i + 1]?.at ?? frame.at + 1500) - frame.at) / 1000}`);
  writeFileSync(path.join(dir, 'list.txt'), list.join('\n'));
  ffmpeg([
    ...['-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-vf', 'fps=8,scale=960:-2'],
    ...['-c:v', 'libwebp_anim', '-quality', '82', '-compression_level', '5', '-loop', '0', path.join(OUT, `${name}.webp`)],
  ]);
  rmSync(dir, { recursive: true });
}
