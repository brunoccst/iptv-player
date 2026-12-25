// node --test scripts/check-features.test.mjs (part of npm run lint:features)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkFeatures } from './check-features.mjs';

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
