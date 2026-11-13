-- LiftTrove: Fix Program Author Username and Profile Pictures
-- 1. Sync any existing avatars and usernames from auth.users to public.profiles
update public.profiles p
set avatar_url = u.raw_user_meta_data->>'avatar_url'
from auth.users u
where p.id = u.id
  and (p.avatar_url is null or p.avatar_url = '')
  and u.raw_user_meta_data->>'avatar_url' is not null
  and u.raw_user_meta_data->>'avatar_url' != '';

update public.profiles p
set username = u.raw_user_meta_data->>'username'
from auth.users u
where p.id = u.id
  and (p.username is null or p.username = '')
  and u.raw_user_meta_data->>'username' is not null
  and u.raw_user_meta_data->>'username' != '';

-- 2. Trigger function to keep public.profiles synchronized whenever auth.users is updated
create or replace function public.handle_user_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set
    username = coalesce(nullif(trim(new.raw_user_meta_data->>'username'), ''), username),
    full_name = coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), full_name),
    avatar_url = coalesce(nullif(trim(new.raw_user_meta_data->>'avatar_url'), ''), avatar_url),
    updated_at = now()
  where id = new.id;
  return new;
end;
$$;

drop trigger if exists on_auth_user_updated on auth.users;
create trigger on_auth_user_updated
  after update on auth.users
  for each row execute function public.handle_user_update();

-- 3. Update public_programs_with_stats view to prioritize username over full_name and expose author_username
drop view if exists public.public_programs_with_stats;

create view public.public_programs_with_stats
with (security_invoker = true) as
select
  wp.*,
  coalesce(
    nullif(trim(pr.username), ''),
    nullif(trim(pr.full_name), ''),
    'Athlete'
  ) as author_name,
  pr.username as author_username,
  pr.avatar_url as author_avatar,
  count(distinct wd.id) as day_count,
  count(distinct we.id) as exercise_count,
  count(distinct b.id) as bookmark_count
from public.workout_programs wp
left join public.profiles pr on pr.id = wp.author_id
left join public.workout_days wd on wd.program_id = wp.id
left join public.workout_exercises we on we.day_id = wd.id
left join public.bookmarks b on b.program_id = wp.id
where wp.is_public = true
group by wp.id, pr.username, pr.full_name, pr.avatar_url;
