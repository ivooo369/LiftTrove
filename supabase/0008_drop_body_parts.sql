-- LiftTrove: drop the unused body_parts column from exercises.
-- body_parts was always '{}' in seed data and not surfaced in the UI.
-- Run after all earlier migrations (0001-0006). Idempotent.

alter table public.exercises drop column if exists body_parts;