// Copies MediaPipe's wasm runtime from node_modules into public/wasm, so the app serves it itself
// (no CDN) under whatever base path it is deployed at. Runs before dev and build (package.json).
// Usage: node scripts/copy-wasm.mjs

import { copyFile, mkdir, readdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const to = join(root, 'public', 'wasm');

await mkdir(to, { recursive: true });
let copied = 0;
for (const name of await readdir(from)) {
  const src = join(from, name);
  const dst = join(to, name);
  const a = await stat(src);
  const b = await stat(dst).catch(() => null);
  if (b && b.size === a.size && b.mtimeMs >= a.mtimeMs) continue;
  await copyFile(src, dst);
  copied++;
}
console.log(`wasm: ${copied} file(s) copied to public/wasm`);
