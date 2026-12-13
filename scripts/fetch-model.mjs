// Downloads the MediaPipe hand landmarker model into public/models, so the app does not depend on
// storage.googleapis.com at run time. Without the file the app falls back to that URL.
// Usage: node scripts/fetch-model.mjs   (npm run fetch-model)

import { mkdir, stat, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

export const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'public', 'models');
const file = join(dir, 'hand_landmarker.task');

const have = await stat(file).catch(() => null);
if (have && have.size > 1_000_000) {
  console.log(`model: already there (${(have.size / 1048576).toFixed(1)} MB)`);
  process.exit(0);
}
try {
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await mkdir(dir, { recursive: true });
  await writeFile(file, buf);
  console.log(`model: saved public/models/hand_landmarker.task (${(buf.length / 1048576).toFixed(1)} MB)`);
} catch (err) {
  console.error(`model: download failed (${err.message}).`);
  console.error(`Download it by hand from\n  ${MODEL_URL}\nand save it as public/models/hand_landmarker.task`);
  process.exit(1);
}
