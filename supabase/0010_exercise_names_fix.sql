-- Fix exercise display names: standardize hyphenated compounds (IDs unchanged). Idempotent.

UPDATE public.exercises SET name = 'Push-Ups' WHERE id = 'Pushups';
UPDATE public.exercises SET name = 'Push-Ups (Close and Wide Hand Positions)' WHERE id = 'Pushups_Close_and_Wide_Hand_Positions';
UPDATE public.exercises SET name = 'Plyo Kettlebell Push-Ups' WHERE id = 'Plyo_Kettlebell_Pushups';
UPDATE public.exercises SET name = 'Plyo Push-Up' WHERE id = 'Plyo_Push-up';
UPDATE public.exercises SET name = 'Push-Up to Side Plank' WHERE id = 'Push_Up_to_Side_Plank';
UPDATE public.exercises SET name = 'Weighted Pull-Ups' WHERE id = 'Weighted_Pull_Ups';
UPDATE public.exercises SET name = 'Seated One-Arm Cable Pulley Rows' WHERE id = 'Seated_One-arm_Cable_Pulley_Rows';
UPDATE public.exercises SET name = 'Single Leg Push-Off' WHERE id = 'Single_Leg_Push-off';
UPDATE public.exercises SET name = 'Step-Up with Knee Raise' WHERE id = 'Step-up_with_Knee_Raise';
UPDATE public.exercises SET name = 'Kipping Muscle-Up' WHERE id = 'Kipping_Muscle_Up';
UPDATE public.exercises SET name = 'Muscle-Up' WHERE id = 'Muscle_Up';
