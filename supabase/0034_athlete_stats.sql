-- Migration 0034: Add athlete physical stats (birth_date, height, weight) to profiles
-- These optional fields power:
-- 1. Accurate bodyweight exercise volume calculations (pull-ups, dips, push-ups).
-- 2. Relative strength-to-bodyweight and age-adjusted standards.
-- 3. Personalized AI Coach guidance based on athlete age and stature.

alter table public.profiles
  add column if not exists birth_date date,
  add column if not exists height numeric,
  add column if not exists weight numeric;

comment on column public.profiles.birth_date is 'Optional athlete birth date for age-adjusted standards and recovery';
comment on column public.profiles.height is 'Optional athlete height (stored in cm or inches depending on units)';
comment on column public.profiles.weight is 'Optional athlete body weight (stored in kg or lbs depending on units)';

-- Update handle_new_user function to copy new optional fields from raw_user_meta_data on sign-up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_birth_date date := null;
  v_height numeric := null;
  v_weight numeric := null;
  raw_birth text;
  raw_height text;
  raw_weight text;
begin
  raw_birth := new.raw_user_meta_data->>'birth_date';
  if raw_birth is not null and raw_birth != '' then
    begin
      v_birth_date := raw_birth::date;
    exception when others then
      v_birth_date := null;
    end;
  end if;

  raw_height := new.raw_user_meta_data->>'height';
  if raw_height is not null and raw_height != '' then
    begin
      v_height := raw_height::numeric;
    exception when others then
      v_height := null;
    end;
  end if;

  raw_weight := new.raw_user_meta_data->>'weight';
  if raw_weight is not null and raw_weight != '' then
    begin
      v_weight := raw_weight::numeric;
    exception when others then
      v_weight := null;
    end;
  end if;

  insert into public.profiles (
    id,
    username,
    full_name,
    avatar_url,
    units,
    gender,
    birth_date,
    height,
    weight
  )
  values (
    new.id,
    new.raw_user_meta_data->>'username',
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'avatar_url',
    coalesce(new.raw_user_meta_data->>'units', 'kg'),
    new.raw_user_meta_data->>'gender',
    v_birth_date,
    v_height,
    v_weight
  );
  return new;
end;
$$;
