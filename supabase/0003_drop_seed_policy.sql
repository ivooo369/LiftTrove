-- LiftTrove: remove the temporary seeding policy (run after seed-exercises.mjs finishes).
drop policy if exists "exercises_seed_insert" on public.exercises;