#!/usr/bin/env node
/**
 * Copies the loadable extension (manifest.json, src/, assets/) into dist/ and
 * also writes dist/llmchathub-<version>.zip for local loading/testing.
 *
 * The repository root stays loadable as an unpacked extension for development;
 * dist/ is the clean runtime tree that gets validated and packaged.
 */
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { formatBytes, listFiles } from './lib/files.mjs';
import { createZip } from './lib/zip.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

export async function buildExtension() {
  await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });

  await cp(path.join(ROOT, 'manifest.json'), path.join(DIST, 'manifest.json'));
  await cp(path.join(ROOT, 'src'), path.join(DIST, 'src'), { recursive: true });
  await cp(path.join(ROOT, 'assets'), path.join(DIST, 'assets'), { recursive: true });

  const manifest = JSON.parse(await readFile(path.join(DIST, 'manifest.json'), 'utf8'));
  const files = await listFiles(DIST);
  const total = files.reduce((sum, file) => sum + file.size, 0);

  const entries = [];
  for (const file of files) {
    entries.push({ name: file.path, data: await readFile(file.absolute) });
  }
  const archive = path.join(DIST, `llmchathub-${manifest.version}.zip`);
  await writeFile(archive, createZip(entries));

  console.log(
    `\nBuilt LLM Chat Hub v${manifest.version} → dist/  ` +
      `(${files.length} files, ${formatBytes(total)})`,
  );
  return { dist: DIST, archive, files: files.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildExtension().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
