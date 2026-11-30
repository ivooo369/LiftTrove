-- LiftTrove: Fallback chains for RepDB equipment substitution
-- When preferred equipment unavailable, try next in chain
-- Priority: lower number = higher preference

create table if not exists public.fallback_chains (
  from_tag text not null,
  to_tag text not null,
  priority int not null,
  primary key (from_tag, priority)
);

alter table public.fallback_chains enable row level security;
drop policy if exists "fallback_chains_public_read" on public.fallback_chains;
create policy "fallback_chains_public_read" on public.fallback_chains
  for select using (true);

insert into public.fallback_chains (from_tag, to_tag, priority) values
  -- Barbell chain
  ('barbell', 'dumbbell', 1),
  ('barbell', 'ez_bar', 2),
  ('barbell', 'kettlebell', 3),

  -- Dumbbell chain
  ('dumbbell', 'kettlebell', 1),
  ('dumbbell', 'ez_bar', 2),

  -- Cable chain
  ('cable', 'resistance_band', 1),
  ('cable', 'dumbbell', 2),

  -- Machine chains -> barbell -> dumbbell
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

  -- Rack/bar & bands chains
  ('pull_up_bar', 'suspension_trainer', 1),
  ('pull_up_bar', 'resistance_band', 2),
  ('dip_station', 'rings', 1),
  ('resistance_band', 'loop_band', 1),
  ('resistance_band', 'cable', 2),
  ('loop_band', 'resistance_band', 1),

  -- Specialty
  ('medicine_ball', 'dumbbell', 1),
  ('stability_ball', 'bodyweight', 1)
on conflict (from_tag, priority) do update set to_tag = excluded.to_tag;
