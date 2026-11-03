-- LiftTrove: Seed 20 Discovery Workout Programs + Fix Views

-- 1. FIX THE PUBLIC_PROGRAMS_WITH_STATS VIEW
drop view if exists public.public_programs_with_stats;

create view public.public_programs_with_stats as
select
  wp.*,
  coalesce(pr.full_name, pr.username, 'Athlete') as author_name,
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
group by wp.id, pr.full_name, pr.username, pr.avatar_url;

-- 2. INSERT 20 DISCOVERY WORKOUT PROGRAMS WITH DAYS & EXERCISES
do $$
declare
  v_author_id uuid;
  v_prog_id uuid;
  v_day_id uuid;
begin
  -- Resolve existing author from profiles or auth.users
  select id into v_author_id from public.profiles order by created_at asc limit 1;
  if v_author_id is null then
    select id into v_author_id from auth.users limit 1;
  end if;
  if v_author_id is null then
    v_author_id := '328ade73-751b-4ea6-957b-f8c1101b2a96'::uuid;
  end if;

  -- Clear existing seed program IDs
  delete from public.workout_programs where id in (
    'a0000001-0000-0000-0000-000000000001'::uuid,
    'a0000001-0000-0000-0000-000000000002'::uuid,
    'a0000001-0000-0000-0000-000000000003'::uuid,
    'a0000001-0000-0000-0000-000000000004'::uuid,
    'a0000001-0000-0000-0000-000000000005'::uuid,
    'a0000001-0000-0000-0000-000000000006'::uuid,
    'a0000001-0000-0000-0000-000000000007'::uuid,
    'a0000001-0000-0000-0000-000000000008'::uuid,
    'a0000001-0000-0000-0000-000000000009'::uuid,
    'a0000001-0000-0000-0000-000000000010'::uuid,
    'a0000001-0000-0000-0000-000000000011'::uuid,
    'a0000001-0000-0000-0000-000000000012'::uuid,
    'a0000001-0000-0000-0000-000000000013'::uuid,
    'a0000001-0000-0000-0000-000000000014'::uuid,
    'a0000001-0000-0000-0000-000000000015'::uuid,
    'a0000001-0000-0000-0000-000000000016'::uuid,
    'a0000001-0000-0000-0000-000000000017'::uuid,
    'a0000001-0000-0000-0000-000000000018'::uuid,
    'a0000001-0000-0000-0000-000000000019'::uuid,
    'a0000001-0000-0000-0000-000000000020'::uuid
  );

  -- Program: Push-Pull-Legs Hypertrophy
  v_prog_id := 'a0000001-0000-0000-0000-000000000001'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'Push-Pull-Legs Hypertrophy', 'A classic 6-day split designed for maximal muscle hypertrophy and balanced physical development.', '#6c5ce7', 'intermediate', ARRAY['hypertrophy']::text[], v_author_id, true, 42, ARRAY['hypertrophy']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Push Day 1 (Chest & Shoulders Focus)', 0, 'Emphasize pressing mechanics and control the eccentric tempo.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Bench_Press_-_Medium_Grip', 4, '8-10', 120, 'Warm up thoroughly', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Incline_Bench_Press_-_Medium_Grip', 3, '10-12', 90, '30-degree incline', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Standing_Military_Press', 3, '8-10', 90, 'Brace core tightly', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Close-Grip_Barbell_Bench_Press', 3, '10-12', 60, 'Elbows tucked', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Pull Day 1 (Lats & Biceps Focus)', 1, 'Initiate every pull with scapular retraction.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent_Over_Barbell_Row', 4, '8-10', 120, 'Torso at 45 degrees', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Pullups', 3, '8-12', 90, 'Full hang at bottom', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent-Arm_Barbell_Pullover', 3, '10-12', 60, 'Feel deep lat stretch', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Curl', 3, '10-12', 60, 'Strict form, no swinging', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Legs Day 1 (Quads Focus)', 2, 'Drive through mid-foot and maintain knee alignment.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 4, '8-10', 150, 'Deep below parallel', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Hack_Squat', 3, '10-12', 90, 'Elevate heels if needed', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Romanian_Deadlift', 3, '10-12', 90, 'Hinge at the hips', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Seated_Calf_Raise', 4, '12-15', 60, '2-sec pause at peak', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Push Day 2 (Delts & Upper Chest)', 3, 'Higher repetition range for localized pump and metabolic stress.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Incline_Dumbbell_Press', 4, '10-12', 90, 'Deep chest stretch', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Dumbbell_Shoulder_Press', 3, '10-12', 90, 'Neutral or pronated grip', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bench_Dips', 3, '12-15', 60, 'Controlled tempo', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Close-Grip_Dumbbell_Press', 3, '12-15', 60, 'Squeeze dumbbells together', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Pull Day 2 (Upper Back & Arms)', 4, 'Target rear delts and mid-traps.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Chin-Up', 4, '8-10', 90, 'Underhand grip', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Face_Pull', 4, '12-15', 60, 'External rotation at finish', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Alternate_Hammer_Curl', 3, '10-12', 60, 'Cross-body or straight', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Incline_Hammer_Curls', 3, '12-15', 60, 'Incline bench', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Legs Day 2 (Hamstrings & Glutes)', 5, 'Posterior chain dominance and glute activation.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Stiff-Legged_Barbell_Deadlift', 4, '8-10', 120, 'Keep bar close to shins', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Glute_Bridge', 4, '10-12', 90, 'Lock hips out at top', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Wide_Stance_Barbell_Squat', 3, '10-12', 90, 'Sumo stance', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Balance_Board', 3, '60s', 45, 'Proprioception and ankle stability', 3);

  -- Program: Upper-Lower Strength Foundation
  v_prog_id := 'a0000001-0000-0000-0000-000000000002'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'Upper-Lower Strength Foundation', 'A balanced 4-day split alternating heavy compound days with hypertrophy volume.', '#e5b13a', 'intermediate', ARRAY['strength', 'hypertrophy']::text[], v_author_id, true, 58, ARRAY['strength', 'hypertrophy']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Upper Body Power', 0, 'Heavy compound loads with long recovery periods.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Bench_Press_-_Medium_Grip', 5, '5', 150, 'Heavy working weight', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent_Over_Barbell_Row', 5, '5', 150, 'Strict horizontal pull', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Standing_Military_Press', 3, '6-8', 120, 'Full lockout', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Curl', 3, '8-10', 60, 'Bicep power', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Lower Body Power', 1, 'Squats and posterior chain strength foundation.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 5, '5', 180, 'Heavy progressive sets', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Romanian_Deadlift', 4, '6-8', 120, 'Deep stretch', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Glute_Bridge', 3, '8-10', 90, 'High power hip extension', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Seated_Calf_Raise', 4, '10-12', 60, 'Heavy resistance', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Upper Body Hypertrophy', 2, 'Moderate weights, 8-12 reps, short rest.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Incline_Dumbbell_Press', 4, '8-12', 90, 'Controlled tempo', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Pullups', 4, '8-10', 90, 'Bodyweight or weighted', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Dumbbell_Shoulder_Press', 3, '10-12', 60, 'Smooth arc', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Close-Grip_Barbell_Bench_Press', 3, '10-12', 60, 'Triceps pump', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Lower Body Hypertrophy', 3, 'Volume work for quads, hamstrings, and calves.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Hack_Squat', 4, '10-12', 90, 'Constant tension', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Stiff-Legged_Barbell_Deadlift', 3, '10-12', 90, 'Feel the hamstrings load', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Hip_Extension_with_Bands', 3, '15', 45, 'Glute burn', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Gorilla_Chin_Crunch', 3, '12-15', 45, 'Core finish', 3);

  -- Program: Full Body Beginner Routine
  v_prog_id := 'a0000001-0000-0000-0000-000000000003'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'Full Body Beginner Routine', 'Master foundational compound movement patterns 3 days per week with plenty of recovery.', '#20bf6b', 'beginner', ARRAY['general-fitness', 'strength']::text[], v_author_id, true, 85, ARRAY['general-fitness', 'strength']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Full Body Workout A', 0, 'Focus on technical proficiency before adding weight.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 3, '8-10', 120, 'Learn hip hinge depth', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Bench_Press_-_Medium_Grip', 3, '8-10', 90, 'Firm shoulder blades', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent_Over_Barbell_Row', 3, '8-10', 90, 'Neutral spine', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Gorilla_Chin_Crunch', 2, '10-12', 60, 'Controlled core', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Full Body Workout B', 1, 'Mid-week session introducing overhead press and hinge mechanics.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Romanian_Deadlift', 3, '8-10', 120, 'Soft knees, back flat', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Standing_Military_Press', 3, '8-10', 90, 'Vertical bar path', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Chin-Up', 3, '6-8', 90, 'Band-assisted if needed', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Seated_Calf_Raise', 3, '12-15', 60, 'Full range', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Full Body Workout C', 2, 'Weekend prep session balancing volume across all muscle groups.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 3, '8-10', 120, 'Steady tempo', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Incline_Dumbbell_Press', 3, '10-12', 90, 'Upper chest', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Pullups', 3, '6-8', 90, 'Lats engagement', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Alternate_Hammer_Curl', 2, '10-12', 60, 'Arm volume', 3);

  -- Program: Arnold Golden Era Split
  v_prog_id := 'a0000001-0000-0000-0000-000000000004'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'Arnold Golden Era Split', 'High-volume antagonistic pairing routine inspired by the 1970s bodybuilding golden era.', '#fa8231', 'expert', ARRAY['hypertrophy']::text[], v_author_id, true, 67, ARRAY['hypertrophy']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Chest & Back Superset Day 1', 0, 'Pair chest and back exercises to produce an intense upper body pump.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Bench_Press_-_Medium_Grip', 4, '10', 90, 'Superset with rows', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent_Over_Barbell_Row', 4, '10', 90, 'Superset partner', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Incline_Bench_Press_-_Medium_Grip', 4, '10-12', 90, 'Upper chest', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Pullups', 4, '10-12', 90, 'Wide lat flare', 3);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent-Arm_Barbell_Pullover', 3, '12-15', 60, 'Ribcage expansion', 4);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Shoulders & Arms Day 1', 1, 'Cannonball delts and peak arm development.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Standing_Military_Press', 4, '8-10', 90, 'Heavy overhead', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Arnold_Dumbbell_Press', 3, '10-12', 60, 'Classic Arnold rotation', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Curl', 4, '10-12', 60, 'Strict barbell', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Close-Grip_Barbell_Bench_Press', 4, '10-12', 60, 'Heavy tricep push', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Legs & Abs Day 1', 2, 'Heavy squatting followed by hamstring stretching and core flexes.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 5, '8-10', 120, 'Full depth', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Stiff-Legged_Barbell_Deadlift', 4, '10', 90, 'Hamstrings', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Seated_Calf_Raise', 5, '15', 45, 'Donkey style feel', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Gorilla_Chin_Crunch', 4, '15', 45, 'Ab isolation', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Chest & Back Superset Day 2', 3, 'Dumbbell variations for peaked muscle contraction.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Dumbbell_Bench_Press', 4, '10-12', 90, 'Deep dumbbell flare', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'One-Arm_Long_Bar_Row', 4, '10-12', 90, 'Heavy unlateral row', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Incline_Dumbbell_Press', 4, '12', 60, 'Squeeze top', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Chin-Up', 4, '10', 60, 'Underhand pull', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Shoulders & Arms Day 2', 4, 'Metabolic exhaustion for delts, biceps and triceps.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Dumbbell_Shoulder_Press', 4, '10-12', 60, 'Seated', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Face_Pull', 4, '15', 45, 'Rear delt isolation', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Incline_Hammer_Curls', 4, '12', 45, 'Brachialis focus', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bench_Dips', 4, '15', 45, 'Triceps lockout', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Legs & Abs Day 2', 5, 'High-rep leg hypertrophy and core density.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Hack_Squat', 4, '12-15', 90, 'Quad teardrop focus', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Glute_Bridge', 4, '12-15', 60, 'Posterior squeeze', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Seated_Calf_Raise', 4, '20', 45, 'High rep burn', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Gorilla_Chin_Crunch', 3, '20', 30, 'Burnout', 3);

  -- Program: PHUL: Power Hypertrophy Upper Lower
  v_prog_id := 'a0000001-0000-0000-0000-000000000005'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'PHUL: Power Hypertrophy Upper Lower', 'The proven 4-day hybrid method merging powerlifting principles with bodybuilding hypertrophy.', '#45aaf2', 'intermediate', ARRAY['strength', 'hypertrophy']::text[], v_author_id, true, 53, ARRAY['strength', 'hypertrophy']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Upper Power', 0, 'Focus on 3-5 rep strength across core barbell lifts.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Bench_Press_-_Medium_Grip', 4, '3-5', 180, 'Power compound', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent_Over_Barbell_Row', 4, '3-5', 180, 'Back strength', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Standing_Military_Press', 3, '5-6', 120, 'Strict shoulder press', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Curl', 3, '6-8', 90, 'Heavy curl', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Lower Power', 1, 'Heavy squats and deadlifts for total lower body torque.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 4, '3-5', 180, 'Heavy squat power', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Romanian_Deadlift', 4, '5-6', 150, 'Heavy posterior loading', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Glute_Bridge', 3, '6-8', 90, 'Glute lockouts', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Seated_Calf_Raise', 4, '8-10', 60, 'Heavy calf', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Upper Hypertrophy', 2, 'Higher rep ranges and continuous tension on upper musculature.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Incline_Bench_Press_-_Medium_Grip', 4, '8-12', 90, 'Incline press', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Pullups', 4, '8-12', 90, 'Bodyweight hypertrophy', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Incline_Dumbbell_Press', 3, '10-12', 60, 'Chest contraction', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Alternate_Hammer_Curl', 3, '10-12', 60, 'Forearm & bicep thickness', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Lower Hypertrophy', 3, 'High repetition quad and hamstring training.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Hack_Squat', 4, '10-12', 90, 'Quad focus', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Stiff-Legged_Barbell_Deadlift', 4, '10-12', 90, 'Hamstrings', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Hip_Extension_with_Bands', 3, '15', 45, 'Glute burn', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Balance_Board', 3, '60s', 45, 'Stability finish', 3);

  -- Program: 5x5 Linear Strength Starter
  v_prog_id := 'a0000001-0000-0000-0000-000000000006'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, '5x5 Linear Strength Starter', 'Straightforward, battle-tested strength progression using 5 sets of 5 repetitions on compound movements.', '#eb3b5a', 'beginner', ARRAY['strength']::text[], v_author_id, true, 91, ARRAY['strength']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Workout A (Squat, Bench, Row)', 0, 'Increase weight by 2.5kg when all 5x5 sets are successfully completed.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 5, '5', 180, 'Work set 5x5', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Bench_Press_-_Medium_Grip', 5, '5', 180, 'Chest work 5x5', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent_Over_Barbell_Row', 5, '5', 180, 'Strict row 5x5', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Workout B (Squat, Press, Deadlift)', 1, 'Overhead strength and 1 heavy top deadlift set.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 5, '5', 180, 'Squat consistency 5x5', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Standing_Military_Press', 5, '5', 180, 'Overhead press 5x5', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Romanian_Deadlift', 3, '5', 180, 'Deadlift mastery', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Workout C (Squat, Bench, Row Variation)', 2, 'Finish the training week with another wave of core upper/lower strength.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 5, '5', 180, 'Final weekly squat', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Bench_Press_-_Medium_Grip', 5, '5', 180, 'Bench progression', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent_Over_Barbell_Row', 5, '5', 180, 'Horizontal pull power', 2);

  -- Program: High-Intensity Fat Shredder
  v_prog_id := 'a0000001-0000-0000-0000-000000000007'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'High-Intensity Fat Shredder', 'Fast-paced conditioning blocks and multi-joint supersets designed for elevated calorie burn.', '#fc5c65', 'intermediate', ARRAY['fat-loss', 'endurance']::text[], v_author_id, true, 36, ARRAY['fat-loss', 'endurance']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Upper Torso Burn', 0, 'Keep rest intervals under 60 seconds to maintain high heart rate.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Bench_Press_-_Medium_Grip', 4, '12-15', 60, 'Speed tempo', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent_Over_Barbell_Row', 4, '12-15', 60, 'Rapid turnover', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Dumbbell_Shoulder_Press', 3, '12-15', 45, 'Short rest', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bench_Dips', 3, '15-20', 45, 'Metabolic fatigue', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Lower Body Shred', 1, 'Squats and hip bridges for maximum metabolic expenditure.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 4, '12-15', 60, 'Constant drive', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Romanian_Deadlift', 4, '12-15', 60, 'Posterior chain', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Glute_Bridge', 3, '15-20', 45, 'High rep pump', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Gorilla_Chin_Crunch', 3, '15-20', 30, 'Ab burn', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Core & Conditioning', 2, 'Bodyweight control, dynamic balance and midsection stabilization.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Pullups', 4, '8-10', 60, 'Upper back tone', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Balance_Board', 4, '60s', 30, 'Active recovery', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Face_Pull', 4, '15-20', 45, 'Shoulder health', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Gorilla_Chin_Crunch', 4, '15', 30, 'Core fatigue', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Full Body Metcon Complex', 3, 'Final circuit connecting full body power.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Clean_and_Jerk', 4, '8-10', 90, 'Explosive compound', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Hack_Squat', 3, '15', 60, 'Quad stamina', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Close-Grip_Barbell_Bench_Press', 3, '15', 60, 'Triceps pump', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Seated_Calf_Raise', 3, '20', 30, 'Finisher', 3);

  -- Program: Bodyweight Calisthenics Mastery
  v_prog_id := 'a0000001-0000-0000-0000-000000000008'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'Bodyweight Calisthenics Mastery', 'Develop relative bodyweight strength, core tension, and tendon durability with minimal gear.', '#26de81', 'intermediate', ARRAY['strength', 'endurance']::text[], v_author_id, true, 48, ARRAY['strength', 'endurance']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Calisthenics Push & Core', 0, 'Strict hollow body posture throughout every repetition.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bench_Dips', 4, '12-15', 60, 'Dips progression', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Close-Grip_Dumbbell_Press', 3, '12-15', 60, 'Push strength', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Gorilla_Chin_Crunch', 4, '12-15', 45, 'Hollow body hold', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Calisthenics Pull & Grip', 1, 'Vertical and horizontal pulling mastery.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Pullups', 5, '6-10', 90, 'Chest-to-bar if possible', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Chin-Up', 4, '8-10', 75, 'Underhand pull power', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Muscle_Up', 3, '3-5', 120, 'Explosive transition', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Calisthenics Lower & Balance', 2, 'Unilateral leg strength, ankle mobility, and calf endurance.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 4, '12-15', 60, 'Air squats or light load', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Balance_Board', 4, '60s', 45, 'Balance mastery', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Hip_Extension_with_Bands', 3, '20', 45, 'Band tension', 2);

  -- Program: Dumbbell-Only Home Muscle Builder
  v_prog_id := 'a0000001-0000-0000-0000-000000000009'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'Dumbbell-Only Home Muscle Builder', 'Get serious hypertrophy at home using solely a pair of adjustable dumbbells and an adjustable bench.', '#a55eea', 'beginner', ARRAY['hypertrophy', 'general-fitness']::text[], v_author_id, true, 73, ARRAY['hypertrophy', 'general-fitness']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Dumbbell Upper A', 0, 'Maintain deep range of motion on dumbbell presses and rows.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Dumbbell_Bench_Press', 4, '8-12', 90, 'Flat bench', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent_Over_Barbell_Row', 4, '8-12', 90, 'Dumbbell row alternative', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Dumbbell_Shoulder_Press', 3, '10-12', 75, 'Overhead', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Dumbbell_Bicep_Curl', 3, '10-12', 60, 'Strict curls', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Dumbbell Lower A', 1, 'Squats and hip hinge with dumbbell resistance.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 4, '10-12', 90, 'Goblet or rack style', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Romanian_Deadlift', 4, '10-12', 90, 'Dumbbell RDL', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Glute_Bridge', 3, '12-15', 60, 'Weighted bridge', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Gorilla_Chin_Crunch', 3, '12-15', 45, 'Core finisher', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Dumbbell Upper B', 2, 'Incline pressing and shoulder isolation work.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Incline_Dumbbell_Press', 4, '10-12', 90, 'Incline chest', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Pullups', 3, '8-10', 90, 'Bodyweight pull', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Arnold_Dumbbell_Press', 3, '10-12', 60, 'Rotational delt press', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Close-Grip_Dumbbell_Press', 3, '12-15', 60, 'Triceps isolation', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Dumbbell Lower B', 3, 'High-rep leg stamina and calf strengthening.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Hack_Squat', 4, '12-15', 90, 'Deep squatting', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Stiff-Legged_Barbell_Deadlift', 3, '12-15', 75, 'Hamstrings', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Seated_Calf_Raise', 4, '15-20', 45, 'Dumbbell on knees', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Balance_Board', 3, '60s', 30, 'Foot health', 3);

  -- Program: Athletic Performance & Explosive Power
  v_prog_id := 'a0000001-0000-0000-0000-000000000010'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'Athletic Performance & Explosive Power', 'Designed for sports athletes aiming to build rate of force development, acceleration, and jumping power.', '#fd9644', 'expert', ARRAY['power', 'strength']::text[], v_author_id, true, 31, ARRAY['power', 'strength']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Power & Cleans Day', 0, 'Triple extension at the ankle, knee, and hip joints.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Clean_and_Jerk', 5, '3', 180, 'Full explosive power', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 4, '5', 150, 'Dynamic speed squatting', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Pullups', 3, '6-8', 90, 'Weighted lat pull', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Lower Body Drive', 1, 'Posterior chain horsepower and unilateral balance.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Romanian_Deadlift', 4, '5', 150, 'Explosive hip drive', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Glute_Bridge', 4, '8', 90, 'High threshold motor units', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Balance_Board', 3, '60s', 45, 'Ankle reactivity', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Upper Body Explosiveness', 2, 'Bench press acceleration and heavy rows.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Bench_Press_-_Medium_Grip', 5, '3-5', 150, 'Speed off chest', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent_Over_Barbell_Row', 4, '5-6', 120, 'Torso stability', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Standing_Military_Press', 3, '5', 120, 'Overhead drive', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Total Body Athletic Finisher', 3, 'High speed full body coordination.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Muscle_Up', 3, '3-5', 120, 'Bar power', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Hack_Squat', 3, '8-10', 90, 'Quad drive', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Gorilla_Chin_Crunch', 3, '15', 45, 'Anti-extension core', 2);

  -- Program: Glute & Core Sculptor
  v_prog_id := 'a0000001-0000-0000-0000-000000000011'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'Glute & Core Sculptor', 'Targeted hypertrophy protocol for glute fullness, hamstring tie-in, and midsection definition.', '#fd79a8', 'intermediate', ARRAY['hypertrophy', 'fat-loss']::text[], v_author_id, true, 62, ARRAY['hypertrophy', 'fat-loss']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Glute Dominant A', 0, 'Heavy thrusts and wide squats for upper glute shelf.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Glute_Bridge', 5, '8-10', 120, '3-second hold at peak', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Wide_Stance_Barbell_Squat', 4, '10-12', 90, 'Sumo style', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Hip_Extension_with_Bands', 3, '15', 60, 'Constant band tension', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Upper Body Tone & Core', 1, 'Posture alignment, shoulders, and deep abdominal wall.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Incline_Dumbbell_Press', 3, '10-12', 75, 'Upper chest', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent_Over_Barbell_Row', 3, '10-12', 75, 'Mid back', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Face_Pull', 3, '15', 60, 'Rear delt and posture', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Gorilla_Chin_Crunch', 4, '15-20', 45, 'Full abdominal contraction', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Posterior Chain & Hamstrings', 2, 'Hamstring stretch and lower glute development.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Romanian_Deadlift', 4, '8-10', 90, 'Slow 3-second descent', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Stiff-Legged_Barbell_Deadlift', 3, '10-12', 90, 'Bar close to shins', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Seated_Calf_Raise', 4, '15', 45, 'Calf tone', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Glute Pump & Metabolic Finisher', 3, 'High volume pump to flood muscle with nutrient-rich blood.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Glute_Bridge', 4, '15-20', 60, 'Burnout reps', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 3, '12-15', 75, 'Deep full range', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Balance_Board', 3, '60s', 45, 'Stabilizers', 2);

  -- Program: Joint Longevity & Functional Mobility
  v_prog_id := 'a0000001-0000-0000-0000-000000000012'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'Joint Longevity & Functional Mobility', 'Restore movement freedom, stabilize shoulder and hip joints, and decompress the spine.', '#00b894', 'beginner', ARRAY['general-fitness']::text[], v_author_id, true, 24, ARRAY['general-fitness']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Postural Spine & Scapulae', 0, 'Decompress spinal discs and activate scapular stabilizers.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Pullups', 3, '5-8', 90, 'Controlled dead hang', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Face_Pull', 4, '15', 60, 'External rotation health', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent-Arm_Barbell_Pullover', 3, '12', 60, 'Ribcage & thoracic mobility', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Hip & Ankle Integrity', 1, 'Strengthen knees, hips, and foot arches.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 3, '10', 90, 'Light goblet or bodyweight', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Romanian_Deadlift', 3, '10', 90, 'Hinge movement pattern', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Balance_Board', 4, '60s', 45, 'Ankle stability', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Core Equilibrium', 2, 'Anti-rotational stability and breathing coordination.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Glute_Bridge', 3, '12', 60, 'Pelvic alignment', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Gorilla_Chin_Crunch', 3, '12', 45, 'Diaphragm & core bracing', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Seated_Calf_Raise', 3, '15', 45, 'Lower leg blood flow', 2);

  -- Program: Classic 5-Day Bro Split
  v_prog_id := 'a0000001-0000-0000-0000-000000000013'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'Classic 5-Day Bro Split', 'Dedicate each training day to an individual muscle group for maximum single-session volume.', '#3867d6', 'intermediate', ARRAY['hypertrophy']::text[], v_author_id, true, 57, ARRAY['hypertrophy']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Monday: Chest Day', 0, 'Heavy bench, incline angles, and dips.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Bench_Press_-_Medium_Grip', 4, '8-10', 120, 'Flat barbell', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Incline_Bench_Press_-_Medium_Grip', 4, '10-12', 90, 'Incline', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Dumbbell_Bench_Press', 3, '10-12', 60, 'Dumbbell pump', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bench_Dips', 3, '15', 60, 'Lower chest & tricep finish', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Tuesday: Back Day', 1, 'Lat width, upper back thickness, and spinal erectors.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent_Over_Barbell_Row', 4, '8-10', 120, 'Heavy barbell row', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Pullups', 4, '8-10', 90, 'Wide grip pull', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent-Arm_Barbell_Pullover', 3, '12', 60, 'Lat stretch', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Face_Pull', 3, '15', 60, 'Upper back finish', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Wednesday: Shoulder Day', 2, 'Front, lateral, and rear deltoid roundness.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Standing_Military_Press', 4, '8-10', 120, 'Overhead strength', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Arnold_Dumbbell_Press', 3, '10-12', 60, 'Shoulder rotation', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Dumbbell_Shoulder_Press', 3, '10-12', 60, 'Seated burn', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Thursday: Leg Day', 3, 'Massive quad sweeps and hamstring strength.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 5, '8-10', 150, 'King of leg builders', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Romanian_Deadlift', 4, '8-10', 120, 'Hamstrings', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Hack_Squat', 3, '12', 90, 'Quads', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Seated_Calf_Raise', 4, '15', 60, 'Calves', 3);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Friday: Arms & Abs Day', 4, 'Supersets for biceps, triceps, and abdominal wall.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Curl', 4, '10', 60, 'Bicep mass', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Close-Grip_Barbell_Bench_Press', 4, '10', 60, 'Tricep mass', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Alternate_Hammer_Curl', 3, '12', 45, 'Forearms', 2);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Gorilla_Chin_Crunch', 4, '15', 45, 'Ab pack', 3);

  -- Program: Kettlebell Metabolic Conditioning
  v_prog_id := 'a0000001-0000-0000-0000-000000000014'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'Kettlebell Metabolic Conditioning', 'Dynamic power endurance training using multi-planar kettlebell and dumbbell patterns.', '#e17055', 'intermediate', ARRAY['fat-loss', 'endurance']::text[], v_author_id, true, 27, ARRAY['fat-loss', 'endurance']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Swing & Press Flow', 0, 'Continuous flow with minimal pauses between sets.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Romanian_Deadlift', 4, '15', 45, 'Hinge tempo', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Standing_Military_Press', 4, '10-12', 45, 'Strict press', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Gorilla_Chin_Crunch', 3, '15', 30, 'Core hold', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Posterior Complex', 1, 'Glute and lower back conditioning.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Glute_Bridge', 4, '15', 45, 'High volume bridge', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent_Over_Barbell_Row', 4, '12', 45, 'Back endurance', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Balance_Board', 3, '60s', 30, 'Balance', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Full Body Work Capacity', 2, 'Final conditioning challenge.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Clean_and_Jerk', 4, '8-10', 60, 'Power drive', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 3, '15', 60, 'Leg burn', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Chin-Up', 3, '8-10', 45, 'Pull stamina', 2);

  -- Program: Deadlift & Pull Dominance
  v_prog_id := 'a0000001-0000-0000-0000-000000000015'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'Deadlift & Pull Dominance', 'Break deadlift plateaus and build an impenetrable back with targeted pulling specialization.', '#4b6584', 'expert', ARRAY['strength']::text[], v_author_id, true, 38, ARRAY['strength']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Heavy Deadlift & Pulling Power', 0, 'Focus on speed off the floor and strong hip lockouts.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Romanian_Deadlift', 5, '3-5', 180, 'Heavy working weight', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent_Over_Barbell_Row', 4, '6-8', 120, 'Pendlay or bent style', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Weighted_Pull_Ups', 4, '5', 120, 'Heavy weighted pull', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Upper Back Density & Lats', 1, 'Thick lat and mid-trap development.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Pullups', 4, '8-10', 90, 'Dead hang reps', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Face_Pull', 4, '12-15', 60, 'Rear delts and traps', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Curl', 3, '8-10', 60, 'Underhand arm strength', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Posterior Hinge & Grip Strength', 2, 'Overload hamstrings and spinal erectors.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Stiff-Legged_Barbell_Deadlift', 4, '6-8', 150, 'Deficit if possible', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Glute_Bridge', 4, '8-10', 90, 'Hip lock', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Seated_Calf_Raise', 3, '12', 60, 'Calves', 2);

  -- Program: Bench Press Mastery Protocol
  v_prog_id := 'a0000001-0000-0000-0000-000000000016'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'Bench Press Mastery Protocol', 'Specialization cycle addressing chest drive, bar path consistency, and lockout strength.', '#778ca3', 'intermediate', ARRAY['strength', 'hypertrophy']::text[], v_author_id, true, 49, ARRAY['strength', 'hypertrophy']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Heavy Bench Volume', 0, 'Tight arch, leg drive, and bar tucked over lats.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Bench_Press_-_Medium_Grip', 5, '5', 180, 'Main bench work', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Close-Grip_Barbell_Bench_Press', 4, '8', 90, 'Triceps overload', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent_Over_Barbell_Row', 4, '8', 90, 'Antagonistic upper back', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Upper Chest & Overhead Press', 1, 'Shoulder stability and clavicular head stimulus.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Incline_Bench_Press_-_Medium_Grip', 4, '8-10', 120, 'Incline angle', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Standing_Military_Press', 4, '6-8', 90, 'Overhead strength', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bench_Dips', 3, '12-15', 60, 'Lockout volume', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Chest Hypertrophy & Arms', 2, 'Dumbbell isolation to refine pressing muscles.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Incline_Dumbbell_Press', 4, '10-12', 90, 'Deep dumbbell stretch', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Pullups', 3, '8-10', 75, 'Lat width', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Close-Grip_Dumbbell_Press', 3, '12-15', 60, 'Squeeze dumbbells', 2);

  -- Program: Olympic Weightlifting Primer
  v_prog_id := 'a0000001-0000-0000-0000-000000000017'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'Olympic Weightlifting Primer', 'Develop snatch, clean, and jerk technique, explosive hip drive, and overhead stability.', '#f7b731', 'expert', ARRAY['power']::text[], v_author_id, true, 22, ARRAY['power']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Clean Technique & Squats', 0, 'Rapid elbow turnaround and fast catch.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Clean_and_Jerk', 5, '3', 180, 'Clean drills', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 5, '3-5', 150, 'High-bar upright posture', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Pullups', 3, '6-8', 90, 'Lat pull', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Overhead Position & Shoulders', 1, 'Jerk positioning, overhead lockout, and core stiffness.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Standing_Military_Press', 4, '5', 120, 'Strict overhead push', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Romanian_Deadlift', 4, '5', 120, 'Pulling positions', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Balance_Board', 3, '60s', 45, 'Foot stability', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Squat Power & Posterior Chain', 2, 'Raw leg drive and upper back support.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 4, '5', 150, 'Heavy squatting', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent_Over_Barbell_Row', 4, '6', 90, 'Upper back shelf', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Glute_Bridge', 3, '8', 90, 'Glute explosion', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Full Complex & Speed', 3, 'Integrate the full lifts with high speed.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Clean_and_Jerk', 4, '2-3', 150, 'Competition tempo', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Muscle_Up', 3, '3-5', 90, 'High bar coordination', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Gorilla_Chin_Crunch', 3, '15', 45, 'Core stabilization', 2);

  -- Program: Runner's Strength & Armor
  v_prog_id := 'a0000001-0000-0000-0000-000000000018'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'Runner''s Strength & Armor', 'Prevent common running overuse injuries, reinforce knees, ankles, and maintain high stride economy.', '#2bcbba', 'beginner', ARRAY['endurance', 'general-fitness']::text[], v_author_id, true, 41, ARRAY['endurance', 'general-fitness']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Unilateral Leg Stability', 0, 'Single leg balance, hip alignment, and knee tracking.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 3, '10-12', 90, 'Bodyweight or light goblet', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Romanian_Deadlift', 3, '10-12', 90, 'Hamstrings', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Balance_Board', 4, '60s', 45, 'Proprioception', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Core Anti-Rotation & Posture', 1, 'Maintain an upright torso over long distance runs.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Pullups', 3, '6-8', 90, 'Thoracic posture', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Gorilla_Chin_Crunch', 3, '15', 45, 'Core stabilization', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Face_Pull', 3, '15', 45, 'Shoulder upright posture', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Calf & Achilles Resilience', 2, 'High-volume calf endurance and tendon stiffness.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Seated_Calf_Raise', 5, '20', 45, 'Achilles tendon health', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Glute_Bridge', 4, '15', 60, 'Glute activation', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Hip_Extension_with_Bands', 3, '20', 45, 'Hip abduction', 2);

  -- Program: V-Taper Aesthetics Protocol
  v_prog_id := 'a0000001-0000-0000-0000-000000000019'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'V-Taper Aesthetics Protocol', 'Laser focus on broad shoulders, sweeping lat wings, tight waistline, and defined upper chest.', '#8854d0', 'intermediate', ARRAY['hypertrophy']::text[], v_author_id, true, 74, ARRAY['hypertrophy']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Wide Lat Focus', 0, 'Expand the lats for dramatic upper back width.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Pullups', 4, '10', 90, 'Wide grip', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent_Over_Barbell_Row', 4, '10', 90, 'Underhand grip', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent-Arm_Barbell_Pullover', 3, '12', 60, 'Lat stretch', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Shoulder Cap Builder', 1, 'Lateral and rear delts for round capped delts.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Standing_Military_Press', 4, '8-10', 90, 'Strict overhead', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Arnold_Dumbbell_Press', 3, '10-12', 60, 'Deltoid burn', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Face_Pull', 4, '15', 45, 'Rear delt isolation', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Leg & Calf Sweep', 2, 'Outer quad sweep and diamond calf development.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Hack_Squat', 4, '10-12', 90, 'Quad outer sweep', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Stiff-Legged_Barbell_Deadlift', 3, '10', 90, 'Hamstrings', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Seated_Calf_Raise', 4, '15', 45, 'Calves', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Upper Chest & Triceps', 3, 'Clavicular chest fullness and long head tricep mass.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Incline_Bench_Press_-_Medium_Grip', 4, '10', 90, 'Incline bench', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Incline_Dumbbell_Press', 3, '12', 60, 'High incline', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Close-Grip_Barbell_Bench_Press', 3, '10-12', 60, 'Triceps press', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Back & Bicep Peak', 4, 'Bicep peak and lower lat detail.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Chin-Up', 4, '8-10', 90, 'Heavy underhand', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Curl', 4, '10', 60, 'Strict curls', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Gorilla_Chin_Crunch', 4, '15', 45, 'Tight waistline', 2);

  -- Program: Quick 30-Min Busy Schedule Express
  v_prog_id := 'a0000001-0000-0000-0000-000000000020'::uuid;
  insert into public.workout_programs (id, title, description, cover_color, difficulty, goal_category, author_id, is_public, clone_count, tags, schedule_days)
  values (v_prog_id, 'Quick 30-Min Busy Schedule Express', 'High-density compound supersets engineered for maximal training effect in under 30 minutes.', '#2ed573', 'beginner', ARRAY['general-fitness', 'fat-loss']::text[], v_author_id, true, 95, ARRAY['general-fitness', 'fat-loss']::text[], '{}');

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Upper Express A', 0, 'Move immediately between antagonistic movements.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Bench_Press_-_Medium_Grip', 3, '10-12', 60, 'Push', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bent_Over_Barbell_Row', 3, '10-12', 60, 'Pull', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Bench_Dips', 2, '15', 45, 'Finisher', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Lower Express A', 1, 'Squats and hip hinges back-to-back.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Squat', 3, '10-12', 60, 'Leg drive', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Romanian_Deadlift', 3, '10-12', 60, 'Posterior chain', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Gorilla_Chin_Crunch', 2, '15', 30, 'Core', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Upper Express B', 2, 'Overhead pressing paired with vertical pulling.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Standing_Military_Press', 3, '10', 60, 'Shoulders', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Pullups', 3, '8', 60, 'Lats', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Alternate_Hammer_Curl', 2, '12', 45, 'Arms', 2);

  v_day_id := gen_random_uuid();
  insert into public.workout_days (id, program_id, day_name, day_order, day_notes)
  values (v_day_id, v_prog_id, 'Lower Express B', 3, 'Quad burn and glute power.');

  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Hack_Squat', 3, '12', 60, 'Quads', 0);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Glute_Bridge', 3, '15', 45, 'Glutes', 1);
  insert into public.workout_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, notes, sort_order)
  values (gen_random_uuid(), v_day_id, 'Barbell_Seated_Calf_Raise', 2, '15', 30, 'Calves', 2);

end $$;
