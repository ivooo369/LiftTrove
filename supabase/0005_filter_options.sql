-- LiftTrove: extended filter options for the library page
-- Recreates get_exercise_filters to also return force/level/mechanic/category
-- and secondary muscles. Run once in the Supabase SQL editor.
-- Idempotent: safe to run multiple times.

create or replace function public.get_exercise_filters()
returns jsonb
language sql stable
as $fn$
  select jsonb_build_object(
    'muscles', (select coalesce(jsonb_agg(distinct m order by m), '[]'::jsonb)
                from public.exercises e cross join lateral unnest(e.target_muscles) m),
    'secondaryMuscles', (select coalesce(jsonb_agg(distinct s order by s), '[]'::jsonb)
                         from public.exercises e cross join lateral unnest(e.secondary_muscles) s),
    'equipment', (select coalesce(jsonb_agg(distinct eq order by eq), '[]'::jsonb)
                  from public.exercises e cross join lateral unnest(e.equipments) eq),
    'force', (select coalesce(jsonb_agg(distinct e.force order by e.force), '[]'::jsonb)
              from public.exercises e where e.force is not null),
    'level', (select coalesce(jsonb_agg(distinct e.level order by e.level), '[]'::jsonb)
              from public.exercises e where e.level is not null),
    'mechanic', (select coalesce(jsonb_agg(distinct e.mechanic order by e.mechanic), '[]'::jsonb)
                 from public.exercises e where e.mechanic is not null),
    'category', (select coalesce(jsonb_agg(distinct e.category order by e.category), '[]'::jsonb)
                 from public.exercises e where e.category is not null)
  );
$fn$;
