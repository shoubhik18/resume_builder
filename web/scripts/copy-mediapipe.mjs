// Copies the MediaPipe WebAssembly engine from node_modules into public/, so the app serves it itself
// instead of loading it from a CDN (where `@latest` can drift from the JS we installed).
//
// The folder name carries the installed version: a new version gets a new URL, so the long cache on
// /mediapipe/* can never serve an old engine next to new JS. Older version folders are removed.
// Runs on postinstall, predev and prebuild; it only copies when something is missing or changed.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const packageDir = join(root, 'node_modules', '@mediapipe', 'tasks-vision');
const publicDir = join(root, 'public', 'mediapipe');
// forVisionTasks(basePath) with useModule=false loads only these two.
const FILES = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];

if (!existsSync(join(packageDir, 'package.json'))) {
  console.warn('[copy-mediapipe] @mediapipe/tasks-vision is not installed; skipping.');
  process.exit(0);
}

const { version } = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'));
const folder = `tasks-vision-${version}`;
const target = join(publicDir, folder);
mkdirSync(target, { recursive: true });

let copied = 0;
for (const file of FILES) {
  const from = join(packageDir, 'wasm', file);
  const to = join(target, file);
  if (existsSync(to) && statSync(to).size === statSync(from).size) continue;
  copyFileSync(from, to);
  copied += 1;
}

for (const entry of readdirSync(publicDir)) {
  if (entry.startsWith('tasks-vision-') && entry !== folder) rmSync(join(publicDir, entry), { recursive: true, force: true });
}

console.log(`[copy-mediapipe] public/mediapipe/${folder}: ${copied ? `copied ${copied} file(s)` : 'up to date'}`);
