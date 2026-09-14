// LiftTrove: apply curated popularity values (pure passthrough - no math).
// Reads supabase/curated-popularity.js (final one-decimal values, 0-100, one
// per exercise) and regenerates supabase/0009_exercise_popularity.sql
// (idempotent UPDATE). The values in curated-popularity.js ARE the final
// indices - nothing is transformed or dispersed here.
// Usage: node supabase/apply-popularity.mjs [path-to-exercises.json]
// The curated file is the source of truth - new exercises must be added there.

import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const defaultJson = 'C:/Users/ivoiv/Downloads/exercises.json';
const jsonPath = process.argv[2] || defaultJson;

const curatedPath = join(repoRoot, 'supabase', 'curated-popularity.js');
const { default: curated } = await import('file://' + curatedPath.replace(/\\/g, '/'));
const data = JSON.parse(readFileSync(jsonPath, 'utf8'));

const outSqlPath = join(repoRoot, 'supabase', '0009_exercise_popularity.sql');

let missing = 0;
const lines = [];
for (const e of data) {
  const v = curated[e.id];
  if (v === undefined) {
    console.error(`NO CURATED VALUE for: ${e.id} (${e.name})`);
    missing++;
    continue;
  }
  lines.push(`  ('${e.id}', ${v.toFixed(1)})`);
}
if (missing) {
  console.error(`FATAL: ${missing} exercise(s) lack a curated value - fix supabase/curated-popularity.js`);
  process.exit(1);
}

const head = `-- LiftTrove: popularity index for the library page
-- Adds popularity (0.0-100.0) to every exercise and backfills it from the
-- curated index (supabase/curated-popularity.js) - hand-assigned final values,
-- no model math and no transformation. The curated file is the source of
-- truth - to change a value, edit it and re-run:
-- node supabase/apply-popularity.mjs
-- Run once in the Supabase SQL editor (dashboard) or via psql.
-- Idempotent: safe to run multiple times.

alter table public.exercises
  add column if not exists popularity numeric(4,1);

alter table public.exercises
  drop constraint if exists exercises_popularity_range;
alter table public.exercises
  add constraint exercises_popularity_range check (popularity >= 0 and popularity <= 100);

`;

const body = `update public.exercises e
set popularity = v.popularity
from (values
${lines.join(',\n')}
) as v(id, popularity)
where e.id = v.id;

`;

const tail = `update public.exercises set popularity = 0 where popularity is null;

alter table public.exercises
  alter column popularity set default 0;
alter table public.exercises
  alter column popularity set not null;

create index if not exists exercises_popularity_idx
  on public.exercises (popularity desc);
`;

writeFileSync(outSqlPath, head + body + tail, 'utf8');

const sqlCount = [...lines].length;
console.log(`regenerated ${outSqlPath} (${sqlCount} rows)`);