-- Migration 0038: Align database schema & existing records structurally with RepDB v3
-- 1. Align workout_programs.difficulty from legacy 'expert' -> RepDB 'advanced'
-- 2. Align workout_programs.generator_settings->>'difficulty' from 'expert' -> 'advanced'
-- 3. Align day_templates.difficulty from 'expert' -> 'advanced'
-- 4. Rename workout_logs.sets[].target_muscles -> primary_muscles in stored JSONB logs

alter table public.workout_programs
  drop constraint if exists workout_programs_difficulty_check;

update public.workout_programs
set difficulty = 'advanced'
where difficulty = 'expert';

update public.workout_programs
set generator_settings = jsonb_set(generator_settings, '{difficulty}', '"advanced"', false)
where generator_settings is not null
  and generator_settings ? 'difficulty'
  and generator_settings->>'difficulty' = 'expert';

alter table public.workout_programs
  add constraint workout_programs_difficulty_check
  check (difficulty in ('beginner', 'intermediate', 'advanced'));

update public.day_templates
set difficulty = 'advanced'
where difficulty = 'expert';

update public.workout_logs
set sets = (
  select jsonb_agg(
    case
      when elem ? 'target_muscles' then
        (elem - 'target_muscles') || jsonb_build_object(
          'primary_muscles',
          coalesce(elem->'primary_muscles', elem->'target_muscles')
        )
      else elem
    end
  )
  from jsonb_array_elements(sets) as elem
)
where jsonb_typeof(sets) = 'array'
  and sets::text like '%target_muscles%';
