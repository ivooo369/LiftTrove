-- LiftTrove: Add movement_category computed column to exercises
-- Maps target_muscles + mechanic + force to 13 categories for template slotting

alter table public.exercises
  add column if not exists movement_category text generated always as (
    case
      -- Push categories (infer force=push from target muscles for pressing movements)
      when 'chest' = any(target_muscles) and mechanic = 'compound' 
           and ('push' = any(string_to_array(coalesce(force, ''), ',')) 
                or 'chest' = any(target_muscles) 
                or 'shoulders' = any(target_muscles)
                or 'triceps' = any(target_muscles)) then 'push_chest'
      when 'shoulders' = any(target_muscles) 
           and ('push' = any(string_to_array(coalesce(force, ''), ',')) 
                or 'shoulders' = any(target_muscles)
                or 'triceps' = any(target_muscles)) then 'push_shoulder'
      when 'triceps' = any(target_muscles) 
           and ('push' = any(string_to_array(coalesce(force, ''), ',')) 
                or 'triceps' = any(target_muscles)) then 'push_triceps'
      -- Pull categories
      when 'back' = any(target_muscles) or 'lats' = any(target_muscles) then 'pull_back'
      when 'biceps' = any(target_muscles) then 'pull_biceps'
      -- Legs categories
      when 'quadriceps' = any(target_muscles) then 'legs_quad'
      when 'hamstrings' = any(target_muscles) then 'legs_hamstring'
      when 'glutes' = any(target_muscles) then 'legs_glutes'
      when 'calves' = any(target_muscles) then 'legs_calves'
      -- Core
      when 'abdominals' = any(target_muscles) then 'core'
      -- Cardio / fallback
      when mechanic = 'cardio' or force is null then 'cardio'
      else 'full_body'
    end
  ) stored;

-- Index for fast category lookups
create index if not exists idx_exercises_movement_category on public.exercises (movement_category);

-- Verify the mapping
-- select movement_category, count(*) from public.exercises group by movement_category order by count desc;