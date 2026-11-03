-- LiftTrove: helper views for the discovery and profile pages
-- These views join program data with author profile info and aggregate counts,
-- so the client only needs one query instead of multiple.

drop view if exists public.public_programs_with_stats;
drop view if exists public.program_cards;

create view public.program_cards with (security_invoker = on) as
select
  p.id,
  p.title,
  p.description,
  p.cover_color,
  p.difficulty,
  p.goal_category,
  p.author_id,
  u.raw_user_meta_data->>'full_name' as author_name,
  u.raw_user_meta_data->>'avatar_url' as author_avatar,
  p.is_public,
  p.clone_count,
  p.created_at,
  p.updated_at,
  (
    select count(*) from public.workout_days d
    where d.program_id = p.id
  ) as day_count,
  (
    select count(*) from public.workout_exercises we
    join public.workout_days d on d.id = we.day_id
    where d.program_id = p.id
  ) as exercise_count
from public.workout_programs p
join auth.users u on u.id = p.author_id;

create view public.public_programs_with_stats with (security_invoker = on) as
select
  pc.*,
  (
    select count(*) from public.bookmarks b
    where b.program_id = pc.id
  ) as bookmark_count
from public.program_cards pc
where pc.is_public = true;