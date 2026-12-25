#!/usr/bin/env node
// Checks the code map of the root README (DECISIONS.md#d-002): every path named in the first column exists.
// Usage: node scripts/check-code-map.mjs [README.md]   (npm run lint:codemap)
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The paths in the first column of the table under `## Code map`. */
export function codeMapPaths(markdown) {
  const section = markdown.split(/^## /m).find((part) => part.startsWith('Code map\n')) ?? '';
  return [...section.matchAll(/^\| `([^`]+)` \|/gm)].map((match) => match[1]);
}

export function checkCodeMap(markdown, exists = (path) => existsSync(resolve(root, path))) {
  const paths = codeMapPaths(markdown);
  if (paths.length === 0) return ['README.md has no "## Code map" table'];
  return paths.filter((path) => !exists(path)).map((path) => `README.md code map: \`${path}\` does not exist`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const errors = checkCodeMap(readFileSync(process.argv[2] ?? resolve(root, 'README.md'), 'utf8'));
  if (errors.length) {
    console.error(errors.map((error) => `  - ${error}`).join('\n'));
    process.exit(1);
  }
  console.log('Code map: every path exists.');
}
