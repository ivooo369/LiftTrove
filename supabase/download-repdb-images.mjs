// LiftTrove - Automated downloader for RepDB WebP image assets
// Usage: node supabase/download-repdb-images.mjs [destination-directory]
// Downloads all flat exercise WebP images from Hugging Face into a local directory.

import { existsSync, mkdirSync, createWriteStream, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = process.argv[2] ?? join(root, 'repdb-images/flat');

if (!existsSync(outDir)) {
  mkdirSync(outDir, { recursive: true });
}

console.log(`Downloading RepDB exercise images into: ${outDir}`);

// 1. Read all unique image paths directly from repdb-exercises.json (covers 100% of dataset)
const jsonPath = join(root, 'supabase/repdb-exercises.json');
const repData = JSON.parse(readFileSync(jsonPath, 'utf8'));
const pathSet = new Set();
(repData.exercises || []).forEach((e) => {
  if (e.images && e.images.flat) {
    if (e.images.flat.start) pathSet.add(e.images.flat.start);
    if (e.images.flat.peak) pathSet.add(e.images.flat.peak);
    if (e.images.flat.main) pathSet.add(e.images.flat.main);
  }
});

const files = Array.from(pathSet).map((p) => ({
  path: p.startsWith('images/') ? p : `images/${p}`,
}));
console.log(`Found ${files.length} flat illustration assets referenced in RepDB dataset.`);

const BASE_RAW = 'https://huggingface.co/datasets/RepDB/exercise-dataset/resolve/main/';

let downloaded = 0;
let skipped = 0;
const CONCURRENCY = 10;

async function downloadFile(item) {
  const dest = join(outDir, item.path.replace('images/flat/', ''));
  if (existsSync(dest)) {
    skipped++;
    return;
  }
  const fileUrl = `${BASE_RAW}${item.path}`;
  const r = await fetch(fileUrl);
  if (!r.ok) {
    throw new Error(`Failed to fetch ${fileUrl}: ${r.statusText}`);
  }
  const stream = createWriteStream(dest);
  await pipeline(Readable.fromWeb(r.body), stream);
  downloaded++;
  if ((downloaded + skipped) % 50 === 0 || downloaded + skipped === files.length) {
    process.stdout.write(`Progress: ${downloaded + skipped}/${files.length} (Downloaded: ${downloaded}, Cached: ${skipped})\r`);
  }
}

// Queue worker
let idx = 0;
async function worker() {
  while (idx < files.length) {
    const item = files[idx++];
    try {
      await downloadFile(item);
    } catch (err) {
      console.error(`\nError downloading ${item.path}:`, err.message);
    }
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

console.log(`\nDone! All ${files.length} images are ready in ${outDir}.`);
console.log(`You can now upload the contents of this folder to your Cloudflare R2 bucket: lifttrove-assets/exercises/`);
