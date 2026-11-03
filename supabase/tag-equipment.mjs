// LiftTrove - generate SQL that rewrites equipment columns with the detailed taxonomy tags.
// Usage (from repo root):
//   node supabase/tag-equipment.mjs [path-to-exercises.json] [--out out.sql]
// Writes a migration file (default supabase/0004_equipment_taxonomy.sql) with one
// UPDATE per exercise - run it in the Supabase SQL editor.
// RLS note: the anon key cannot write, so this intentionally generates SQL instead
// of calling the REST API.

import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeEquipmentTags, unmappedNames, TAXONOMY_TAGS } from './equipment-tags.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outFlag = process.argv.indexOf('--out');
const outPath = outFlag !== -1
  ? process.argv[outFlag + 1]
  : join(root, 'supabase/0004_equipment_taxonomy.sql');
const jsonPath = process.argv.find((a) => !a.startsWith('-') && a.endsWith('.json'))
  ?? 'C:/Users/ivoiv/Downloads/exercises.json';

if (!existsSync(jsonPath)) {
  console.error(`exercises.json not found at ${jsonPath} - pass the path as the first argument`);
  process.exit(1);
}

const data = JSON.parse(readFileSync(jsonPath, 'utf8'));

const missing = unmappedNames(data);
if (missing.length) {
  console.error(`UNMAPPED (${missing.length}):\n  ${missing.join('\n  ')}`);
  process.exit(1);
}

const rows = data.map((e) => ({ id: e.id, name: e.name, equipments: computeEquipmentTags(e) }));

const byTag = new Map(TAXONOMY_TAGS.map((t) => [t, 0]));
const emptyTags = [];
for (const r of rows) {
  if (r.equipments.length === 0) emptyTags.push(r.name);
  for (const t of r.equipments) byTag.set(t, (byTag.get(t) ?? 0) + 1);
}

console.log(`Total exercises: ${rows.length}`);
console.log('Tag usage:');
for (const [tag, count] of [...byTag.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${String(count).padStart(3)}  ${tag}`);
}
console.log(`Exercises with no equipment tag: ${emptyTags.length}`);
if (emptyTags.length) console.log(`  ${emptyTags.join(', ')}`);

const esc = (s) => s.replace(/'/g, "''");
const header = `-- LiftTrove: rewrite equipments + equipment_tags with the detailed taxonomy
-- (workoutshare-requirements.txt EQUIPMENT TAXONOMY, ~40 types).
-- Run once in the Supabase SQL editor. Idempotent.

begin;

`;

const lines = rows.map((r) => {
  const arr = r.equipments.length
    ? `ARRAY[${r.equipments.map((t) => `'${esc(t)}'`).join(', ')}]`
    : `'{}'::text[]`;
  return `update public.exercises\nset equipments = ${arr}, equipment_tags = ${arr}\nwhere id = '${esc(r.id)}';`;
});

const sql = `${header}
${lines.join('\n\n')}

commit;
`;
writeFileSync(outPath, sql, 'utf8');
console.log(`\nSQL written to ${outPath} - run it in the Supabase SQL editor.`);
