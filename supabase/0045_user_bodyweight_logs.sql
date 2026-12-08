-- LiftTrove: 0045_user_bodyweight_logs.sql
-- Bodyweight tracking logs per athlete (used by BodyweightService)

create table if not exists public.user_bodyweight_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  weight numeric not null check (weight > 0),
  unit text not null default 'kg' check (unit in ('kg', 'lbs')),
  logged_at timestamptz not null default now(),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_user_bodyweight_logs_user_logged
  on public.user_bodyweight_logs (user_id, logged_at desc);

alter table public.user_bodyweight_logs enable row level security;

drop policy if exists "Users can view their own bodyweight logs" on public.user_bodyweight_logs;
create policy "Users can view their own bodyweight logs"
  on public.user_bodyweight_logs
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own bodyweight logs" on public.user_bodyweight_logs;
create policy "Users can insert their own bodyweight logs"
  on public.user_bodyweight_logs
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own bodyweight logs" on public.user_bodyweight_logs;
create policy "Users can update their own bodyweight logs"
  on public.user_bodyweight_logs
  for update
  using (auth.uid() = user_id);

drop policy if exists "Users can delete their own bodyweight logs" on public.user_bodyweight_logs;
create policy "Users can delete their own bodyweight logs"
  on public.user_bodyweight_logs
  for delete
  using (auth.uid() = user_id);
