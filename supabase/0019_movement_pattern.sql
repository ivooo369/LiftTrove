-- LiftTrove: Add movement_pattern column to exercises for injury exclusion

alter table public.exercises
  add column if not exists movement_pattern text;

-- Common patterns
update public.exercises
set movement_pattern = case
  -- Deadlift pattern
  when name ilike '%deadlift%' or name ilike '%rdl%' or name ilike '%romanian deadlift%' then 'deadlift'
  -- Deep squat pattern (below parallel)
  when name ilike '%deep squat%' or name ilike '%atg squat%' or name ilike '%ass to grass%' then 'deep_squat'
  -- Overhead press pattern
  when name ilike '%overhead press%' or name ilike '%military press%' or name ilike '%strict press%' or name ilike '%push press%' then 'overhead_press'
  -- Weighted pull-up pattern
  when name ilike '%weighted pull%' or name ilike '%weighted chin%' then 'weighted_pullup'
  else null
end
where movement_pattern is null;

-- Index for exclusion queries
create index if not exists idx_exercises_movement_pattern on public.exercises (movement_pattern);