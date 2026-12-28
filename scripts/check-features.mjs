#!/usr/bin/env node
// Checks documentation/FEATURES.md (D-079, D-143). Fails when a `### feature`:
//   - has no `**Apps:**` line marking TV, Phone and Desktop with ✅ (has it), ➖ (does not apply) or ⏳ (missing),
//     or marks one ⏳ without naming the GitHub issue that adds it (`#123`);
//   - has no `**Code:**` line naming the files to read first, or names a path that does not exist;
//   - has no picture (`media/<feature>.webp`) or animation (`media/<feature>-demo.webp`), unless it is still
//     listed in scripts/features-without-media.txt (D-276).
// It also fails for a picture without alt text, missing, unused or too big, and for a stale line in that list.
// Usage: node scripts/check-features.mjs [features.md]   (npm run lint:features)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const featuresFile = process.argv[2] ?? 'documentation/FEATURES.md';
const APPS = ['TV', 'Phone', 'Desktop'];
const MARKS = ['✅', '➖', '⏳'];
const MAX_KB = { picture: 150, demo: 500, video: 3072 };
const PLAYER = /\]\(https:\/\/brunoccst\.github\.io\/iptv-player\/\?v=([\w-]+)\)/g;

/** The file name stem of a feature's pictures: its heading as GitHub writes anchors. */
export function featureSlug(title) {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s/g, '-');
}

/**
 * The pictures of every feature. `files` maps each name in documentation/media to `{ kb, animated }`,
 * `missing` lists the features still without pictures.
 */
export function checkMedia(features, files, missing, videos = {}, player = null) {
  const errors = [];
  for (const file of player === null ? [] : Object.keys(videos)) {
    const name = file.replace(/\.mp4$/, '');
    if (!player.includes(`'${name}':`)) errors.push(`docs/index.html: does not list the video ${name}`);
  }
  for (const [, name] of features.matchAll(PLAYER)) {
    const video = videos[`${name}.mp4`];
    if (!video) errors.push(`${featuresFile}: docs/video/${name}.mp4 does not exist`);
    else if (video.kb > MAX_KB.video) errors.push(`docs/video/${name}.mp4 is ${Math.ceil(video.kb)} KB, over ${MAX_KB.video} KB`);
  }
  const used = new Set();
  const slugs = new Set();
  for (const section of featureHeadings(features)) {
    if (section.level !== 3) continue;
    const where = `${featuresFile}:${section.line} (${section.title})`;
    const slug = featureSlug(section.title);
    slugs.add(slug);

    const images = [...section.body.join('\n').matchAll(/!\[([^\]]*)\]\(media\/([^)\s]+)\)/g)];
    for (const [, alt, name] of images) {
      used.add(name);
      const file = files[name];
      const max = /-demo[^/]*\.webp$/.test(name) ? MAX_KB.demo : MAX_KB.picture;
      if (!alt.trim()) errors.push(`${where}: media/${name} has no alt text`);
      if (!file) errors.push(`${where}: media/${name} does not exist`);
      else if (file.kb > max) errors.push(`${where}: media/${name} is ${Math.ceil(file.kb)} KB, over ${max} KB`);
    }

    const names = images.map(([, , name]) => name);
    const done = names.includes(`${slug}.webp`) && names.includes(`${slug}-demo.webp`);
    if (done && files[`${slug}-demo.webp`]?.animated === false) errors.push(`${where}: media/${slug}-demo.webp is not animated`);
    if (missing.includes(slug)) {
      if (done) errors.push(`${where}: has its pictures, so remove "${slug}" from features-without-media.txt`);
    } else if (!done) errors.push(`${where}: needs media/${slug}.webp and media/${slug}-demo.webp`);
  }
  for (const slug of missing) if (!slugs.has(slug)) errors.push(`features-without-media.txt: "${slug}" is not a feature`);
  for (const name of Object.keys(files)) if (!used.has(name)) errors.push(`documentation/media/${name}: no feature shows it`);
  return errors;
}

function mediaFiles(directory) {
  if (!existsSync(directory)) return {};
  return Object.fromEntries(
    readdirSync(directory).map((name) => {
      const bytes = readFileSync(resolve(directory, name));
      return [name, { kb: bytes.length / 1024, animated: bytes.includes('ANMF') }];
    }),
  );
}

function missingList(path) {
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
}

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
  const markdown = readFileSync(featuresFile, 'utf8');
  const media = mediaFiles(resolve(root, 'documentation/media'));
  const missing = missingList(resolve(root, 'scripts/features-without-media.txt'));
  const videos = mediaFiles(resolve(root, 'docs/video'));
  const errors = [
    ...checkFeatures(markdown),
    ...checkMedia(markdown, media, missing, videos, readFileSync(resolve(root, 'docs/index.html'), 'utf8')),
  ];
  if (errors.length) {
    console.error(`Features (${featuresFile}):\n${errors.map((error) => `  - ${error}`).join('\n')}`);
    process.exit(1);
  }
  console.log(`Features: apps, code and pictures are fine; ${missing.length} still without pictures.`);
}
