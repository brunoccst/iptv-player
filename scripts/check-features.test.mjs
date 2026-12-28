// node --test scripts/check-features.test.mjs (part of npm run lint:features)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkFeatures, checkMedia, featureSlug } from './check-features.mjs';

const ALL = '**Apps:** TV ✅ · Phone ✅ · Desktop ✅';
const CODE = '**Code:** `src/player.ts`';
const features = (apps = ALL, code = CODE) => `# Features

## Player

### Playback controls

Play and pause.

${apps}

${code}
`;
const exists = (path) => path === 'src/player.ts';
const errorsOf = (doc) => checkFeatures(doc, exists).map((error) => error.replace(/^.*?\): /, ''));

test('agrees when a feature marks its apps and names existing code', () => {
  assert.deepEqual(errorsOf(features()), []);
});

test('a feature without an Apps line, or with an app unmarked, fails', () => {
  assert.deepEqual(errorsOf(features('No line.')), ['has no **Apps:** line']);
  assert.match(errorsOf(features('**Apps:** TV ✅ · Phone ✅'))[0], /does not mark Desktop/);
});

test('⏳ needs the issue that adds it', () => {
  assert.match(errorsOf(features('**Apps:** TV ✅ · Phone ✅ · Desktop ⏳'))[0], /names no issue/);
  assert.deepEqual(errorsOf(features('**Apps:** TV ✅ · Phone ✅ · Desktop ⏳ (#240)')), []);
});

test('a feature without a Code line or with a missing path fails', () => {
  assert.deepEqual(errorsOf(features(ALL, '')), ['has no **Code:** line with a path']);
  assert.deepEqual(errorsOf(features(ALL, '**Code:** `src/gone.ts`')), ['`src/gone.ts` does not exist']);
});

const PICTURES = '![Picture](media/playback-controls.webp)\n![Demo](media/playback-controls-demo.webp)';
const files = () => ({
  'playback-controls.webp': { kb: 100, animated: false },
  'playback-controls-demo.webp': { kb: 400, animated: true },
});
const mediaErrors = (body, found = files(), missing = []) =>
  checkMedia(features(body), found, missing).map((error) => error.replace(/^.*?\): /, ''));

test('a feature needs its picture and animation unless it is listed as missing', () => {
  assert.equal(featureSlug('Version choice and "(best)"'), 'version-choice-and-best');
  assert.deepEqual(mediaErrors(PICTURES), []);
  assert.match(mediaErrors('No pictures.', {})[0], /needs media/);
  assert.deepEqual(mediaErrors('No pictures.', {}, ['playback-controls']), []);
});

test('the missing list only holds features without pictures', () => {
  assert.match(mediaErrors(PICTURES, files(), ['playback-controls'])[0], /remove "playback-controls"/);
  assert.match(mediaErrors(PICTURES, files(), ['gone'])[0], /"gone" is not a feature/);
});

test('missing, unused, big, still or unlabelled pictures fail', () => {
  const [picture, demo] = Object.keys(files());
  assert.match(mediaErrors(PICTURES, { [picture]: files()[picture] })[0], /does not exist/);
  assert.match(mediaErrors(PICTURES, { ...files(), 'old.webp': { kb: 1 } })[0], /no feature shows it/);
  assert.match(mediaErrors(PICTURES, { ...files(), [picture]: { kb: 151 } })[0], /over 150 KB/);
  assert.match(mediaErrors(PICTURES, { ...files(), [demo]: { kb: 9, animated: false } })[0], /not animated/);
  assert.match(mediaErrors(PICTURES.replace('Picture', ''))[0], /no alt text/);
});

test('a video link needs its file, within the size limit', () => {
  const body = `${PICTURES}\n[Watch](https://brunoccst.github.io/iptv-player/?v=playback-controls)`;
  const check = (videos) => checkMedia(features(body), files(), [], videos);
  assert.deepEqual(check({ 'playback-controls.mp4': { kb: 400 } }), []);
  assert.match(check({})[0], /does not exist/);
  assert.match(check({ 'playback-controls.mp4': { kb: 4000 } })[0], /over 3072 KB/);
});

test('the player page lists every video', () => {
  const videos = { 'catch-up.mp4': { kb: 1 } };
  const check = (player) => checkMedia(features(PICTURES), files(), [], videos, player);
  assert.deepEqual(check("'catch-up': 'Catch-up'"), []);
  assert.match(check('')[0], /does not list the video catch-up/);
});
