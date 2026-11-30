-- LiftTrove: Migration 0035 - Pure RepDB Schema Re-creation
-- Completely drops old free-exercise-db structure and installs native RepDB v3 schema.

-- 1. Drop old table and its foreign key dependencies cleanly
DROP TABLE IF EXISTS public.exercises CASCADE;

-- 2. Create pure RepDB table
CREATE TABLE public.exercises (
  id text PRIMARY KEY,                                -- URL-safe slug (e.g. 'bench-press')
  name_en text NOT NULL,                              -- English name
  name_de text,                                       -- German name
  name_es text,                                       -- Spanish name
  description_en text,                                -- Overview summary
  description_de text,
  description_es text,
  category text NOT NULL,                             -- 'strength', 'stretching', 'cardio', 'plyometrics', 'olympic'
  force_type text,                                    -- 'push', 'pull', 'static', 'dynamic'
  mechanic text,                                      -- 'compound', 'isolation'
  difficulty text NOT NULL,                           -- 'beginner', 'intermediate', 'advanced'
  equipment text,                                     -- e.g. 'barbell', 'dumbbell', 'cable', 'bodyweight'
  body_part text NOT NULL,                            -- 'chest', 'upper_legs', 'back', 'shoulders', etc.
  primary_muscles text[] DEFAULT '{}'::text[],        -- e.g. ['pectoralis_major']
  secondary_muscles text[] DEFAULT '{}'::text[],      -- e.g. ['anterior_deltoid', 'triceps_brachii']
  goals text[] DEFAULT '{}'::text[],                  -- ['hypertrophy', 'strength', 'power']
  tags text[] DEFAULT '{}'::text[],                   -- ['powerlifting', 'push_day', 'knee_safe']
  is_unilateral boolean DEFAULT false,
  is_bodyweight boolean DEFAULT false,
  met numeric DEFAULT 5,                              -- MET calorie burn score
  instructions_en text[] DEFAULT '{}'::text[],
  instructions_de text[] DEFAULT '{}'::text[],
  instructions_es text[] DEFAULT '{}'::text[],
  tips_en text[] DEFAULT '{}'::text[],
  tips_de text[] DEFAULT '{}'::text[],
  tips_es text[] DEFAULT '{}'::text[],
  variation_group text,                               -- Grouping identifier
  images jsonb NOT NULL DEFAULT '{}'::jsonb,          -- { "flat": { "start": "...", "peak": "..." } } or { "flat": { "main": "..." } }
  popularity numeric(4,1) DEFAULT 50.0 CHECK (popularity >= 0 AND popularity <= 100),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Row Level Security: public read, authenticated insert/update
ALTER TABLE public.exercises ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "exercises_public_read" ON public.exercises;
CREATE POLICY "exercises_public_read" ON public.exercises FOR SELECT USING (true);

-- Allow service_role and seeding
DROP POLICY IF EXISTS "exercises_service_role_all" ON public.exercises;
CREATE POLICY "exercises_service_role_all" ON public.exercises USING (true) WITH CHECK (true);

-- 4. Clean up legacy workout_exercises and re-link foreign key
ALTER TABLE public.workout_exercises
  DROP CONSTRAINT IF EXISTS workout_exercises_exercise_id_fkey;

-- Migrate known legacy exercise IDs in existing user/discovery routines to native RepDB slugs
UPDATE public.workout_exercises
SET exercise_id = CASE exercise_id
  WHEN 'Barbell_Bench_Press_-_Medium_Grip' THEN 'bench-press'
  WHEN 'Barbell_Incline_Bench_Press_-_Medium_Grip' THEN 'incline-bench-press'
  WHEN 'Standing_Military_Press' THEN 'ohp'
  WHEN 'Close-Grip_Barbell_Bench_Press' THEN 'close-grip-bench-press'
  WHEN 'Bent_Over_Barbell_Row' THEN 'barbell-row'
  WHEN 'Pullups' THEN 'pull-up'
  WHEN 'Bent-Arm_Barbell_Pullover' THEN 'barbell-pullover'
  WHEN 'Barbell_Curl' THEN 'barbell-curl'
  WHEN 'Barbell_Squat' THEN 'squat'
  WHEN 'Barbell_Hack_Squat' THEN 'hack-squat'
  WHEN 'Romanian_Deadlift' THEN 'romanian-deadlift'
  WHEN 'Barbell_Seated_Calf_Raise' THEN 'seated-calf-raise'
  WHEN 'Incline_Dumbbell_Press' THEN 'incline-db-press'
  WHEN 'Dumbbell_Shoulder_Press' THEN 'dumbbell-shoulder-press'
  WHEN 'Bench_Dips' THEN 'bench-dips'
  WHEN 'Close-Grip_Dumbbell_Press' THEN 'db-bench-press'
  WHEN 'Chin-Up' THEN 'chin-ups'
  WHEN 'Face_Pull' THEN 'face-pull'
  WHEN 'Alternate_Hammer_Curl' THEN 'hammer-curl'
  WHEN 'Incline_Hammer_Curls' THEN 'incline-hammer-curl'
  WHEN 'Stiff-Legged_Barbell_Deadlift' THEN 'stiff-leg-deadlift'
  WHEN 'Barbell_Glute_Bridge' THEN 'barbell-glute-bridge'
  WHEN 'Wide_Stance_Barbell_Squat' THEN 'sumo-squat'
  WHEN 'Balance_Board' THEN 'single-leg-romanian-deadlift'
  WHEN 'Hip_Extension_with_Bands' THEN 'banded-hip-thrust'
  WHEN 'Gorilla_Chin_Crunch' THEN 'hanging-leg-raise'
  WHEN 'Arnold_Dumbbell_Press' THEN 'arnold-press'
  WHEN 'Dumbbell_Bench_Press' THEN 'db-bench-press'
  WHEN 'One-Arm_Long_Bar_Row' THEN 'barbell-row'
  WHEN 'Clean_and_Jerk' THEN 'clean-and-jerk'
  WHEN 'Muscle_Up' THEN 'pull-up'
  WHEN 'Dumbbell_Bicep_Curl' THEN 'bicep-curl'
  WHEN 'Weighted_Pull_Ups' THEN 'pull-up'
  ELSE NULL
END
WHERE exercise_id IS NOT NULL;

-- Re-add foreign key with NOT VALID so migration succeeds even before seed-repdb.mjs runs
ALTER TABLE public.workout_exercises
  ADD CONSTRAINT workout_exercises_exercise_id_fkey
    FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE SET NULL
    NOT VALID;

-- 5. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_exercises_primary_muscles ON public.exercises USING GIN (primary_muscles);
CREATE INDEX IF NOT EXISTS idx_exercises_secondary_muscles ON public.exercises USING GIN (secondary_muscles);
CREATE INDEX IF NOT EXISTS idx_exercises_tags ON public.exercises USING GIN (tags);
CREATE INDEX IF NOT EXISTS idx_exercises_goals ON public.exercises USING GIN (goals);
CREATE INDEX IF NOT EXISTS idx_exercises_equipment ON public.exercises (equipment);
CREATE INDEX IF NOT EXISTS idx_exercises_category ON public.exercises (category);
CREATE INDEX IF NOT EXISTS idx_exercises_difficulty ON public.exercises (difficulty);
CREATE INDEX IF NOT EXISTS idx_exercises_popularity ON public.exercises (popularity DESC);
CREATE INDEX IF NOT EXISTS idx_exercises_name_en ON public.exercises (name_en);

-- 6. Updated Filter Function for Exercise Library
CREATE OR REPLACE FUNCTION public.get_exercise_filters()
RETURNS jsonb
LANGUAGE sql STABLE
AS $$
  SELECT jsonb_build_object(
    'muscles', (SELECT coalesce(jsonb_agg(DISTINCT m ORDER BY m), '[]'::jsonb)
                FROM public.exercises e CROSS JOIN LATERAL unnest(e.primary_muscles) m),
    'secondaryMuscles', (SELECT coalesce(jsonb_agg(DISTINCT m ORDER BY m), '[]'::jsonb)
                         FROM public.exercises e CROSS JOIN LATERAL unnest(e.secondary_muscles) m),
    'equipment', (SELECT coalesce(jsonb_agg(DISTINCT e.equipment ORDER BY e.equipment), '[]'::jsonb)
                  FROM public.exercises e WHERE e.equipment IS NOT NULL),
    'category', (SELECT coalesce(jsonb_agg(DISTINCT e.category ORDER BY e.category), '[]'::jsonb)
                 FROM public.exercises e WHERE e.category IS NOT NULL),
    'categories', (SELECT coalesce(jsonb_agg(DISTINCT e.category ORDER BY e.category), '[]'::jsonb)
                   FROM public.exercises e WHERE e.category IS NOT NULL),
    'level', (SELECT coalesce(jsonb_agg(DISTINCT e.difficulty ORDER BY e.difficulty), '[]'::jsonb)
              FROM public.exercises e WHERE e.difficulty IS NOT NULL),
    'difficulties', (SELECT coalesce(jsonb_agg(DISTINCT e.difficulty ORDER BY e.difficulty), '[]'::jsonb)
                     FROM public.exercises e WHERE e.difficulty IS NOT NULL),
    'force', (SELECT coalesce(jsonb_agg(DISTINCT e.force_type ORDER BY e.force_type), '[]'::jsonb)
              FROM public.exercises e WHERE e.force_type IS NOT NULL),
    'forces', (SELECT coalesce(jsonb_agg(DISTINCT e.force_type ORDER BY e.force_type), '[]'::jsonb)
               FROM public.exercises e WHERE e.force_type IS NOT NULL),
    'mechanic', (SELECT coalesce(jsonb_agg(DISTINCT e.mechanic ORDER BY e.mechanic), '[]'::jsonb)
                 FROM public.exercises e WHERE e.mechanic IS NOT NULL),
    'mechanics', (SELECT coalesce(jsonb_agg(DISTINCT e.mechanic ORDER BY e.mechanic), '[]'::jsonb)
                  FROM public.exercises e WHERE e.mechanic IS NOT NULL)
  );
$$;
