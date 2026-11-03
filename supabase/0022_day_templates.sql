-- LiftTrove: Day templates for generator (split × goal × difficulty)
-- Defines exercise slots per day per category

create table if not exists public.day_templates (
  split_type text not null,
  goal text not null,
  difficulty text not null,
  day_name text not null,
  category text not null,  -- movement_category: push_chest, push_shoulder, push_triceps, pull_back, pull_biceps, legs_quad, legs_hamstring, legs_glutes, legs_calves, core
  exercise_count int not null default 1,
  sets int not null default 3,
  reps text not null default '8-12',
  rest_seconds int not null default 90,
  primary key (split_type, goal, difficulty, day_name, category)
);

-- Enable RLS (public read)
alter table public.day_templates enable row level security;
drop policy if exists "day_templates_public_read" on public.day_templates;
create policy "day_templates_public_read" on public.day_templates
  for select using (true);

-- Seed templates for PPL × Hypertrophy × Intermediate (example)
insert into public.day_templates (split_type, goal, difficulty, day_name, category, exercise_count, sets, reps, rest_seconds) values
  -- PPL Hypertrophy Intermediate (balanced: Push=5, Pull=2, Legs=3 exercises/day)
  ('ppl', 'hypertrophy', 'intermediate', 'Push Day 1', 'push_chest', 2, 3, '8-12', 90),
  ('ppl', 'hypertrophy', 'intermediate', 'Push Day 1', 'push_shoulder', 1, 3, '10-15', 60),
  ('ppl', 'hypertrophy', 'intermediate', 'Push Day 1', 'push_triceps', 2, 3, '12-15', 60),
  ('ppl', 'hypertrophy', 'intermediate', 'Pull Day 1', 'pull_back', 1, 3, '8-12', 90),
  ('ppl', 'hypertrophy', 'intermediate', 'Pull Day 1', 'pull_biceps', 1, 3, '10-15', 60),
  ('ppl', 'hypertrophy', 'intermediate', 'Legs Day 1', 'legs_quad', 1, 3, '8-12', 90),
  ('ppl', 'hypertrophy', 'intermediate', 'Legs Day 1', 'legs_hamstring', 1, 3, '10-15', 60),
  ('ppl', 'hypertrophy', 'intermediate', 'Legs Day 1', 'legs_calves', 1, 3, '12-15', 60),
  -- Push Day 2
  ('ppl', 'hypertrophy', 'intermediate', 'Push Day 2', 'push_chest', 2, 3, '8-12', 90),
  ('ppl', 'hypertrophy', 'intermediate', 'Push Day 2', 'push_shoulder', 1, 3, '10-15', 60),
  ('ppl', 'hypertrophy', 'intermediate', 'Push Day 2', 'push_triceps', 2, 3, '12-15', 60),
  -- Pull Day 2
  ('ppl', 'hypertrophy', 'intermediate', 'Pull Day 2', 'pull_back', 1, 3, '8-12', 90),
  ('ppl', 'hypertrophy', 'intermediate', 'Pull Day 2', 'pull_biceps', 1, 3, '10-15', 60),
  -- Legs Day 2
  ('ppl', 'hypertrophy', 'intermediate', 'Legs Day 2', 'legs_quad', 1, 3, '8-12', 90),
  ('ppl', 'hypertrophy', 'intermediate', 'Legs Day 2', 'legs_hamstring', 1, 3, '10-15', 60),
  ('ppl', 'hypertrophy', 'intermediate', 'Legs Day 2', 'legs_calves', 1, 3, '12-15', 60)
on conflict (split_type, goal, difficulty, day_name, category) do nothing;

-- Bro Split × Hypertrophy × Intermediate
insert into public.day_templates (split_type, goal, difficulty, day_name, category, exercise_count, sets, reps, rest_seconds) values
  ('bro', 'hypertrophy', 'intermediate', 'Chest Day', 'push_chest', 1, 3, '8-12', 90),
  ('bro', 'hypertrophy', 'intermediate', 'Chest Day', 'push_triceps', 1, 3, '10-15', 60),
  ('bro', 'hypertrophy', 'intermediate', 'Back Day', 'pull_back', 2, 3, '8-12', 90),
  ('bro', 'hypertrophy', 'intermediate', 'Back Day', 'pull_biceps', 1, 3, '10-15', 60),
  ('bro', 'hypertrophy', 'intermediate', 'Shoulder Day', 'push_shoulder', 1, 3, '8-12', 90),
  ('bro', 'hypertrophy', 'intermediate', 'Shoulder Day', 'push_triceps', 1, 3, '10-15', 60),
  ('bro', 'hypertrophy', 'intermediate', 'Leg Day', 'legs_quad', 2, 3, '8-12', 90),
  ('bro', 'hypertrophy', 'intermediate', 'Leg Day', 'legs_hamstring', 1, 3, '10-15', 60),
  ('bro', 'hypertrophy', 'intermediate', 'Leg Day', 'legs_glutes', 1, 3, '10-15', 60),
  ('bro', 'hypertrophy', 'intermediate', 'Leg Day', 'legs_calves', 1, 3, '12-15', 60),
  ('bro', 'hypertrophy', 'intermediate', 'Arm Day', 'push_triceps', 1, 3, '10-15', 60),
  ('bro', 'hypertrophy', 'intermediate', 'Arm Day', 'pull_biceps', 1, 3, '10-15', 60),

-- Bro Split × Strength × Intermediate
  ('bro', 'strength', 'intermediate', 'Chest Day', 'push_chest', 1, 5, '3-5', 180),
  ('bro', 'strength', 'intermediate', 'Chest Day', 'push_triceps', 1, 5, '3-5', 180),
  ('bro', 'strength', 'intermediate', 'Back Day', 'pull_back', 2, 5, '3-5', 180),
  ('bro', 'strength', 'intermediate', 'Back Day', 'pull_biceps', 1, 5, '3-5', 180),
  ('bro', 'strength', 'intermediate', 'Shoulder Day', 'push_shoulder', 1, 5, '3-5', 180),
  ('bro', 'strength', 'intermediate', 'Shoulder Day', 'push_triceps', 1, 5, '3-5', 180),
  ('bro', 'strength', 'intermediate', 'Leg Day', 'legs_quad', 2, 5, '3-5', 180),
  ('bro', 'strength', 'intermediate', 'Leg Day', 'legs_hamstring', 1, 5, '3-5', 180),
  ('bro', 'strength', 'intermediate', 'Leg Day', 'legs_glutes', 1, 5, '3-5', 180),
  ('bro', 'strength', 'intermediate', 'Leg Day', 'legs_calves', 1, 5, '3-5', 180),
  ('bro', 'strength', 'intermediate', 'Arm Day', 'push_triceps', 1, 5, '3-5', 180),
  ('bro', 'strength', 'intermediate', 'Arm Day', 'pull_biceps', 1, 5, '3-5', 180),

-- Bro Split × Fat-Loss × Intermediate
  ('bro', 'fat-loss', 'intermediate', 'Chest Day', 'push_chest', 1, 3, '12-15', 60),
  ('bro', 'fat-loss', 'intermediate', 'Chest Day', 'push_triceps', 1, 3, '12-15', 60),
  ('bro', 'fat-loss', 'intermediate', 'Back Day', 'pull_back', 2, 3, '12-15', 60),
  ('bro', 'fat-loss', 'intermediate', 'Back Day', 'pull_biceps', 1, 3, '12-15', 60),
  ('bro', 'fat-loss', 'intermediate', 'Shoulder Day', 'push_shoulder', 1, 3, '12-15', 60),
  ('bro', 'fat-loss', 'intermediate', 'Shoulder Day', 'push_triceps', 1, 3, '12-15', 60),
  ('bro', 'fat-loss', 'intermediate', 'Leg Day', 'legs_quad', 2, 3, '12-15', 60),
  ('bro', 'fat-loss', 'intermediate', 'Leg Day', 'legs_hamstring', 1, 3, '12-15', 60),
  ('bro', 'fat-loss', 'intermediate', 'Leg Day', 'legs_glutes', 1, 3, '12-15', 60),
  ('bro', 'fat-loss', 'intermediate', 'Leg Day', 'legs_calves', 1, 3, '15-20', 60),
  ('bro', 'fat-loss', 'intermediate', 'Arm Day', 'push_triceps', 1, 3, '12-15', 60),
  ('bro', 'fat-loss', 'intermediate', 'Arm Day', 'pull_biceps', 1, 3, '12-15', 60),

-- Bro Split × General-Fitness × Intermediate
  ('bro', 'general-fitness', 'intermediate', 'Chest Day', 'push_chest', 1, 3, '10-12', 90),
  ('bro', 'general-fitness', 'intermediate', 'Chest Day', 'push_triceps', 1, 3, '10-12', 90),
  ('bro', 'general-fitness', 'intermediate', 'Back Day', 'pull_back', 2, 3, '10-12', 90),
  ('bro', 'general-fitness', 'intermediate', 'Back Day', 'pull_biceps', 1, 3, '10-12', 90),
  ('bro', 'general-fitness', 'intermediate', 'Shoulder Day', 'push_shoulder', 1, 3, '10-12', 90),
  ('bro', 'general-fitness', 'intermediate', 'Shoulder Day', 'push_triceps', 1, 3, '10-12', 90),
  ('bro', 'general-fitness', 'intermediate', 'Leg Day', 'legs_quad', 2, 3, '10-12', 90),
  ('bro', 'general-fitness', 'intermediate', 'Leg Day', 'legs_hamstring', 1, 3, '10-12', 90),
  ('bro', 'general-fitness', 'intermediate', 'Leg Day', 'legs_glutes', 1, 3, '10-12', 90),
  ('bro', 'general-fitness', 'intermediate', 'Leg Day', 'legs_calves', 1, 3, '12-15', 90),
  ('bro', 'general-fitness', 'intermediate', 'Arm Day', 'push_triceps', 1, 3, '10-12', 90),
  ('bro', 'general-fitness', 'intermediate', 'Arm Day', 'pull_biceps', 1, 3, '10-12', 90)
on conflict (split_type, goal, difficulty, day_name, category) do nothing;