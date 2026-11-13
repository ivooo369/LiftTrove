-- Migration 0030: Switch all exercises to user's own GitHub repository (ivooo369/free-exercise-db)

-- 1. Ensure Dragon Flag is fully inserted/updated with all data & GitHub URLs
INSERT INTO public.exercises (
  id,
  name,
  gif_url,
  images,
  target_muscles,
  secondary_muscles,
  equipments,
  equipment_tags,
  instructions,
  level,
  mechanic,
  force,
  category,
  requires_partner,
  popularity
) VALUES (
  'Dragon_Flag',
  'Dragon Flag',
  'https://raw.githubusercontent.com/ivooo369/free-exercise-db/main/exercises/Dragon_Flag/0.jpg',
  ARRAY[
    'https://raw.githubusercontent.com/ivooo369/free-exercise-db/main/exercises/Dragon_Flag/0.jpg',
    'https://raw.githubusercontent.com/ivooo369/free-exercise-db/main/exercises/Dragon_Flag/1.jpg'
  ],
  ARRAY['abdominals'],
  ARRAY['lats', 'glutes', 'hamstrings', 'lower back'],
  ARRAY['bodyweight', 'flat-bench'],
  ARRAY['bodyweight', 'flat-bench'],
  ARRAY[
    'Lie on a flat bench and grip the edges of the bench firmly behind your head near your ears for anchor leverage.',
    'Brace your core and leverage your entire body upward into a rigid Dragon Flag lever. Only your upper back and rear shoulders should contact the bench. This is your starting position.',
    'Keep your entire body locked in a completely straight line from shoulders to toes, with hips fully extended and zero bend at the waist.',
    'Slowly and under strict control, lower your entire straight body downward toward the bench, fighting gravity through the eccentric descent.',
    'Lower all the way down until your body is flat along the bench, then leverage back up into the starting position.'
  ],
  'expert',
  'compound',
  'pull',
  'strength',
  false,
  28.5
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  gif_url = EXCLUDED.gif_url,
  images = EXCLUDED.images,
  target_muscles = EXCLUDED.target_muscles,
  secondary_muscles = EXCLUDED.secondary_muscles,
  equipments = EXCLUDED.equipments,
  equipment_tags = EXCLUDED.equipment_tags,
  instructions = EXCLUDED.instructions,
  level = EXCLUDED.level,
  mechanic = EXCLUDED.mechanic,
  force = EXCLUDED.force,
  category = EXCLUDED.category,
  requires_partner = EXCLUDED.requires_partner,
  popularity = EXCLUDED.popularity;

-- 2. Point all other 873 exercises from yuhonas to your own repo ivooo369
UPDATE public.exercises
SET 
  gif_url = replace(
    gif_url,
    'raw.githubusercontent.com/yuhonas/free-exercise-db',
    'raw.githubusercontent.com/ivooo369/free-exercise-db'
  ),
  images = (
    SELECT array_agg(
      replace(
        u,
        'raw.githubusercontent.com/yuhonas/free-exercise-db',
        'raw.githubusercontent.com/ivooo369/free-exercise-db'
      )
    )
    FROM unnest(images) u
  )
WHERE gif_url LIKE '%raw.githubusercontent.com/yuhonas/free-exercise-db%';
