-- Migration 0028: Add requires_partner flag to exercises and rename Bulgarian Split Squat
-- 1. Add column to track whether an exercise requires a partner
ALTER TABLE public.exercises 
ADD COLUMN IF NOT EXISTS requires_partner BOOLEAN DEFAULT false;

-- 2. Mark the 23 partner-assisted exercises
UPDATE public.exercises
SET requires_partner = true
WHERE id IN (
  'Floor_Glute-Ham_Raise',
  'Donkey_Calf_Raises',
  'Board_Press',
  'Hyperextensions_With_No_Hyperextension_Bench',
  'Medicine_Ball_Chest_Pass',
  'Prone_Manual_Hamstring',
  'Medicine_Ball_Full_Twist',
  'Lying_Crossover',
  'Lying_Glute',
  'Lying_Hamstring',
  'Overhead_Lat',
  'Seated_Front_Deltoid',
  'Seated_Hamstring',
  'Seated_Glute',
  'Lying_Bent_Leg_Groin',
  'Standing_Towel_Triceps_Extension',
  'Behind_Head_Chest_Stretch',
  'Lying_Prone_Quadriceps',
  'Adductor_Groin',
  'Overhead_Triceps',
  'Seated_Biceps',
  'Return_Push_from_Stance',
  'Backward_Medicine_Ball_Throw'
);

-- 3. Fix exercise naming: 'Split Squat with Dumbbells' is universally known as 'Bulgarian Split Squat'
-- Instructions specifically state: "rear foot elevated and front foot forward" (RFESS).
UPDATE public.exercises
SET name = 'Bulgarian Split Squat'
WHERE id = 'Split_Squat_with_Dumbbells';
