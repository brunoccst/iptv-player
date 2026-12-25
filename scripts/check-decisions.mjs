#!/usr/bin/env node
// Checks that every decision cited as `DECISIONS.md#d-…` (or linked `#d-…` inside DECISIONS.md) exists, as a
// `## D-…` heading or an `<a id>` of a merged entry. Usage: node scripts/check-decisions.mjs   (npm run lint:decisions)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FILE = 'documentation/DECISIONS.md';

/** The anchors DECISIONS.md offers: `d-002` for `## D-002`, and each `<a id="d-…">`. */
export function anchors(markdown) {
  const headings = [...markdown.matchAll(/^## (D-\d+)$/gm)].map((match) => match[1].toLowerCase());
  const merged = [...markdown.matchAll(/<a id="(d-\d+)"><\/a>/g)].map((match) => match[1]);
  return new Set([...headings, ...merged]);
}

/** `files` is [path, text] pairs. */
export function checkDecisions(decisions, files) {
  const known = anchors(decisions);
  const errors = [];
  for (const [path, text] of files) {
    const cites = path === FILE ? /\]\(#(d-\d+)\)/gi : /DECISIONS\.md#(d-\d+)/gi;
    for (const [, id] of text.matchAll(cites))
      if (!known.has(id.toLowerCase())) errors.push(`${path}: cites ${id}, which ${FILE} does not have`);
  }
  return errors;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const tracked = execFileSync('git', ['grep', '-ilI', '-e', 'DECISIONS.md#d-', '-e', '](#d-'], { cwd: root, encoding: 'utf8' });
  const files = tracked
    .split('\n')
    .filter((path) => path && !path.startsWith('scripts/check-decisions'))
    .map((path) => [path, readFileSync(resolve(root, path), 'utf8')]);
  const errors = checkDecisions(readFileSync(resolve(root, FILE), 'utf8'), files);
  if (errors.length) {
    console.error(errors.map((error) => `  - ${error}`).join('\n'));
    process.exit(1);
  }
  console.log('Decisions: every cited decision exists.');
}
