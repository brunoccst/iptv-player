import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { repoRoot } from '../e2e/stack';

interface Sound {
  startedAt: number;
  base64: string;
}

/**
 * Records, inside the page, the sound of the video element once it plays: the machine needs no sound card. Call before
 * the page loads.
 */
export async function listen(page: Page) {
  await page.addInitScript(() => {
    let graph: { audio: AudioContext; output: MediaStreamAudioDestinationNode; source?: MediaStreamAudioSourceNode };
    addEventListener(
      'playing',
      (event) => {
        const element = event.target as HTMLVideoElement & { captureStream(): MediaStream };
        const state = window as unknown as { stopSound?: () => Promise<{ startedAt: number; base64: string }> };
        if (!graph) {
          // One audio graph for the whole scene, so pauses, seeks and changes of episode are recorded as silence.
          const audio = new AudioContext();
          graph = { audio, output: audio.createMediaStreamDestination() };
          const recorder = new MediaRecorder(graph.output.stream, { mimeType: 'audio/webm;codecs=opus' });
          const chunks: Blob[] = [];
          recorder.ondataavailable = (data) => chunks.push(data.data);
          const startedAt = Date.now();
          recorder.start();
          state.stopSound = () =>
            new Promise((resolve) => {
              recorder.onstop = () => {
                const reader = new FileReader();
                reader.onload = () => resolve({ startedAt, base64: String(reader.result).split(',')[1]! });
                reader.readAsDataURL(new Blob(chunks));
              };
              recorder.stop();
            });
        }
        // A new source each time it starts: another episode brings another video element or audio track.
        graph.source?.disconnect();
        graph.source = graph.audio.createMediaStreamSource(element.captureStream());
        graph.source.connect(graph.output);
      },
      true,
    );
  });
}

function ffmpeg(args: string[]) {
  const result = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`ffmpeg: ${result.stderr}`);
}

/**
 * `docs/video/<name>.mp4`: the app's window while `scene` runs, filmed from a virtual screen (Linux with Xvfb and
 * ffmpeg; see record.sh), with the sound `listen` recorded. Played by the page in docs/ (DECISIONS.md#d-276).
 */
export async function video(page: Page, name: string, scene: () => Promise<void>) {
  const output = path.join(repoRoot, 'docs/video', `${name}.mp4`);
  mkdirSync(path.dirname(output), { recursive: true });
  const directory = mkdtempSync(path.join(tmpdir(), 'video-'));
  const picture = path.join(directory, 'picture.mp4');
  // Full screen puts the page at the screen's corner, without the browser's bars.
  const browser = await page.context().newCDPSession(page);
  const { windowId } = await browser.send('Browser.getWindowForTarget');
  await browser.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'fullscreen' } });
  // Until Chromium's "press Esc to exit full screen" note is gone.
  await page.waitForTimeout(8000);
  const { width, height } = page.viewportSize()!;
  const grab = spawn('ffmpeg', [
    ...['-y', '-hide_banner', '-nostats', '-f', 'x11grab', '-draw_mouse', '0', '-framerate', '24'],
    ...['-video_size', `${width}x${height}`, '-i', process.env.DISPLAY!],
    ...['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p', picture],
  ]);
  // ffmpeg names the clock time of its first frame, which the sound is lined up with.
  let log = '';
  grab.stderr.on('data', (chunk) => (log += chunk));
  const ended = new Promise<number | null>((resolve) => grab.on('exit', resolve));
  try {
    await page.waitForTimeout(800);
    await scene();
    await page.waitForTimeout(800);
  } finally {
    grab.stdin.end('q');
  }
  if ((await ended) !== 0) throw new Error(`ffmpeg could not record the screen:\n${log}`);
  const firstFrame = Number(/start: ([\d.]+)/.exec(log)![1]) * 1000;

  // The page or a frame of it (the trailer's player) played.
  let sound: Sound | undefined;
  for (const frame of page.frames()) {
    sound = await frame.evaluate(() => (window as unknown as { stopSound?: () => Promise<Sound> }).stopSound?.()).catch(() => undefined);
    if (sound) break;
  }
  if (!sound) throw new Error('No video played, so there is no sound');
  const audio = path.join(directory, 'sound.webm');
  writeFileSync(audio, Buffer.from(sound.base64, 'base64'));
  const delay = Math.max(0, Math.round(sound.startedAt - firstFrame));
  ffmpeg([
    ...['-i', picture, '-i', audio, '-filter_complex', `[1:a]adelay=${delay}:all=1,apad[a]`, '-map', '0:v', '-map', '[a]'],
    ...['-c:v', 'copy', '-c:a', 'aac', '-b:a', '96k', '-shortest', '-movflags', '+faststart', output],
  ]);
  rmSync(directory, { recursive: true });
  const volume = spawnSync('ffmpeg', ['-i', output, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  if (Number(/max_volume: (-?[\d.]+) dB/.exec(volume)?.[1] ?? -100) < -60) throw new Error(`${output} has no sound`);
}
