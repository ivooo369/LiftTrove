-- LiftTrove: workout_days table + RLS policies

create table if not exists public.workout_days (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.workout_programs(id) on delete cascade,
  day_name text not null,
  day_order int not null default 0,
  created_at timestamptz not null default now()
);

-- Index for ordering
create index if not exists workout_days_program_id_idx on public.workout_days (program_id, day_order);

-- RLS: inherit from parent program
alter table public.workout_days enable row level security;

drop policy if exists "workout_days_select" on public.workout_days;
create policy "workout_days_select"
  on public.workout_days
  for select using (
    exists (
      select 1 from public.workout_programs p
      where p.id = program_id
        and (p.is_public = true or p.author_id = auth.uid())
    )
  );

drop policy if exists "workout_days_insert" on public.workout_days;
create policy "workout_days_insert"
  on public.workout_days
  for insert with check (
    exists (
      select 1 from public.workout_programs p
      where p.id = program_id
        and p.author_id = auth.uid()
    )
  );

drop policy if exists "workout_days_update" on public.workout_days;
create policy "workout_days_update"
  on public.workout_days
  for update using (
    exists (
      select 1 from public.workout_programs p
      where p.id = program_id
        and p.author_id = auth.uid()
    )
  );

drop policy if exists "workout_days_delete" on public.workout_days;
create policy "workout_days_delete"
  on public.workout_days
  for delete using (
    exists (
      select 1 from public.workout_programs p
      where p.id = program_id
        and p.author_id = auth.uid()
    )
  );