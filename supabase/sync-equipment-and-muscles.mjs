// LiftTrove - Automated Downloader & R2 Uploader for RepDB Equipment & Muscle Images
// Downloads 64 equipment + 29 muscle WebP illustrations and uploads to Cloudflare R2

import { existsSync, mkdirSync, createWriteStream, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { spawn } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const equipDir = join(root, 'repdb-images/images/equipment');
const musclesDir = join(root, 'repdb-images/images/muscles');

if (!existsSync(equipDir)) mkdirSync(equipDir, { recursive: true });
if (!existsSync(musclesDir)) mkdirSync(musclesDir, { recursive: true });

const BASE_RAW = 'https://huggingface.co/datasets/RepDB/exercise-dataset/resolve/main/';

console.log('Fetching equipment and muscle asset lists from Hugging Face...');
const [equipResp, musclesResp] = await Promise.all([
  fetch('https://huggingface.co/api/datasets/RepDB/exercise-dataset/tree/main/images/equipment').then((r) => r.json()),
  fetch('https://huggingface.co/api/datasets/RepDB/exercise-dataset/tree/main/images/muscles').then((r) => r.json()),
]);

console.log(`Found ${equipResp.length} equipment images and ${musclesResp.length} muscle images.`);

async function downloadItem(item, targetDir) {
  const filename = item.path.split('/').pop();
  const dest = join(targetDir, filename);
  if (existsSync(dest)) return;
  const url = `${BASE_RAW}${item.path}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to download ${url}: ${res.statusText}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest));
}

console.log('Downloading equipment images...');
for (const item of equipResp) {
  await downloadItem(item, equipDir);
}

console.log('Downloading muscle images...');
for (const item of musclesResp) {
  await downloadItem(item, musclesDir);
}

console.log('All 93 equipment and muscle images downloaded locally!');

// Upload to Cloudflare R2
const BUCKET = 'lifttrove-assets';

function uploadFile(localPath, r2Key) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'npx',
      [
        'wrangler',
        'r2',
        'object',
        'put',
        `${BUCKET}/${r2Key}`,
        `--file=${localPath}`,
        '--content-type=image/webp',
        '--remote',
      ],
      { shell: true }
    );
    let stderr = '';
    child.stderr.on('data', (d) => (stderr += d.toString()));
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Failed to upload ${r2Key}: ${stderr}`));
    });
  });
}

console.log(`Uploading equipment images to R2 bucket "${BUCKET}/images/equipment/"...`);
const equipFiles = readdirSync(equipDir).filter((f) => f.endsWith('.webp'));
for (let i = 0; i < equipFiles.length; i++) {
  const file = equipFiles[i];
  await uploadFile(join(equipDir, file), `images/equipment/${file}`);
  process.stdout.write(`Equipment: ${i + 1}/${equipFiles.length}\r`);
}

console.log(`\nUploading muscle images to R2 bucket "${BUCKET}/images/muscles/"...`);
const muscleFiles = readdirSync(musclesDir).filter((f) => f.endsWith('.webp'));
for (let i = 0; i < muscleFiles.length; i++) {
  const file = muscleFiles[i];
  await uploadFile(join(musclesDir, file), `images/muscles/${file}`);
  process.stdout.write(`Muscles: ${i + 1}/${muscleFiles.length}\r`);
}

console.log('\n\nSync complete! All equipment and muscle images are live on Cloudflare R2!');
