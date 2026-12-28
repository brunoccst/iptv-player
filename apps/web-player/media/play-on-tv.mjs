// The "filmed by hand" mock of Play on TV (DECISIONS.md#d-276): a drawn room, TV, phone and hand around the app's own
// screens (captured by play-on-tv.sh). Invented titles; the QR code is only the project's address.
// Usage: node media/play-on-tv.mjs <screens-dir>   Writes documentation/media/play-on-tv*.webp, docs/video/play-on-tv.mp4.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const root = path.resolve(import.meta.dirname, '../../..');
const screens = path.resolve(process.argv[2]);
const work = mkdtempSync(path.join(tmpdir(), 'play-on-tv-'));
const FPS = 24;
const SECONDS = 9.8;
const PLAY_AT = 6.3; // the film starts on the TV
const POSTER = 6.95;

function ffmpeg(args) {
  const result = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-y', '-loglevel', 'error', ...args], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`ffmpeg: ${result.stderr}`);
}

const film = path.join(root, 'tools/fake-xtream-server/media/demo-movie/index.m3u8');

const qr = createRequire(path.join(root, 'packages/shared/package.json'))('qrcode-generator')(0, 'M');
qr.addData('https://github.com/brunoccst/iptv-player');
qr.make();
const modules = qr.getModuleCount();
let cells = '';
for (let y = 0; y < modules; y++) for (let x = 0; x < modules; x++) if (qr.isDark(y, x)) cells += `M${x + 2} ${y + 2}h1v1h-1z`;
const qrSvg = `<svg viewBox="0 0 ${modules + 4} ${modules + 4}"><rect width="100%" height="100%" fill="#fff"/><path d="${cells}"/></svg>`;

const img = (name) => `data:image/png;base64,${readFileSync(path.join(screens, `${name}.png`)).toString('base64')}`;
// The TV's screen at the size it was captured (1280x720), scaled into its frame.
const tvScreen = (id) => `<div class="tvs" id="${id}">
  <img class="full code" src="${img('tv-code')}"><div class="qr code">${qrSvg}</div>
  <img class="full home" src="${img('tv-home')}">
  <div class="full done"><img class="full" src="${img('tv-home')}"><div class="shade"></div>
    <div class="box"><h3>Sync with another device</h3><p>Synced with the other device.</p><b>Done</b></div></div>
  <div class="full play"><svg class="full film" viewBox="0 0 1280 720"></svg><img class="full osd" src="${img('player')}"></div>
</div>`;

const html = `<!doctype html><meta charset="utf-8"><style>
*{margin:0;padding:0;box-sizing:border-box}
body{width:1280px;height:720px;overflow:hidden;background:#000;font-family:Roboto,'Inter',Arial,sans-serif}
#cam{position:absolute;left:0;top:0;width:1280px;height:720px;transform-origin:640px 360px}
#room{position:absolute;left:-120px;top:-80px;width:1520px;height:880px;
  background:radial-gradient(520px 420px at 1310px 260px,#8a5a2cb0,transparent 70%),
  radial-gradient(900px 600px at 600px 330px,#26304a,transparent 75%),linear-gradient(#151419,#0d0c10 70%,#08070a)}
.abs{position:absolute}
#tv{left:150px;top:70px;width:860px;height:492px;background:#050506;border-radius:8px;padding:9px;
  box-shadow:0 0 110px 14px #6d86c438,0 24px 40px #000c,inset 0 0 0 1px #3a3a42}
.tvs{position:relative;width:1280px;height:720px;transform-origin:0 0;overflow:hidden;background:#000}
#tv .tvs{transform:scale(${842 / 1280},${474 / 720})}
.full{position:absolute;left:0;top:0;width:1280px;height:720px}
.qr{position:absolute;left:520px;top:233px;width:240px;height:240px}.qr svg{width:100%;height:100%;display:block}
.shade{position:absolute;inset:0;background:#000b}
.box{position:absolute;left:420px;top:250px;width:440px;background:#181818;border:1px solid #333;border-radius:8px;padding:28px;color:#fff;text-align:center}
.box h3{font-size:22px;margin-bottom:18px}.box p{font-size:18px;color:#ddd;margin-bottom:22px}
.box b{display:block;background:#e50914;border-radius:4px;padding:10px;font-size:16px}
.osd{mix-blend-mode:screen}
#glare{left:159px;top:79px;width:842px;height:474px;background:linear-gradient(112deg,transparent 52%,#ffffff0d 60%,transparent 72%)}
#stand{left:470px;top:562px;width:220px;height:26px;background:linear-gradient(#111,#000);border-radius:0 0 40px 40px}
#table{left:-140px;top:588px;width:1560px;height:260px;background:linear-gradient(#2a1d16,#0c0806 45%);box-shadow:0 -2px 0 #4a3426}
#hand{left:0;top:0;width:300px;height:620px;transform-origin:150px 500px}
#hand>svg{position:absolute;left:-200px;top:-100px;width:700px;height:900px;overflow:visible}
#phone{left:30px;top:0;width:250px;height:528px;border-radius:38px;background:#0b0b0d;padding:9px;
  box-shadow:0 0 0 2px #55565e,0 26px 50px #000d}
#screen{position:relative;width:232px;height:510px;border-radius:30px;overflow:hidden;background:#000}
#screen>div{position:absolute;inset:0}
#screen img.fill{position:absolute;left:0;top:14px;width:232px}
.punch{position:absolute;left:111px;top:6px;width:10px;height:10px;border-radius:50%;background:#000;z-index:3}
#scan{background:#000}
#viewbox{position:absolute;left:0;top:0;width:232px;height:510px;overflow:hidden;background:#111}
#viewbox .tvs{position:absolute;left:-268px;top:38px;transform:scale(.6);transform-origin:0 0;filter:brightness(.92) saturate(.9)}
#frame{position:absolute;left:31px;top:165px;width:170px;height:170px;border-radius:14px;border:4px solid #fff;
  box-shadow:0 0 0 600px #0007}
.tip{position:absolute;left:14px;right:14px;top:452px;text-shadow:0 0 6px #000;color:#fff;font-size:13px;text-align:center}
.dim{position:absolute;inset:0;background:#000a}
.sheet{position:absolute;left:16px;right:16px;top:180px;background:#2b2b2f;border-radius:12px;padding:18px;color:#fff;font-size:13px;line-height:1.45}
.sheet h4{font-size:15px;margin-bottom:8px}.sheet b{display:block;text-align:right;color:#80cbc4;margin-top:14px;font-size:13px}
#ripple{position:absolute;width:56px;height:56px;margin:-28px;border-radius:50%;background:#fff;z-index:2}
#vignette{position:absolute;inset:0;background:radial-gradient(ellipse 75% 70% at 50% 46%,transparent 55%,#000a)}
#label{position:absolute;right:14px;bottom:10px;color:#fff9;font-size:14px}
</style>
<div id="cam">
  <div id="room"></div>
  <div class="abs" id="table"></div><div class="abs" id="stand"></div>
  <div class="abs" id="tv">${tvScreen('big')}</div><div class="abs" id="glare"></div>
  <div class="abs" id="hand">
    <svg viewBox="-200 -100 700 900" id="behind"></svg>
    <div class="abs" id="phone"><div id="screen"><div class="punch"></div>
      <div id="scan"><div id="viewbox">${tvScreen('small')}</div><div id="frame"></div><div class="tip">Scan the QR code on the other device</div></div>
      <div id="synced"><img class="fill" src="${img('details')}"><div class="dim"></div>
        <div class="sheet"><h4>Sync with another device</h4>Synced with the other device. Use "Play on TV" on a title to start it on the TV.<b>DONE</b></div></div>
      <div id="details"><img class="fill" src="${img('details')}"><div id="ripple"></div></div>
      <div id="alert"><img class="fill" src="${img('details')}"><div class="dim"></div>
        <div class="sheet"><h4>Play on TV</h4>Playing on Living room TV.<b>OK</b></div></div>
    </div></div>
    <svg viewBox="-200 -100 700 900" id="front"></svg>
  </div>
</div>
<div id="vignette"></div><div id="label">mock-up</div>
<script>
const $ = (s, p = document) => p.querySelector(s);
const clamp = (v) => Math.min(1, Math.max(0, v));
const ease = (t, from, to) => { const x = clamp((t - from) / (to - from)); return x * x * (3 - 2 * x); };
const lerp = (a, b, x) => a + (b - a) * x;
// Fingers behind the phone, their tips curling round its left edge; the thumb in front.
const limb = (d, w, c) => '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>';
const skin = (d, w) => limb(d, w + 3, '#6e4636') + limb(d, w, '#b7816a');
$('#behind').innerHTML =
  limb('M230 520 Q300 600 330 900', 150, '#1e2733') + skin('M215 440 Q260 520 270 600', 120) +
  [250, 312, 374, 434].map((y, i) => skin('M170 ' + (y + 60) + ' Q80 ' + (y + 30) + ' ' + (26 + i * 2) + ' ' + y, 46)).join('');
const PHONE = { x: 30, y: 0 };
const button = { x: PHONE.x + 9 + 213 * 0.58, y: 9 + 14 + 195 * 0.58 };
function thumb(tipX, tipY) {
  const d = 'M262 520 Q318 ' + lerp(tipY, 520, 0.45) + ' ' + tipX + ' ' + tipY;
  $('#front').innerHTML = skin(d, 56) +
    '<ellipse cx="' + (tipX + 5) + '" cy="' + (tipY + 6) + '" rx="12" ry="18" fill="#d9a994" transform="rotate(-38 ' + (tipX + 5) + ' ' + (tipY + 6) + ')"/>';
}
// The film: our own drawing for "Night Freight", a night train under the moon.
const hills = (base, height, step, color) => {
  let d = 'M-200 720 L-200 ' + base;
  for (let x = -200; x <= 1800; x += step) d += ' L' + x + ' ' + (base - ((x / step) % 2 ? height : height * 0.2) * (0.6 + 0.4 * Math.sin(x * 0.01)));
  return '<path d="' + d + ' L1800 720 Z" fill="' + color + '"/>';
};
let sky = '<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1d3a"/><stop offset=".62" stop-color="#8d4f55"/><stop offset=".8" stop-color="#e0945a"/></linearGradient></defs>' +
  '<rect width="1280" height="720" fill="url(#s)"/>';
for (let i = 0; i < 70; i++) sky += '<circle cx="' + ((i * 397) % 1280) + '" cy="' + ((i * 151) % 300) + '" r="' + (1 + (i % 3) * 0.6) + '" fill="#fff" opacity="' + (0.25 + (i % 4) * 0.15) + '"/>';
sky += '<circle cx="900" cy="210" r="130" fill="#f7d59c" opacity=".22"/><circle cx="900" cy="210" r="82" fill="#ffe7b0"/>';
function train(x) {
  let g = '<g transform="translate(' + x + ' 0)"><path d="M760 520 h120 q40 0 56 42 v22 h-176z" fill="#0a0d16"/><path d="M876 536 l60 40 h-60z" fill="#ffd27a"/>';
  for (let c = 0; c < 5; c++) {
    g += '<rect x="' + (580 - c * 186) + '" y="522" width="174" height="62" rx="7" fill="#0a0d16"/>';
    for (let w = 0; w < 4; w++) g += '<rect x="' + (596 - c * 186 + w * 40) + '" y="535" width="24" height="20" rx="3" fill="#ffd27a"/>';
  }
  return g + '</g>';
}
function filmFrame(s) {
  $('#big .film').innerHTML = sky + '<g transform="translate(' + -s * 14 + ' 0)">' + hills(520, 190, 170, '#3b2c49') + '</g>' +
    '<g transform="translate(' + -s * 30 + ' 0)">' + hills(585, 120, 120, '#231c33') + '</g>' +
    '<rect y="584" width="1280" height="136" fill="#0d0b14"/><rect y="584" width="1280" height="4" fill="#5a4a5e"/>' + train(s * 130 - 60);
}
const show = (el, on) => (el.style.display = on ? '' : 'none');

window.render = async (t, still = false) => {
  // What the TV shows, on it and in the phone's camera.
  const tv = t < 2.3 ? 'code' : t < 3.7 ? 'done' : t < ${PLAY_AT} ? 'home' : 'play';
  for (const id of ['#big', '#small'])
    for (const layer of ['code', 'done', 'home', 'play'])
      for (const el of document.querySelectorAll(id + ' .' + layer)) show(el, tv === layer);
  if (tv === 'play') {
    filmFrame(t - ${PLAY_AT});
    $('#big .play').style.filter = 'brightness(' + ease(t, ${PLAY_AT}, ${PLAY_AT} + 0.5) + ')';
    $('#big .osd').style.opacity = 1 - ease(t, 8.2, 8.7);
  }
  const phone = t < 2.3 ? 'scan' : t < 3.9 ? 'synced' : t < 5.75 ? 'details' : 'alert';
  for (const id of ['scan', 'synced', 'details', 'alert']) show($('#' + id), phone === id);
  $('#frame').style.borderColor = t > 1.7 ? '#4ade80' : '#fff';

  // The hand comes up, points the phone at the TV, then holds it beside the TV and drops away as the film starts.
  const up = ease(t, 0, 0.9), aside = ease(t, 2.5, 3.7), away = ease(t, 6.9, 8.1);
  const x = lerp(lerp(720, 930, aside), 1010, away);
  const y = lerp(lerp(lerp(760, 150, up), 168, aside), 800, away);
  $('#hand').style.transform = 'translate(' + (x + Math.sin((still ? Math.floor(t * 2) / 2 : t) * 2.3) * 4) + 'px,' + (y + Math.sin((still ? Math.floor(t * 2) / 2 : t) * 3.1) * 3) + 'px) rotate(' + lerp(-3, -7, aside) + 'deg)';
  const reach = ease(t, 4.4, 5.3) - ease(t, 5.55, 6.1);
  const press = ease(t, 5.3, 5.42) - ease(t, 5.45, 5.6);
  thumb(lerp(268, button.x + 6, reach), lerp(360, button.y + 16, reach) + press * 4);
  const r = $('#ripple');
  r.style.left = button.x - PHONE.x - 9 + 'px';
  r.style.top = button.y - 9 + 'px';
  r.style.opacity = t > 5.38 && t < 5.75 ? 0.55 * (1 - (t - 5.38) / 0.37) : 0;
  r.style.transform = 'scale(' + (0.4 + clamp((t - 5.38) / 0.37)) + ')';

  // Held by hand: small drift and tilt; steps closer to the TV once the film plays.
  const zoom = lerp(1.04, 1.3, ease(t, 7, 8.8));
  // The animation's copy moves the camera in half-second steps: a camera that never rests does not fit its size limit.
  const c = still ? Math.floor(t * 2) / 2 : t;
  const dx = Math.sin(c * 1.9) * 5 + Math.sin(c * 4.3 + 1) * 2, dy = Math.sin(c * 2.7 + 2) * 4 + Math.sin(c * 5.1) * 1.5;
  const tilt = Math.sin(c * 1.3) * 0.45 + Math.sin(c * 3.7) * 0.15;
  const towards = ease(t, 7, 8.8);
  $('#cam').style.transform = 'translate(' + (dx + towards * 60) + 'px,' + (dy + towards * 48) + 'px) scale(' + zoom + ') rotate(' + tilt + 'deg)';
  // Focus hunting when the picture changes.
  const hunt = (at) => Math.max(0, 1 - Math.abs(t - at) / 0.22);
  $('#cam').style.filter = 'blur(' + (hunt(2.45) * 1.6 + hunt(${PLAY_AT} + 0.15) * 2.2) + 'px)';

};
</script>`;

const page_ = path.join(work, 'scene.html');
writeFileSync(page_, html);
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (error) => console.error(String(error)));
await page.goto(pathToFileURL(page_).href);
await page.waitForLoadState('load');

const stills = process.env.STILLS?.split(',').map(Number);
if (stills) {
  for (const t of stills) {
    await page.evaluate((at) => window.render(at), t);
    await page.screenshot({ path: path.join(screens, `still-${t}.jpg`), type: 'jpeg' });
  }
  await browser.close();
  process.exit(0);
}
const frames = path.join(work, 'frames');
mkdirSync(frames);
for (let i = 0; i < Math.round(SECONDS * FPS); i++) {
  await page.evaluate((t) => window.render(t), i / FPS);
  await page.screenshot({ path: path.join(frames, `${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
}
const calm = path.join(work, 'calm');
mkdirSync(calm);
for (let i = 0; i < Math.round(SECONDS * 7); i++) {
  await page.evaluate((t) => window.render(t, true), i / 7);
  await page.screenshot({ path: path.join(calm, `${String(i).padStart(4, '0')}.png`) });
}
await browser.close();

const media = path.join(root, 'documentation/media');
const video = path.join(root, 'docs/video/play-on-tv.mp4');
const input = ['-framerate', String(FPS), '-i', path.join(frames, '%04d.jpg')];
// The film's own music from the moment it plays on the TV, a beep for the scan and a tick for the tap.
const at = (s) => `adelay=${Math.round(s * 1000)}:all=1`;
ffmpeg([
  ...input,
  ...['-ss', '2', '-i', film],
  ...['-f', 'lavfi', '-i', 'sine=frequency=1750:duration=0.12:sample_rate=48000'],
  ...['-f', 'lavfi', '-i', 'sine=frequency=900:duration=0.03:sample_rate=48000'],
  '-filter_complex',
  `[1:a]${at(PLAY_AT)},apad[m];[2:a]volume=2,${at(1.7)}[b];[3:a]volume=2,${at(5.38)}[c];[m][b][c]amix=inputs=3:duration=first:normalize=0[a]`,
  ...['-map', '0:v', '-map', '[a]', '-t', String(SECONDS)],
  ...[
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    '28',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '96k',
    '-movflags',
    '+faststart',
    video,
  ],
]);

function webp(from, output, maxKb, extra) {
  for (let quality = 70; quality >= 5; quality -= 5) {
    ffmpeg([...from, ...extra, '-q:v', String(quality), output]);
    if (statSync(output).size <= maxKb * 1024) return;
  }
  throw new Error(`${output} is over ${maxKb} KB`);
}
const poster = path.join(frames, `${String(Math.round(POSTER * FPS)).padStart(4, '0')}.jpg`);
webp(['-i', poster], path.join(media, 'play-on-tv.webp'), 150, ['-vf', 'scale=960:-2:flags=lanczos', '-c:v', 'libwebp']);
webp(['-framerate', '7', '-i', path.join(calm, '%04d.png')], path.join(media, 'play-on-tv-demo.webp'), 500, [
  ...['-vf', 'scale=960:-2:flags=lanczos', '-c:v', 'libwebp_anim', '-compression_level', '6', '-loop', '0'],
]);
rmSync(work, { recursive: true });
for (const file of [video, path.join(media, 'play-on-tv.webp'), path.join(media, 'play-on-tv-demo.webp')])
  console.log(`${path.relative(root, file)} ${(statSync(file).size / 1024).toFixed(1)} KB`);
