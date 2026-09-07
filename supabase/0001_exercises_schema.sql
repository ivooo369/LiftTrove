-- LiftTrove: exercises table schema + filter function (free-exercise-db, 873 rows).
-- Schema only - seed via seed-exercises.mjs (REST) or the 0002_exercises_seed_part*.sql files.
-- Run once in the Supabase SQL editor (dashboard) or via psql.

create table if not exists public.exercises (
  id text primary key,
  name text not null,
  gif_url text,
  images text[] default '{}'::text[],
  target_muscles text[] default '{}'::text[],
  secondary_muscles text[] default '{}'::text[],
  equipments text[] default '{}'::text[],
  equipment_tags text[] default '{}'::text[],
  instructions text[] default '{}'::text[],
  level text,
  mechanic text,
  force text,
  category text,
  created_at timestamptz not null default now()
);

-- Public read: the exercise library is browsable without auth
alter table public.exercises enable row level security;
drop policy if exists "exercises_public_read" on public.exercises;
create policy "exercises_public_read" on public.exercises
  for select using (true);

-- Distinct filter options for the library page (one server call)
create or replace function public.get_exercise_filters()
returns jsonb
language sql stable
as $fn$
  select jsonb_build_object(
    'muscles', (select coalesce(jsonb_agg(distinct m order by m), '[]'::jsonb)
                from public.exercises e cross join lateral unnest(e.target_muscles) m),
    'equipment', (select coalesce(jsonb_agg(distinct eq order by eq), '[]'::jsonb)
                  from public.exercises e cross join lateral unnest(e.equipments) eq)
  );
$fn$;
