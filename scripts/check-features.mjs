#!/usr/bin/env node
// Checks documentation/FEATURES.md (D-079, D-143). Fails when a `### feature`:
//   - has no `**Apps:**` line marking TV, Phone and Desktop with ✅ (has it), ➖ (does not apply) or ⏳ (missing),
//     or marks one ⏳ without naming the GitHub issue that adds it (`#123`);
//   - has no `**Code:**` line naming the files to read first, or names a path that does not exist.
// Usage: node scripts/check-features.mjs [features.md]   (npm run lint:features)
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const featuresFile = process.argv[2] ?? 'documentation/FEATURES.md';
const APPS = ['TV', 'Phone', 'Desktop'];
const MARKS = ['✅', '➖', '⏳'];

/** FEATURES.md's `##` groups and `###` features in order, each with its body lines. */
export function featureHeadings(markdown) {
  const result = [];
  let inFence = false;
  for (const [index, line] of markdown.split('\n').entries()) {
    if (line.startsWith('```')) inFence = !inFence;
    const match = !inFence && /^(#{2,3}) (.+)$/.exec(line);
    if (match) result.push({ level: match[1].length, title: match[2].trim(), line: index + 1, body: [] });
    else result.at(-1)?.body.push(line);
  }
  return result;
}

export function checkFeatures(features, exists = (path) => existsSync(resolve(root, path))) {
  const errors = [];
  for (const section of featureHeadings(features)) {
    if (section.level !== 3) continue;
    const where = `${featuresFile}:${section.line} (${section.title})`;

    const apps = section.body.find((line) => line.startsWith('**Apps:**'));
    if (!apps) errors.push(`${where}: has no **Apps:** line`);
    else {
      const marks = APPS.map((app) => new RegExp(`\\b${app} (${MARKS.join('|')})`).exec(apps)?.[1]);
      APPS.forEach((app, index) => {
        if (!marks[index]) errors.push(`${where}: **Apps:** does not mark ${app} with ✅, ➖ or ⏳`);
      });
      if (marks.includes('⏳') && !/#\d+/.test(apps)) errors.push(`${where}: an app is ⏳ but **Apps:** names no issue (#…)`);
    }

    const code = section.body.find((line) => line.startsWith('**Code:**'));
    const paths = [...(code ?? '').matchAll(/`([^`]+)`/g)].map((match) => match[1]);
    if (paths.length === 0) errors.push(`${where}: has no **Code:** line with a path`);
    for (const path of paths) if (!exists(path)) errors.push(`${where}: \`${path}\` does not exist`);
  }
  return errors;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const errors = checkFeatures(readFileSync(featuresFile, 'utf8'));
  if (errors.length) {
    console.error(`Features (${featuresFile}):\n${errors.map((error) => `  - ${error}`).join('\n')}`);
    process.exit(1);
  }
  console.log('Features: every feature marks its apps and its code exists.');
}
