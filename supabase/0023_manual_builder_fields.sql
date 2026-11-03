-- LiftTrove: Manual Builder fields
-- Adds day_notes to workout_days, and tags/schedule_days to workout_programs

-- Add day_notes column to workout_days
alter table public.workout_days
add column if not exists day_notes text;

-- Add tags and schedule_days columns to workout_programs
alter table public.workout_programs
add column if not exists tags text[] default '{}',
add column if not exists schedule_days text[] default '{}';

-- Update the public_programs_with_stats view to include new columns
drop view if exists public.public_programs_with_stats;

create view public.public_programs_with_stats as
select
  wp.*,
  u.raw_user_meta_data->>'full_name' as author_name,
  u.raw_user_meta_data->>'avatar_url' as author_avatar,
  count(distinct wd.id) as day_count,
  count(distinct we.id) as exercise_count,
  count(distinct b.id) as bookmark_count
from public.workout_programs wp
left join auth.users u on u.id = wp.author_id
left join public.workout_days wd on wd.program_id = wp.id
left join public.workout_exercises we on we.day_id = wd.id
left join public.bookmarks b on b.program_id = wp.id
where wp.is_public = true
group by wp.id, u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'avatar_url';

-- RLS policies for new columns (inherited from table policies)