-- LiftTrove: User Achievements & Pinned Profile Showcase
-- Stores unlocked badge tiers and pinned showcase slots so any athlete's public profile
-- can display earned badges safely under RLS without exposing private workout logs.

create table if not exists public.user_achievements (
  user_id uuid not null references auth.users (id) on delete cascade,
  badge_id text not null,
  tier text not null check (tier in ('bronze', 'silver', 'gold', 'mythic')),
  progress_value numeric not null default 0,
  is_pinned boolean not null default false,
  unlocked_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);

create index if not exists idx_user_achievements_user_pinned
  on public.user_achievements (user_id, is_pinned)
  where is_pinned = true;

alter table public.user_achievements enable row level security;

drop policy if exists "Achievements are publicly readable" on public.user_achievements;
create policy "Achievements are publicly readable"
  on public.user_achievements
  for select
  using (true);

drop policy if exists "Users can insert own achievements" on public.user_achievements;
create policy "Users can insert own achievements"
  on public.user_achievements
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own achievements" on public.user_achievements;
create policy "Users can update own achievements"
  on public.user_achievements
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own achievements" on public.user_achievements;
create policy "Users can delete own achievements"
  on public.user_achievements
  for delete
  using (auth.uid() = user_id);
