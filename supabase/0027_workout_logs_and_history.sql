-- LiftTrove: 0027_workout_logs_and_history.sql
-- Lightweight, compact workout history and personal records tracking

-- 1. Workout Logs Table
create table if not exists public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  program_id uuid references public.workout_programs(id) on delete set null,
  program_title text not null,
  day_name text not null,
  duration_seconds integer not null default 0,
  total_volume numeric not null default 0,
  completed_sets integer not null default 0,
  total_sets integer not null default 0,
  unit text not null default 'kg',
  notes text,
  rating integer check (rating >= 1 and rating <= 5),
  sets jsonb not null default '[]'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Indexes for lightning fast queries and timeline sorting
create index if not exists idx_workout_logs_user_completed on public.workout_logs (user_id, completed_at desc);
create index if not exists idx_workout_logs_user_program on public.workout_logs (user_id, program_id);

-- RLS
alter table public.workout_logs enable row level security;

drop policy if exists "Users can view their own workout logs" on public.workout_logs;
create policy "Users can view their own workout logs"
  on public.workout_logs
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own workout logs" on public.workout_logs;
create policy "Users can insert their own workout logs"
  on public.workout_logs
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own workout logs" on public.workout_logs;
create policy "Users can update their own workout logs"
  on public.workout_logs
  for update
  using (auth.uid() = user_id);

drop policy if exists "Users can delete their own workout logs" on public.workout_logs;
create policy "Users can delete their own workout logs"
  on public.workout_logs
  for delete
  using (auth.uid() = user_id);


-- 2. User Exercise Personal Records (PRs)
create table if not exists public.user_exercise_prs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  exercise_id text not null,
  exercise_name text not null,
  best_weight numeric not null default 0,
  best_weight_reps integer not null default 0,
  best_weight_date timestamptz not null default now(),
  best_e1rm numeric not null default 0,
  best_e1rm_weight numeric not null default 0,
  best_e1rm_reps integer not null default 0,
  best_e1rm_date timestamptz not null default now(),
  best_volume_set numeric not null default 0,
  unit text not null default 'kg',
  updated_at timestamptz not null default now(),
  constraint uq_user_exercise_pr unique (user_id, exercise_id)
);

-- Index for PR queries
create index if not exists idx_user_prs_user on public.user_exercise_prs (user_id);

-- RLS
alter table public.user_exercise_prs enable row level security;

drop policy if exists "Users can view their own PRs" on public.user_exercise_prs;
create policy "Users can view their own PRs"
  on public.user_exercise_prs
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own PRs" on public.user_exercise_prs;
create policy "Users can insert their own PRs"
  on public.user_exercise_prs
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own PRs" on public.user_exercise_prs;
create policy "Users can update their own PRs"
  on public.user_exercise_prs
  for update
  using (auth.uid() = user_id);

drop policy if exists "Users can delete their own PRs" on public.user_exercise_prs;
create policy "Users can delete their own PRs"
  on public.user_exercise_prs
  for delete
  using (auth.uid() = user_id);
