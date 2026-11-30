-- LiftTrove: Migration 0037 - Complete RepDB Equipment & Fallback Chain Cleanup
-- 1. Replace legacy free-exercise-db tags in fallback_chains with canonical RepDB equipment slugs.
-- 2. Upgrade any existing user profiles.equipment arrays from legacy slugs to RepDB slugs.

truncate table public.fallback_chains;

insert into public.fallback_chains (from_tag, to_tag, priority) values
  ('barbell', 'dumbbell', 1),
  ('barbell', 'ez_bar', 2),
  ('barbell', 'kettlebell', 3),
  ('dumbbell', 'kettlebell', 1),
  ('dumbbell', 'ez_bar', 2),
  ('cable', 'resistance_band', 1),
  ('cable', 'dumbbell', 2),
  ('smith_machine', 'barbell', 1),
  ('smith_machine', 'dumbbell', 2),
  ('leg_press', 'barbell', 1),
  ('leg_press', 'dumbbell', 2),
  ('hack_squat', 'barbell', 1),
  ('hack_squat', 'dumbbell', 2),
  ('chest_press_machine', 'barbell', 1),
  ('chest_press_machine', 'dumbbell', 2),
  ('pec_deck', 'cable', 1),
  ('pec_deck', 'dumbbell', 2),
  ('chest_fly_machine', 'cable', 1),
  ('chest_fly_machine', 'dumbbell', 2),
  ('shoulder_press_machine', 'barbell', 1),
  ('shoulder_press_machine', 'dumbbell', 2),
  ('seated_row_machine', 'cable', 1),
  ('seated_row_machine', 'barbell', 2),
  ('lat_pulldown_machine', 'cable', 1),
  ('lat_pulldown_machine', 'pull_up_bar', 2),
  ('leg_curl', 'dumbbell', 1),
  ('leg_curl', 'resistance_band', 2),
  ('leg_extension', 'dumbbell', 1),
  ('leg_extension', 'resistance_band', 2),
  ('pull_up_bar', 'suspension_trainer', 1),
  ('pull_up_bar', 'resistance_band', 2),
  ('dip_station', 'rings', 1),
  ('resistance_band', 'loop_band', 1),
  ('resistance_band', 'cable', 2),
  ('loop_band', 'resistance_band', 1),
  ('medicine_ball', 'dumbbell', 1),
  ('stability_ball', 'bodyweight', 1);

-- Upgrade legacy equipment tags stored in profiles.equipment to canonical RepDB slugs
with mapped as (
  select
    p.id,
    array_agg(distinct
      case lower(replace(replace(eq, '-', '_'), ' ', '_'))
        when 'body_only' then 'bodyweight'
        when 'e_z_bar' then 'ez_bar'
        when 'kettlebells' then 'kettlebell'
        when 'bands' then 'resistance_band'
        when 'incline_bench' then 'flat_bench'
        when 'decline_bench' then 'flat_bench'
        when 'preacher_bench' then 'preacher_curl_machine'
        when 'parallel_bars' then 'dip_station'
        when 'suspension_trx' then 'suspension_trainer'
        when 'rowing_machine' then 'rower'
        when 'stairmaster' then 'stair_climber'
        when 'battle_ropes' then 'battle_rope'
        when 'calf_machine' then 'standing_calf_raise_machine'
        when 'ab_machine' then 'ab_crunch_machine'
        when 'chest_press' then 'chest_press_machine'
        when 'pec_fly' then 'pec_deck'
        when 'seated_row' then 'seated_row_machine'
        when 'shoulder_press' then 'shoulder_press_machine'
        when 'back_extension' then 'back_extension_machine'
        when 'thigh_abductor' then 'hip_abduction_machine'
        when 'thigh_adductor' then 'hip_adduction_machine'
        when 'glute_ham_raise' then 'glute_ham_developer'
        when 'triceps_extension_machine' then 'tricep_extension_machine'
        when 'leverage_machine' then 'chest_press_machine'
        when 'reverse_hyper' then 'back_extension_machine'
        when 'landmine' then 'barbell'
        when 'chains' then 'plates'
        when 'rope' then 'cable'
        when 'foam_roll' then 'bodyweight'
        else lower(replace(replace(eq, '-', '_'), ' ', '_'))
      end
    ) as clean_equipment
  from public.profiles p,
       lateral unnest(coalesce(p.equipment, array['bodyweight']::text[])) as eq
  group by p.id
)
update public.profiles p
set equipment = m.clean_equipment
from mapped m
where p.id = m.id
  and p.equipment is distinct from m.clean_equipment;
