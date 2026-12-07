// Packages the loadable extension into dist/llmchathub-<version>.zip using
// only Node built-ins (deflate + a minimal ZIP writer), so the build works on
// any machine with Node 18 or newer.

import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
const distDir = join(root, 'dist');
const output = join(distDir, `llmchathub-${manifest.version}.zip`);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let value = n;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[n] = value >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function walk(relativeDir) {
  const absoluteDir = join(root, relativeDir);
  const entries = [];
  for (const entry of readdirSync(absoluteDir, { withFileTypes: true })) {
    const relativePath = join(relativeDir, entry.name).split('\\').join('/');
    if (entry.isDirectory()) entries.push(...walk(relativePath));
    else if (entry.isFile()) entries.push(relativePath);
  }
  return entries;
}

const files = ['manifest.json', ...walk('src'), ...walk('assets')].sort();
const now = new Date();
const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

const localParts = [];
const centralParts = [];
let offset = 0;

for (const relativePath of files) {
  const data = readFileSync(join(root, relativePath));
  const compressed = deflateRawSync(data);
  const name = Buffer.from(relativePath, 'utf8');
  const crc = crc32(data);

  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6);
  local.writeUInt16LE(8, 8);
  local.writeUInt16LE(dosTime, 10);
  local.writeUInt16LE(dosDate, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(compressed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(name.length, 26);
  local.writeUInt16LE(0, 28);

  localParts.push(local, name, compressed);

  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8);
  central.writeUInt16LE(8, 10);
  central.writeUInt16LE(dosTime, 12);
  central.writeUInt16LE(dosDate, 14);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(compressed.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(offset, 42);

  centralParts.push(central, name);
  offset += local.length + name.length + compressed.length;
}

const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(centralSize, 12);
end.writeUInt32LE(offset, 16);

mkdirSync(distDir, { recursive: true });
for (const entry of readdirSync(distDir)) {
  if (entry.endsWith('.zip')) rmSync(join(distDir, entry), { force: true });
}

writeFileSync(output, Buffer.concat([...localParts, ...centralParts, end]));

const size = statSync(output).size;
console.log(`Built ${output}`);
console.log(`${files.length} files, ${(size / 1024).toFixed(1)} KiB`);
console.log('Extract the zip, then load the extracted folder as an unpacked extension.');
