import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkCodeMap, codeMapPaths } from './check-code-map.mjs';

const readme = `# App

## Code map

| Path | What |
|------|------|
| \`apps/one\` | Uses \`other/thing\`. |
| \`apps/two\` | Two. |

## Next

| \`not/in/map\` | x |
`;

test('reads the first column of the code map only', () => {
  assert.deepEqual(codeMapPaths(readme), ['apps/one', 'apps/two']);
});

test('reports a path that is gone', () => {
  assert.deepEqual(
    checkCodeMap(readme, (path) => path === 'apps/one'),
    ['README.md code map: `apps/two` does not exist'],
  );
});

test('reports a missing table', () => {
  assert.equal(checkCodeMap('# App').length, 1);
});
