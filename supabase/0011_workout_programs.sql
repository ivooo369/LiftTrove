-- LiftTrove: workout_programs table + RLS policies

create table if not exists public.workout_programs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  cover_color text not null default '#6c5ce7',
  difficulty text not null check (difficulty in ('beginner', 'intermediate', 'advanced')),
  goal_category text[] not null default '{}',
  author_id uuid not null references auth.users(id) on delete cascade,
  is_public boolean not null default true,
  clone_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Index for discovery queries
create index if not exists workout_programs_author_id_idx on public.workout_programs (author_id);
create index if not exists workout_programs_is_public_idx on public.workout_programs (is_public) where is_public = true;
create index if not exists workout_programs_created_at_idx on public.workout_programs (created_at desc);

-- Updated at trigger
create or replace function public.update_workout_programs_updated_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists update_workout_programs_updated_at on public.workout_programs;
create trigger update_workout_programs_updated_at
  before update on public.workout_programs
  for each row execute function public.update_workout_programs_updated_at();

-- RLS
alter table public.workout_programs enable row level security;

-- Public read: anyone can view public programs
drop policy if exists "workout_programs_public_read" on public.workout_programs;
create policy "workout_programs_public_read"
  on public.workout_programs
  for select using (is_public = true);

-- Authenticated users can read their own private programs
drop policy if exists "workout_programs_owner_read" on public.workout_programs;
create policy "workout_programs_owner_read"
  on public.workout_programs
  for select using (auth.uid() = author_id);

-- Authenticated users can create programs
drop policy if exists "workout_programs_insert" on public.workout_programs;
create policy "workout_programs_insert"
  on public.workout_programs
  for insert with check (auth.uid() = author_id);

-- Authors can update their own programs
drop policy if exists "workout_programs_update" on public.workout_programs;
create policy "workout_programs_update"
  on public.workout_programs
  for update using (auth.uid() = author_id);

-- Authors can delete their own programs
drop policy if exists "workout_programs_delete" on public.workout_programs;
create policy "workout_programs_delete"
  on public.workout_programs
  for delete using (auth.uid() = author_id);