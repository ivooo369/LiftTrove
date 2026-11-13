-- Migration 0029: Add Dragon Flag and create Supabase Storage bucket for exercises

-- 1. Create the public 'exercises' storage bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'exercises',
  'exercises',
  true,
  10485760, -- 10MB limit per image
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Allow public read access to exercises bucket
DROP POLICY IF EXISTS "Public exercises read access" ON storage.objects;
CREATE POLICY "Public exercises read access"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'exercises');

-- 3. Allow uploading exercise images
DROP POLICY IF EXISTS "Allow exercise image upload" ON storage.objects;
CREATE POLICY "Allow exercise image upload"
  ON storage.objects FOR INSERT
  TO public
  WITH CHECK (bucket_id = 'exercises');

DROP POLICY IF EXISTS "Allow exercise image update" ON storage.objects;
CREATE POLICY "Allow exercise image update"
  ON storage.objects FOR UPDATE
  TO public
  USING (bucket_id = 'exercises');

-- 4. Insert / Update Dragon Flag with Supabase Storage URLs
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
  'https://dusbwvueyoccvifpahyy.supabase.co/storage/v1/object/public/exercises/Dragon_Flag/0.jpg',
  ARRAY[
    'https://dusbwvueyoccvifpahyy.supabase.co/storage/v1/object/public/exercises/Dragon_Flag/0.jpg',
    'https://dusbwvueyoccvifpahyy.supabase.co/storage/v1/object/public/exercises/Dragon_Flag/1.jpg'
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
