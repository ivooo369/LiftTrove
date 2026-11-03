-- LiftTrove: reports table + RLS policies
-- Allows users to flag inappropriate programs for moderator review.

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  program_id uuid not null references public.workout_programs(id) on delete cascade,
  reason text not null,
  created_at timestamptz not null default now()
);

create index if not exists reports_program_id_idx on public.reports (program_id);
create index if not exists reports_user_id_idx on public.reports (user_id);

alter table public.reports enable row level security;

drop policy if exists "reports_read" on public.reports;
create policy "reports_read"
  on public.reports
  for select using (false);

drop policy if exists "reports_insert" on public.reports;
create policy "reports_insert"
  on public.reports
  for insert with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.workout_programs p
      where p.id = program_id and p.is_public = true
    )
  );