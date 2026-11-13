-- Migration 0031: Switch all exercise images to Cloudflare R2 bucket (lifttrove-assets)
-- Public URL: https://pub-61168dfb3b184776898d87e0633f3ef7.r2.dev

-- 1. Replace ivooo369 raw GitHub URLs with Cloudflare R2
UPDATE public.exercises
SET 
  gif_url = replace(
    gif_url,
    'raw.githubusercontent.com/ivooo369/free-exercise-db/main',
    'pub-61168dfb3b184776898d87e0633f3ef7.r2.dev'
  ),
  images = (
    SELECT array_agg(
      replace(
        u,
        'raw.githubusercontent.com/ivooo369/free-exercise-db/main',
        'pub-61168dfb3b184776898d87e0633f3ef7.r2.dev'
      )
    )
    FROM unnest(images) u
  )
WHERE gif_url LIKE '%raw.githubusercontent.com/ivooo369/free-exercise-db/main%';

-- 2. In case any remaining URLs still had yuhonas, update them as well
UPDATE public.exercises
SET 
  gif_url = replace(
    gif_url,
    'raw.githubusercontent.com/yuhonas/free-exercise-db/main',
    'pub-61168dfb3b184776898d87e0633f3ef7.r2.dev'
  ),
  images = (
    SELECT array_agg(
      replace(
        u,
        'raw.githubusercontent.com/yuhonas/free-exercise-db/main',
        'pub-61168dfb3b184776898d87e0633f3ef7.r2.dev'
      )
    )
    FROM unnest(images) u
  )
WHERE gif_url LIKE '%raw.githubusercontent.com/yuhonas/free-exercise-db/main%';
