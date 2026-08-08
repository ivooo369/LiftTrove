// LiftTrove — seed the exercises table from free-exercise-db JSON via Supabase REST API.
// Usage (from repo root):
//   node supabase/seed-exercises.mjs [path-to-exercises.json]
// Reads URL + anon key from src/environments/environment.ts.
// Requires: 1) 0001_exercises_schema.sql run, 2) 0002_seed_policy.sql run,
// then after: 0003_drop_seed_policy.sql.

import { createClient } from '@supabase/supabase-js';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeEquipmentTags } from './equipment-tags.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const jsonPath = process.argv[2] ?? 'C:/Users/ivoiv/Downloads/exercises.json';

if (!existsSync(jsonPath)) {
  console.error(`exercises.json not found at ${jsonPath} — pass the path as the first argument`);
  process.exit(1);
}

const envFile = readFileSync(join(root, 'src/environments/environment.ts'), 'utf8');
const url = envFile.match(/supabaseUrl:\s*'([^']+)'/)?.[1];
const key = envFile.match(/supabaseKey:\s*'([^']+)'/)?.[1];
if (!url || !key) {
  console.error('Could not read supabaseUrl/supabaseKey from src/environments/environment.ts');
  process.exit(1);
}

const IMG_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';

const data = JSON.parse(readFileSync(jsonPath, 'utf8'));
const rows = data.map((e) => {
  const images = (e.images ?? []).map((img) => `${IMG_BASE}${img}`);
  const equip = computeEquipmentTags(e);
  return {
    id: e.id,
    name: e.name,
    gif_url: images[0] ?? null,
    images,
    target_muscles: e.primaryMuscles ?? [],
    secondary_muscles: e.secondaryMuscles ?? [],
    body_parts: [],
    equipments: equip,
    equipment_tags: equip,
    instructions: e.instructions ?? [],
    level: e.level ?? null,
    mechanic: e.mechanic ?? null,
    force: e.force ?? null,
    category: e.category ?? null,
  };
});

const supabase = createClient(url, key);

const { error: schemaError } = await supabase.from('exercises').select('id').limit(1);
if (schemaError) {
  console.error(`Table check failed: ${schemaError.message}`);
  console.error('Run 0001_exercises_schema.sql first (SQL Editor).');
  process.exit(1);
}

const BATCH = 50;
let inserted = 0;
for (let i = 0; i < rows.length; i += BATCH) {
  const batch = rows.slice(i, i + BATCH);
  const { error } = await supabase.from('exercises').upsert(batch, { onConflict: 'id' });
  if (error) {
    console.error(`Batch ${i / BATCH} failed: ${error.message}`);
    process.exit(1);
  }
  inserted += batch.length;
  console.log(`inserted ${inserted}/${rows.length}`);
}

const { count, error: countError } = await supabase
  .from('exercises')
  .select('id', { count: 'exact', head: true });
if (!countError) {
  console.log(`Total rows in exercises: ${count}`);
}
console.log('Done. Now run 0003_drop_seed_policy.sql to remove the temporary insert policy.');