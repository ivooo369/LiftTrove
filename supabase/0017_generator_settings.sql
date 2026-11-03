-- LiftTrove: generator_settings JSONB column on workout_programs
-- Stores all configuration from the Smart Program Generator UI.

alter table public.workout_programs
  add column if not exists generator_settings jsonb;

-- Keep it null by default for existing rows
update public.workout_programs
  set generator_settings = null
  where generator_settings is not distinct from null;
