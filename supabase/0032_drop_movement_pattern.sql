-- LiftTrove: Drop the sparsely populated movement_pattern column and its index from exercises.
-- Only ~35 rows matched the heuristic in 0019_movement_pattern.sql; the rest were null.
-- Idempotent.

drop index if exists public.idx_exercises_movement_pattern;
alter table public.exercises drop column if exists movement_pattern;
