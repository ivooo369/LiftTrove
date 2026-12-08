-- Add is_warmup flag to workout_exercises so warm-up drills are cleanly distinguished from working sets
ALTER TABLE public.workout_exercises
  ADD COLUMN IF NOT EXISTS is_warmup boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.workout_exercises.is_warmup IS 'True when the exercise is part of the day warm-up sequence rather than working sets.';
