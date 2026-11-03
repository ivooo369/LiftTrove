-- LiftTrove: Fallback chains for equipment substitution
-- When preferred equipment unavailable, try next in chain
-- Priority: lower number = higher preference
-- Bodyweight is NOT in chains - it's a separate last-resort option only

create table if not exists public.fallback_chains (
  from_tag text not null,
  to_tag text not null,
  priority int not null,
  primary key (from_tag, priority)
);

-- Enable RLS (public read)
alter table public.fallback_chains enable row level security;
drop policy if exists "fallback_chains_public_read" on public.fallback_chains;
create policy "fallback_chains_public_read" on public.fallback_chains
  for select using (true);

-- Seed equipment fallback chains
insert into public.fallback_chains (from_tag, to_tag, priority) values
  -- Barbell chain
  ('barbell', 'dumbbell', 1),
  ('barbell', 'e-z-bar', 2),
  ('barbell', 'kettlebells', 3),
  
  -- Dumbbell chain
  ('dumbbell', 'kettlebells', 1),
  ('dumbbell', 'e-z-bar', 2),
  
  -- Cable chain
  ('cable', 'bands', 1),
  ('cable', 'rope', 2),
  
  -- Machine chain (specific machines -> barbell -> dumbbell)
  ('smith-machine', 'barbell', 1),
  ('smith-machine', 'dumbbell', 2),
  ('leg-press', 'barbell', 1),
  ('leg-press', 'dumbbell', 2),
  ('hack-squat', 'barbell', 1),
  ('hack-squat', 'dumbbell', 2),
  ('chest-press', 'barbell', 1),
  ('chest-press', 'dumbbell', 2),
  ('pec-fly', 'cable', 1),
  ('pec-fly', 'dumbbell', 2),
  ('shoulder-press', 'barbell', 1),
  ('shoulder-press', 'dumbbell', 2),
  ('seated-row', 'cable', 1),
  ('seated-row', 'barbell', 2),
  ('leg-curl', 'dumbbell', 1),
  ('leg-curl', 'bands', 2),
  ('leg-extension', 'dumbbell', 1),
  ('leg-extension', 'bands', 2),
  
  -- Bench variations
  ('incline-bench', 'flat-bench', 1),
  ('decline-bench', 'flat-bench', 1),
  ('preacher-bench', 'flat-bench', 1),
  
  -- Rack/bar variations
  ('pull-up-bar', 'suspension-trx', 1),
  ('pull-up-bar', 'bands', 2),
  ('dip-station', 'parallel-bars', 1),
  ('parallel-bars', 'dip-station', 1),
  
  -- Bands chain
  ('bands', 'cable', 1),
  
  -- Specialty (no bodyweight fallback)
  ('medicine-ball', 'dumbbell', 1),
  ('stability-ball', 'bodyweight', 1)
on conflict (from_tag, priority) do nothing;

-- Verify
-- select from_tag, string_agg(to_tag, ' -> ' order by priority) as chain from fallback_chains group by from_tag;