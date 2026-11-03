-- LiftTrove: Create profiles table for extending auth.users
-- Run before 0021_generator_profiles.sql

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  full_name text,
  avatar_url text,
  bio text,
  units text default 'kg',
  gender text,
  generator_recency jsonb default '[]'::jsonb,
  generator_unlocked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Enable RLS
alter table public.profiles enable row level security;

-- Public read for usernames/avatars
drop policy if exists "profiles_public_read" on public.profiles;
create policy "profiles_public_read"
  on public.profiles
  for select using (true);

-- Users can insert their own profile
drop policy if exists "profiles_insert" on public.profiles;
create policy "profiles_insert"
  on public.profiles
  for insert with check (auth.uid() = id);

-- Users can update their own profile
drop policy if exists "profiles_update" on public.profiles;
create policy "profiles_update"
  on public.profiles
  for update using (auth.uid() = id);

-- Updated at trigger
create or replace function public.update_profiles_updated_at()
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

drop trigger if exists update_profiles_updated_at on public.profiles;
create trigger update_profiles_updated_at
  before update on public.profiles
  for each row execute function public.update_profiles_updated_at();

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username, full_name, avatar_url, units, gender)
  values (
    new.id,
    new.raw_user_meta_data->>'username',
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'avatar_url',
    coalesce(new.raw_user_meta_data->>'units', 'kg'),
    new.raw_user_meta_data->>'gender'
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Indexes
create index if not exists idx_profiles_username on public.profiles (username);
create index if not exists idx_profiles_generator_unlocked on public.profiles (generator_unlocked_until);