-- Migration 0044: Comprehensive server-side filtering, sorting, and live filter counts for Discovery page.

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
      coalesce((generator_settings->>'duration_weeks')::int, 1) as duration_weeks,
      nullif(trim(coalesce(generator_settings->>'split_type', '')), '') as split_type,
      nullif(trim(coalesce(generator_settings->>'volume_level', '')), '') as volume_level,
      nullif(trim(coalesce(generator_settings->>'session_time_minutes', '')), '')::int as session_minutes
    from public.public_programs_with_stats
  )
  select jsonb_build_object(
    'total', (select count(*)::int from base),
    'goals', coalesce((
      select jsonb_object_agg(k, cnt)
      from (
        select lower(trim(g)) as k, count(distinct id)::int as cnt
        from base, unnest(goal_category) as g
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
             jsonb_array_elements_text(coalesce(b.generator_settings->'equipment', '[]'::jsonb)) as eq
        where trim(eq) <> ''
        group by 1
      ) s
    ), '{}'::jsonb),
    'focusMuscles', coalesce((
      select jsonb_object_agg(k, cnt)
      from (
        select replace(lower(trim(m)), '-', '_') as k, count(distinct b.id)::int as cnt
        from base b,
             jsonb_array_elements_text(coalesce(b.generator_settings->'focus_muscles', '[]'::jsonb)) as m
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
      'supersets', (select count(*)::int from base where coalesce((generator_settings->>'supersets')::boolean, false)),
      'rpe_targets', (select count(*)::int from base where coalesce((generator_settings->>'rpe_targets')::boolean, false)),
      'tempo', (select count(*)::int from base where coalesce((generator_settings->>'tempo')::boolean, false)),
      'amrap_final', (select count(*)::int from base where coalesce((generator_settings->>'amrap_final')::boolean, false)),
      'include_warmup', (select count(*)::int from base where coalesce((generator_settings->>'include_warmup')::boolean, false)),
      'periodized', (select count(*)::int from base where duration_weeks > 1 or coalesce(generator_settings->>'periodization_model', 'linear') in ('block', 'undulating'))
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
  with filtered as (
    select p.*
    from public.public_programs_with_stats p
    where
      (
        coalesce(trim(p_search), '') = ''
        or p.title ilike '%' || trim(p_search) || '%'
        or coalesce(p.description, '') ilike '%' || trim(p_search) || '%'
        or coalesce(p.author_name, '') ilike '%' || trim(p_search) || '%'
        or coalesce(p.author_username, '') ilike '%' || trim(p_search) || '%'
      )
      and (
        p_goals is null
        or cardinality(p_goals) = 0
        or p.goal_category && p_goals
      )
      and (
        p_difficulties is null
        or cardinality(p_difficulties) = 0
        or lower(p.difficulty) = any(p_difficulties)
      )
      and (
        p_durations is null
        or cardinality(p_durations) = 0
        or coalesce((p.generator_settings->>'duration_weeks')::int, 1) = any(p_durations)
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
          from jsonb_array_elements_text(coalesce(p.generator_settings->'equipment', '[]'::jsonb)) as eq
          where replace(lower(trim(eq)), '-', '_') = any(p_equipment)
        )
      )
      and (
        p_focus_muscles is null
        or cardinality(p_focus_muscles) = 0
        or exists (
          select 1
          from jsonb_array_elements_text(coalesce(p.generator_settings->'focus_muscles', '[]'::jsonb)) as m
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
          p.generator_settings ? 'session_time_minutes'
          and (p.generator_settings->>'session_time_minutes')::int > 0
          and (
            case
              when (p.generator_settings->>'session_time_minutes')::int <= 45 then 'short'
              when (p.generator_settings->>'session_time_minutes')::int <= 60 then 'standard'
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
          (not ('supersets' = any(p_features)) or coalesce((p.generator_settings->>'supersets')::boolean, false))
          and (not ('rpe_targets' = any(p_features)) or coalesce((p.generator_settings->>'rpe_targets')::boolean, false))
          and (not ('tempo' = any(p_features)) or coalesce((p.generator_settings->>'tempo')::boolean, false))
          and (not ('amrap_final' = any(p_features)) or coalesce((p.generator_settings->>'amrap_final')::boolean, false))
          and (not ('include_warmup' = any(p_features)) or coalesce((p.generator_settings->>'include_warmup')::boolean, false))
          and (
            not ('periodized' = any(p_features))
            or coalesce((p.generator_settings->>'duration_weeks')::int, 1) > 1
            or coalesce(p.generator_settings->>'periodization_model', 'linear') in ('block', 'undulating')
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

grant execute on function public.get_discovery_filter_options() to anon, authenticated;
grant execute on function public.search_public_programs(
  int, int, text, text[], text[], int[], text[], text[], text[], text[], text[], text[], text[], text[], text[], uuid[], text
) to anon, authenticated;
