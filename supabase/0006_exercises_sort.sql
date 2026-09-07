-- LiftTrove: sort support for the library page
-- Adds a generated column so PostgREST can sort by difficulty naturally:
--   level_order → 0 beginner, 1 intermediate, 2 expert, 3 other
-- Run once in the Supabase SQL editor (dashboard) or via psql.
-- Idempotent: safe to run multiple times.

alter table public.exercises
  add column if not exists level_order int generated always as (
    case level
      when 'beginner' then 0
      when 'intermediate' then 1
      when 'expert' then 2
      else 3
    end
  ) stored;

create index if not exists exercises_level_order_idx on public.exercises (level_order);