import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkDecisions } from './check-decisions.mjs';

const decisions = '## D-001\n\nSee [D-002](#d-002).\n\n## D-002\n\n<a id="d-003"></a>\n';

test('accepts headings and merged anchors', () => {
  const files = [
    ['a.ts', '// DECISIONS.md#d-001 and DECISIONS.md#d-003'],
    ['documentation/DECISIONS.md', decisions],
  ];
  assert.deepEqual(checkDecisions(decisions, files), []);
});

test('reports a missing decision', () => {
  assert.deepEqual(checkDecisions(decisions, [['a.md', '(./DECISIONS.md#d-009)']]), [
    'a.md: cites d-009, which documentation/DECISIONS.md does not have',
  ]);
});
