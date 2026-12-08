-- Migration 0046: Pass 2 security, lifetime tier, RLS invoker view, safe JSONB discovery filters, and clone count RPC

-- 1. Allow 'lifetime' alongside 'free' and 'pro' in profiles.subscription_tier
do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'profiles_subscription_tier_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      drop constraint profiles_subscription_tier_check;
  end if;

  alter table public.profiles
    add constraint profiles_subscription_tier_check
    check (subscription_tier in ('free', 'pro', 'lifetime'));
end $$;

-- 2. Restore security_invoker = true on public_programs_with_stats while preserving author_tier
create or replace view public.public_programs_with_stats
with (security_invoker = true) as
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

-- 3. Update AI quota RPCs so both 'pro' and 'lifetime' tiers receive Pro treatment
create or replace function public.reserve_ai_quota(
  p_user_uuid uuid,
  p_action text default 'unknown'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tier text;
  v_is_pro boolean;
  v_credits int;
  v_reset_at timestamptz;
  v_now timestamptz := now();

  v_min_limit int;
  v_hour_limit int;
  v_day_limit int;

  v_min_count int;
  v_hour_count int;
  v_day_count int;
  v_min_oldest timestamptz;
  v_hour_oldest timestamptz;
  v_day_oldest timestamptz;

  v_retry_seconds int;
  v_window_reset timestamptz;
  v_event_id bigint;
begin
  if current_user in ('authenticated', 'anon')
     and (auth.uid() is null or auth.uid() <> p_user_uuid) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  select subscription_tier, ai_credits_remaining, ai_credits_reset_at
  into v_tier, v_credits, v_reset_at
  from public.profiles
  where id = p_user_uuid
  for update;

  if not found then
    return jsonb_build_object('allowed', false, 'error', 'Profile not found');
  end if;

  v_is_pro := (v_tier in ('pro', 'lifetime'));

  if v_is_pro then
    v_min_limit := 20;
    v_hour_limit := 120;
    v_day_limit := 300;
  else
    v_min_limit := 10;
    v_hour_limit := 60;
    v_day_limit := 100;
  end if;

  delete from public.ai_request_events
  where user_id = p_user_uuid
    and created_at < v_now - interval '24 hours';

  select
    count(*) filter (where created_at >= v_now - interval '1 minute')::int,
    min(created_at) filter (where created_at >= v_now - interval '1 minute'),
    count(*) filter (where created_at >= v_now - interval '1 hour')::int,
    min(created_at) filter (where created_at >= v_now - interval '1 hour'),
    count(*)::int,
    min(created_at)
  into
    v_min_count, v_min_oldest,
    v_hour_count, v_hour_oldest,
    v_day_count, v_day_oldest
  from public.ai_request_events
  where user_id = p_user_uuid
    and created_at >= v_now - interval '24 hours';

  if v_min_count >= v_min_limit then
    v_window_reset := v_min_oldest + interval '1 minute';
    v_retry_seconds := greatest(1, ceil(extract(epoch from (v_window_reset - v_now)))::int);
    return jsonb_build_object(
      'allowed', false,
      'error', 'RATE_LIMITED',
      'window', 'minute',
      'limit', v_min_limit,
      'retry_after_seconds', v_retry_seconds,
      'reset_at', v_window_reset,
      'is_pro', v_is_pro
    );
  end if;

  if v_hour_count >= v_hour_limit then
    v_window_reset := v_hour_oldest + interval '1 hour';
    v_retry_seconds := greatest(1, ceil(extract(epoch from (v_window_reset - v_now)))::int);
    return jsonb_build_object(
      'allowed', false,
      'error', 'RATE_LIMITED',
      'window', 'hour',
      'limit', v_hour_limit,
      'retry_after_seconds', v_retry_seconds,
      'reset_at', v_window_reset,
      'is_pro', v_is_pro
    );
  end if;

  if v_day_count >= v_day_limit then
    v_window_reset := v_day_oldest + interval '24 hours';
    v_retry_seconds := greatest(1, ceil(extract(epoch from (v_window_reset - v_now)))::int);
    return jsonb_build_object(
      'allowed', false,
      'error', 'RATE_LIMITED',
      'window', 'day',
      'limit', v_day_limit,
      'retry_after_seconds', v_retry_seconds,
      'reset_at', v_window_reset,
      'is_pro', v_is_pro
    );
  end if;

  if not v_is_pro then
    if v_credits < 5 and v_now >= v_reset_at then
      v_credits := least(5, v_credits + floor(extract(epoch from (v_now - v_reset_at)) / 86400)::int + 1);
      v_reset_at := v_now + interval '1 day';
    elsif v_credits >= 5 then
      v_reset_at := v_now + interval '1 day';
    end if;

    if v_credits <= 0 then
      return jsonb_build_object(
        'allowed', false,
        'error', 'OUT_OF_CREDITS',
        'remaining', 0,
        'reset_at', v_reset_at,
        'is_pro', false
      );
    end if;

    v_credits := v_credits - 1;
    update public.profiles
    set ai_credits_remaining = v_credits,
        ai_credits_reset_at = v_reset_at
    where id = p_user_uuid;
  end if;

  insert into public.ai_request_events (user_id, action, created_at)
  values (p_user_uuid, coalesce(nullif(trim(p_action), ''), 'unknown'), v_now)
  returning id into v_event_id;

  return jsonb_build_object(
    'allowed', true,
    'is_pro', v_is_pro,
    'subscription_tier', coalesce(v_tier, 'free'),
    'event_id', v_event_id,
    'credits_remaining', case when v_is_pro then null else v_credits end,
    'reset_at', case when v_is_pro then null else v_reset_at end,
    'limits', jsonb_build_object(
      'minute', jsonb_build_object('limit', v_min_limit, 'remaining', greatest(0, v_min_limit - (v_min_count + 1))),
      'hour', jsonb_build_object('limit', v_hour_limit, 'remaining', greatest(0, v_hour_limit - (v_hour_count + 1))),
      'day', jsonb_build_object('limit', v_day_limit, 'remaining', greatest(0, v_day_limit - (v_day_count + 1)))
    )
  );
end;
$$;

create or replace function public.refund_ai_quota(
  p_user_uuid uuid,
  p_event_id bigint default null,
  p_refund_credit boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_credits int;
begin
  if current_user in ('authenticated', 'anon') then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  if p_event_id is not null then
    delete from public.ai_request_events
    where id = p_event_id
      and user_id = p_user_uuid;
  end if;

  if p_refund_credit then
    update public.profiles
    set ai_credits_remaining = least(5, ai_credits_remaining + 1)
    where id = p_user_uuid
      and subscription_tier not in ('pro', 'lifetime')
    returning ai_credits_remaining into v_credits;
  end if;

  return jsonb_build_object(
    'refunded', true,
    'credits_remaining', v_credits
  );
end;
$$;

-- 4. Guarded Discovery filter options & case-insensitive goal search
create or replace function public.get_discovery_filter_options()
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  with base as (
    select
      id,
      difficulty,
      goal_category,
      day_count,
      exercise_count,
      author_tier,
      generator_settings,
      case
        when trim(coalesce(generator_settings->>'duration_weeks', '')) ~ '^\d+$'
          then (trim(generator_settings->>'duration_weeks'))::int
        else 1
      end as duration_weeks,
      nullif(trim(coalesce(generator_settings->>'split_type', '')), '') as split_type,
      nullif(trim(coalesce(generator_settings->>'volume_level', '')), '') as volume_level,
      case
        when trim(coalesce(generator_settings->>'session_time_minutes', '')) ~ '^\d+$'
          then (trim(generator_settings->>'session_time_minutes'))::int
        else null
      end as session_minutes
    from public.public_programs_with_stats
  )
  select jsonb_build_object(
    'total', (select count(*)::int from base),
    'goals', coalesce((
      select jsonb_object_agg(k, cnt)
      from (
        select lower(trim(g)) as k, count(distinct id)::int as cnt
        from base, unnest(coalesce(goal_category, '{}'::text[])) as g
        where trim(g) <> ''
        group by 1
      ) s
    ), '{}'::jsonb),
    'difficulty', coalesce((
      select jsonb_object_agg(k, cnt)
      from (
        select lower(difficulty) as k, count(*)::int as cnt
        from base
        where difficulty is not null
        group by 1
      ) s
    ), '{}'::jsonb),
    'durations', coalesce((
      select jsonb_object_agg(k::text, cnt)
      from (
        select duration_weeks as k, count(*)::int as cnt
        from base
        group by 1
      ) s
    ), '{}'::jsonb),
    'daysBucket', coalesce((
      select jsonb_object_agg(k, cnt)
      from (
        select
          case
            when day_count <= 2 then '1-2'
            when day_count = 3 then '3'
            when day_count = 4 then '4'
            when day_count = 5 then '5'
            else '6+'
          end as k,
          count(*)::int as cnt
        from base
        where day_count > 0
        group by 1
      ) s
    ), '{}'::jsonb),
    'splitType', coalesce((
      select jsonb_object_agg(k, cnt)
      from (
        select lower(split_type) as k, count(*)::int as cnt
        from base
        where split_type is not null
        group by 1
      ) s
    ), '{}'::jsonb),
    'equipment', coalesce((
      select jsonb_object_agg(k, cnt)
      from (
        select replace(lower(trim(eq)), '-', '_') as k, count(distinct b.id)::int as cnt
        from base b,
             jsonb_array_elements_text(
               case
                 when jsonb_typeof(b.generator_settings->'equipment') = 'array' then b.generator_settings->'equipment'
                 else '[]'::jsonb
               end
             ) as eq
        where trim(eq) <> ''
        group by 1
      ) s
    ), '{}'::jsonb),
    'focusMuscles', coalesce((
      select jsonb_object_agg(k, cnt)
      from (
        select replace(lower(trim(m)), '-', '_') as k, count(distinct b.id)::int as cnt
        from base b,
             jsonb_array_elements_text(
               case
                 when jsonb_typeof(b.generator_settings->'focus_muscles') = 'array' then b.generator_settings->'focus_muscles'
                 else '[]'::jsonb
               end
             ) as m
        where trim(m) <> ''
        group by 1
      ) s
    ), '{}'::jsonb),
    'volumeLevel', coalesce((
      select jsonb_object_agg(k, cnt)
      from (
        select lower(volume_level) as k, count(*)::int as cnt
        from base
        where volume_level is not null
        group by 1
      ) s
    ), '{}'::jsonb),
    'sessionLength', coalesce((
      select jsonb_object_agg(k, cnt)
      from (
        select
          case
            when session_minutes <= 45 then 'short'
            when session_minutes <= 60 then 'standard'
            else 'long'
          end as k,
          count(*)::int as cnt
        from base
        where session_minutes is not null and session_minutes > 0
        group by 1
      ) s
    ), '{}'::jsonb),
    'exerciseVolume', coalesce((
      select jsonb_object_agg(k, cnt)
      from (
        select
          case
            when exercise_count < 15 then 'compact'
            when exercise_count <= 30 then 'standard'
            else 'high'
          end as k,
          count(*)::int as cnt
        from base
        group by 1
      ) s
    ), '{}'::jsonb),
    'features', jsonb_build_object(
      'supersets', (select count(*)::int from base where lower(coalesce(generator_settings->>'supersets', '')) = 'true'),
      'rpe_targets', (select count(*)::int from base where lower(coalesce(generator_settings->>'rpe_targets', '')) = 'true'),
      'tempo', (select count(*)::int from base where lower(coalesce(generator_settings->>'tempo', '')) = 'true'),
      'amrap_final', (select count(*)::int from base where lower(coalesce(generator_settings->>'amrap_final', '')) = 'true'),
      'include_warmup', (select count(*)::int from base where lower(coalesce(generator_settings->>'include_warmup', '')) = 'true'),
      'periodized', (select count(*)::int from base where duration_weeks > 1 or lower(coalesce(generator_settings->>'periodization_model', 'linear')) in ('block', 'undulating'))
    ),
    'creatorTier', coalesce((
      select jsonb_object_agg(k, cnt)
      from (
        select coalesce(nullif(lower(author_tier), ''), 'free') as k, count(*)::int as cnt
        from base
        group by 1
      ) s
    ), '{}'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

create or replace function public.search_public_programs(
  p_page int default 1,
  p_page_size int default 12,
  p_search text default '',
  p_goals text[] default null,
  p_difficulties text[] default null,
  p_durations int[] default null,
  p_days_buckets text[] default null,
  p_split_types text[] default null,
  p_equipment text[] default null,
  p_focus_muscles text[] default null,
  p_volume_levels text[] default null,
  p_session_lengths text[] default null,
  p_exercise_volumes text[] default null,
  p_features text[] default null,
  p_creator_tiers text[] default null,
  p_author_ids uuid[] default null,
  p_sort_by text default 'newest'
)
returns table (
  id uuid,
  title text,
  description text,
  cover_color text,
  difficulty text,
  goal_category text[],
  author_id uuid,
  is_public boolean,
  clone_count integer,
  created_at timestamptz,
  updated_at timestamptz,
  generator_settings jsonb,
  tags text[],
  schedule_days text[],
  author_name text,
  author_username text,
  author_avatar text,
  day_count bigint,
  exercise_count bigint,
  bookmark_count bigint,
  author_tier text,
  total_count bigint
)
language sql
stable
set search_path = ''
as $$
  with params as (
    select
      replace(replace(replace(trim(coalesce(p_search, '')), '\', '\\'), '%', '\%'), '_', '\_') as clean_search
  ),
  filtered as (
    select p.*
    from public.public_programs_with_stats p
    cross join params
    where
      (
        params.clean_search = ''
        or p.title ilike '%' || params.clean_search || '%' escape '\'
        or coalesce(p.description, '') ilike '%' || params.clean_search || '%' escape '\'
        or coalesce(p.author_name, '') ilike '%' || params.clean_search || '%' escape '\'
        or coalesce(p.author_username, '') ilike '%' || params.clean_search || '%' escape '\'
      )
      and (
        p_goals is null
        or cardinality(p_goals) = 0
        or exists (
          select 1
          from unnest(coalesce(p.goal_category, '{}'::text[])) as g
          where lower(trim(g)) = any(p_goals)
        )
      )
      and (
        p_difficulties is null
        or cardinality(p_difficulties) = 0
        or lower(p.difficulty) = any(p_difficulties)
      )
      and (
        p_durations is null
        or cardinality(p_durations) = 0
        or (
          case
            when trim(coalesce(p.generator_settings->>'duration_weeks', '')) ~ '^\d+$'
              then (trim(p.generator_settings->>'duration_weeks'))::int
            else 1
          end
        ) = any(p_durations)
      )
      and (
        p_days_buckets is null
        or cardinality(p_days_buckets) = 0
        or (
          case
            when p.day_count <= 2 then '1-2'
            when p.day_count = 3 then '3'
            when p.day_count = 4 then '4'
            when p.day_count = 5 then '5'
            else '6+'
          end
        ) = any(p_days_buckets)
      )
      and (
        p_split_types is null
        or cardinality(p_split_types) = 0
        or lower(coalesce(p.generator_settings->>'split_type', '')) = any(p_split_types)
      )
      and (
        p_equipment is null
        or cardinality(p_equipment) = 0
        or exists (
          select 1
          from jsonb_array_elements_text(
            case
              when jsonb_typeof(p.generator_settings->'equipment') = 'array' then p.generator_settings->'equipment'
              else '[]'::jsonb
            end
          ) as eq
          where replace(lower(trim(eq)), '-', '_') = any(p_equipment)
        )
      )
      and (
        p_focus_muscles is null
        or cardinality(p_focus_muscles) = 0
        or exists (
          select 1
          from jsonb_array_elements_text(
            case
              when jsonb_typeof(p.generator_settings->'focus_muscles') = 'array' then p.generator_settings->'focus_muscles'
              else '[]'::jsonb
            end
          ) as m
          where replace(lower(trim(m)), '-', '_') = any(p_focus_muscles)
        )
      )
      and (
        p_volume_levels is null
        or cardinality(p_volume_levels) = 0
        or lower(coalesce(p.generator_settings->>'volume_level', '')) = any(p_volume_levels)
      )
      and (
        p_session_lengths is null
        or cardinality(p_session_lengths) = 0
        or (
          trim(coalesce(p.generator_settings->>'session_time_minutes', '')) ~ '^\d+$'
          and (trim(p.generator_settings->>'session_time_minutes'))::int > 0
          and (
            case
              when (trim(p.generator_settings->>'session_time_minutes'))::int <= 45 then 'short'
              when (trim(p.generator_settings->>'session_time_minutes'))::int <= 60 then 'standard'
              else 'long'
            end
          ) = any(p_session_lengths)
        )
      )
      and (
        p_exercise_volumes is null
        or cardinality(p_exercise_volumes) = 0
        or (
          case
            when p.exercise_count < 15 then 'compact'
            when p.exercise_count <= 30 then 'standard'
            else 'high'
          end
        ) = any(p_exercise_volumes)
      )
      and (
        p_features is null
        or cardinality(p_features) = 0
        or (
          (not ('supersets' = any(p_features)) or lower(coalesce(p.generator_settings->>'supersets', '')) = 'true')
          and (not ('rpe_targets' = any(p_features)) or lower(coalesce(p.generator_settings->>'rpe_targets', '')) = 'true')
          and (not ('tempo' = any(p_features)) or lower(coalesce(p.generator_settings->>'tempo', '')) = 'true')
          and (not ('amrap_final' = any(p_features)) or lower(coalesce(p.generator_settings->>'amrap_final', '')) = 'true')
          and (not ('include_warmup' = any(p_features)) or lower(coalesce(p.generator_settings->>'include_warmup', '')) = 'true')
          and (
            not ('periodized' = any(p_features))
            or (
              case
                when trim(coalesce(p.generator_settings->>'duration_weeks', '')) ~ '^\d+$'
                  then (trim(p.generator_settings->>'duration_weeks'))::int
                else 1
              end
            ) > 1
            or lower(coalesce(p.generator_settings->>'periodization_model', 'linear')) in ('block', 'undulating')
          )
        )
      )
      and (
        p_creator_tiers is null
        or cardinality(p_creator_tiers) = 0
        or coalesce(nullif(lower(p.author_tier), ''), 'free') = any(p_creator_tiers)
      )
      and (
        p_author_ids is null
        or p.author_id = any(p_author_ids)
      )
  )
  select
    f.id,
    f.title,
    f.description,
    f.cover_color,
    f.difficulty,
    f.goal_category,
    f.author_id,
    f.is_public,
    f.clone_count,
    f.created_at,
    f.updated_at,
    f.generator_settings,
    f.tags,
    f.schedule_days,
    f.author_name,
    f.author_username,
    f.author_avatar,
    f.day_count,
    f.exercise_count,
    f.bookmark_count,
    f.author_tier,
    count(*) over() as total_count
  from filtered f
  order by
    case when p_sort_by = 'most_cloned' then f.clone_count end desc nulls last,
    case when p_sort_by = 'most_cloned' then f.bookmark_count end desc nulls last,
    case when p_sort_by = 'most_bookmarked' then f.bookmark_count end desc nulls last,
    case when p_sort_by = 'most_bookmarked' then f.clone_count end desc nulls last,
    case when p_sort_by = 'oldest' then f.created_at end asc nulls last,
    case when p_sort_by = 'recently_updated' then f.updated_at end desc nulls last,
    case when p_sort_by = 'title_asc' then lower(f.title) end asc nulls last,
    case when p_sort_by = 'title_desc' then lower(f.title) end desc nulls last,
    case when p_sort_by = 'days_desc' then f.day_count end desc nulls last,
    case when p_sort_by = 'days_asc' then f.day_count end asc nulls last,
    case when p_sort_by = 'exercises_desc' then f.exercise_count end desc nulls last,
    f.created_at desc,
    f.id desc
  limit greatest(1, coalesce(p_page_size, 12))
  offset (greatest(1, coalesce(p_page, 1)) - 1) * greatest(1, coalesce(p_page_size, 12));
$$;

-- 5. Security-definer RPC so authenticated users cloning a public program increment clone_count cleanly under RLS
create or replace function public.increment_program_clone_count(p_program_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  update public.workout_programs
  set clone_count = coalesce(clone_count, 0) + 1
  where id = p_program_id
    and (is_public = true or author_id = auth.uid());
end;
$$;

revoke all on function public.increment_program_clone_count(uuid) from public, anon;
grant execute on function public.increment_program_clone_count(uuid) to authenticated;
grant execute on function public.get_discovery_filter_options() to anon, authenticated;
grant execute on function public.search_public_programs(
  int, int, text, text[], text[], int[], text[], text[], text[], text[], text[], text[], text[], text[], text[], uuid[], text
) to anon, authenticated;
