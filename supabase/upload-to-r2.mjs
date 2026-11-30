// LiftTrove - Automated R2 Uploader for RepDB Illustration Assets
// Usage: node supabase/upload-to-r2.mjs
// Requires: npx wrangler login (or CLOUDFLARE_API_TOKEN environment variable)

import { readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const imagesDir = join(root, 'repdb-images/images/flat');

if (!existsSync(imagesDir)) {
  console.error(`Directory not found: ${imagesDir}`);
  process.exit(1);
}

const files = readdirSync(imagesDir).filter((f) => f.endsWith('.webp'));
console.log(`Found ${files.length} WebP images to upload to Cloudflare R2.`);

const BUCKET = 'lifttrove-assets';
const CONCURRENCY = 8;

function uploadFile(filename) {
  return new Promise((resolve, reject) => {
    const r2Key = `${BUCKET}/images/flat/${filename}`;
    const filePath = join(imagesDir, filename);

    const child = spawn(
      'npx',
      [
        'wrangler',
        'r2',
        'object',
        'put',
        r2Key,
        `--file=${filePath}`,
        '--content-type=image/webp',
        '--remote',
      ],
      { shell: true }
    );

    let stderr = '';
    child.stderr.on('data', (d) => (stderr += d.toString()));

    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`Failed to upload ${filename}: ${stderr}`));
      }
    });
  });
}

let completed = 0;
let errors = 0;

async function worker(queue) {
  while (queue.length > 0) {
    const file = queue.shift();
    if (!file) break;
    try {
      await uploadFile(file);
      completed++;
      if (completed % 25 === 0 || completed === files.length) {
        process.stdout.write(
          `Uploaded ${completed}/${files.length} (${Math.round((completed / files.length) * 100)}%)...\r`
        );
      }
    } catch (err) {
      errors++;
      console.error(`\nError uploading ${file}:`, err.message);
    }
  }
}

console.log(`Uploading to bucket "${BUCKET}" with concurrency ${CONCURRENCY}...`);
const queue = [...files];
const workers = Array.from({ length: CONCURRENCY }, () => worker(queue));

await Promise.all(workers);

console.log(`\n\nUpload complete! Successfully uploaded ${completed}/${files.length} images.`);
if (errors > 0) {
  console.warn(`Encountered ${errors} errors during upload.`);
}
