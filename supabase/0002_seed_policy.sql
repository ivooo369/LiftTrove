-- LiftTrove: TEMPORARY insert policy for seeding via REST API (seed-exercises.mjs).
-- Run this ONLY to allow the seed script to upload the 873 rows.
-- After seeding: run 0003_drop_seed_policy.sql to remove it (must not stay enabled).
create policy "exercises_seed_insert"
  on public.exercises
  for insert
  with check (true);