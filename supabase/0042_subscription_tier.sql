-- Migration 0042: Add subscription_tier to profiles, protect against self-upgrade, and expose author_tier on public_programs_with_stats

alter table public.profiles
  add column if not exists subscription_tier text not null default 'free';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_subscription_tier_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_subscription_tier_check
      check (subscription_tier in ('free', 'pro'));
  end if;
end $$;

-- Prevent anonymous or authenticated clients from self-promoting subscription_tier directly via PostgREST.
-- Only service_role / postgres / billing webhooks can grant or change subscription_tier.
create or replace function public.protect_profile_subscription_tier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.subscription_tier := 'free';
    elsif tg_op = 'UPDATE' and new.subscription_tier is distinct from old.subscription_tier then
      raise exception 'subscription_tier is server-managed' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_subscription_tier on public.profiles;
create trigger trg_protect_profile_subscription_tier
  before insert or update on public.profiles
  for each row execute function public.protect_profile_subscription_tier();

-- Expose author_tier at the end of public_programs_with_stats so program cards show Pro badges only for Pro creators.
create or replace view public.public_programs_with_stats as
select
  wp.id,
  wp.title,
  wp.description,
  wp.cover_color,
  wp.difficulty,
  wp.goal_category,
  wp.author_id,
  wp.is_public,
  wp.clone_count,
  wp.created_at,
  wp.updated_at,
  wp.generator_settings,
  wp.tags,
  wp.schedule_days,
  coalesce(nullif(trim(both from pr.username), ''), nullif(trim(both from pr.full_name), ''), 'Athlete') as author_name,
  pr.username as author_username,
  pr.avatar_url as author_avatar,
  count(distinct wd.id) as day_count,
  count(distinct we.id) as exercise_count,
  count(distinct b.id) as bookmark_count,
  pr.subscription_tier as author_tier
from public.workout_programs wp
left join public.profiles pr on pr.id = wp.author_id
left join public.workout_days wd on wd.program_id = wp.id
left join public.workout_exercises we on we.day_id = wd.id
left join public.bookmarks b on b.program_id = wp.id
where wp.is_public = true
group by wp.id, pr.username, pr.full_name, pr.avatar_url, pr.subscription_tier;
