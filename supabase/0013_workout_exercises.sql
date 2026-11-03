-- LiftTrove: workout_exercises table + RLS policies

create table if not exists public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  day_id uuid not null references public.workout_days(id) on delete cascade,
  exercise_id text references public.exercises(id) on delete set null,
  sets int not null default 3 check (sets >= 0),
  reps text,
  rest_seconds int not null default 90 check (rest_seconds >= 0),
  notes text,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- Index for ordering
create index if not exists workout_exercises_day_id_idx on public.workout_exercises (day_id, sort_order);

-- RLS: inherit from parent program (via workout_days)
alter table public.workout_exercises enable row level security;

drop policy if exists "workout_exercises_select" on public.workout_exercises;
create policy "workout_exercises_select"
  on public.workout_exercises
  for select using (
    exists (
      select 1 from public.workout_days d
      join public.workout_programs p on p.id = d.program_id
      where d.id = workout_exercises.day_id
        and (p.is_public = true or p.author_id = auth.uid())
    )
  );

drop policy if exists "workout_exercises_insert" on public.workout_exercises;
create policy "workout_exercises_insert"
  on public.workout_exercises
  for insert with check (
    exists (
      select 1 from public.workout_days d
      join public.workout_programs p on p.id = d.program_id
      where d.id = workout_exercises.day_id
        and p.author_id = auth.uid()
    )
  );

drop policy if exists "workout_exercises_update" on public.workout_exercises;
create policy "workout_exercises_update"
  on public.workout_exercises
  for update using (
    exists (
      select 1 from public.workout_days d
      join public.workout_programs p on p.id = d.program_id
      where d.id = workout_exercises.day_id
        and p.author_id = auth.uid()
    )
  );

drop policy if exists "workout_exercises_delete" on public.workout_exercises;
create policy "workout_exercises_delete"
  on public.workout_exercises
  for delete using (
    exists (
      select 1 from public.workout_days d
      join public.workout_programs p on p.id = d.program_id
      where d.id = workout_exercises.day_id
        and p.author_id = auth.uid()
    )
  );