-- LiftTrove: 0025_social_and_profile.sql
-- 1. Social Follows Table
create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint no_self_follow check (follower_id != following_id)
);

create index if not exists idx_follows_follower on public.follows (follower_id);
create index if not exists idx_follows_following on public.follows (following_id);

alter table public.follows enable row level security;

drop policy if exists "follows_public_read" on public.follows;
create policy "follows_public_read"
  on public.follows
  for select using (true);

drop policy if exists "follows_insert" on public.follows;
create policy "follows_insert"
  on public.follows
  for insert with check (auth.uid() = follower_id);

drop policy if exists "follows_delete" on public.follows;
create policy "follows_delete"
  on public.follows
  for delete using (auth.uid() = follower_id);

-- 2. Ensure bio column exists on profiles
alter table public.profiles add column if not exists bio text;

-- 3. Account Deletion Function for authenticated users
create or replace function public.delete_user_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  -- Delete from auth.users (cascades to profiles, programs, follows, bookmarks)
  delete from auth.users where id = v_uid;
end;
$$;
