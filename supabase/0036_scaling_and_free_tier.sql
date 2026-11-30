-- LiftTrove: Migration 0036 - Free-Tier Scaling & AI Cache Optimizations
-- 1. Keep daily complimentary AI Sparks at 5/day.
-- 2. Add shared ai_critique_cache keyed by normalized workout structure SHA-256 hash.
-- 3. Preserve custom uploaded avatars in profiles when OAuth metadata updates.
-- 4. Ensure key Nano-compute performance indexes exist.

-- 1. Ensure daily AI Sparks default & replenish remain at 5
alter table public.profiles
  alter column ai_credits_remaining set default 5;

update public.profiles
set ai_credits_remaining = 5
where ai_credits_remaining = 3;

create or replace function public.consume_ai_credit(user_uuid uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_credits int;
  v_reset_at timestamptz;
  v_now timestamptz := now();
begin
  select ai_credits_remaining, ai_credits_reset_at
  into v_credits, v_reset_at
  from public.profiles
  where id = user_uuid
  for update;

  if not found then
    return jsonb_build_object('success', false, 'error', 'Profile not found');
  end if;

  -- If reset timestamp has passed, replenish to at least 5 credits and advance reset timestamp by 24 hours
  if v_now >= v_reset_at then
    v_credits := greatest(v_credits, 5);
    v_reset_at := v_now + interval '1 day';
  end if;

  if v_credits <= 0 then
    return jsonb_build_object(
      'success', false,
      'error', 'OUT_OF_CREDITS',
      'remaining', 0,
      'reset_at', v_reset_at
    );
  end if;

  v_credits := v_credits - 1;

  update public.profiles
  set ai_credits_remaining = v_credits,
      ai_credits_reset_at = v_reset_at
  where id = user_uuid;

  return jsonb_build_object(
    'success', true,
    'remaining', v_credits,
    'reset_at', v_reset_at
  );
end;
$$;

-- 2. Shared Program Critique Cache by normalized routine structure hash
create table if not exists public.ai_critique_cache (
  structure_hash text primary key,
  ai_critique jsonb not null,
  ai_summary text,
  created_at timestamptz not null default now()
);

alter table public.ai_critique_cache enable row level security;

drop policy if exists "ai_critique_cache_read" on public.ai_critique_cache;
create policy "ai_critique_cache_read"
  on public.ai_critique_cache
  for select
  to authenticated
  using (true);

drop policy if exists "ai_critique_cache_write" on public.ai_critique_cache;
create policy "ai_critique_cache_write"
  on public.ai_critique_cache
  for insert
  to authenticated
  with check (true);

drop policy if exists "ai_critique_cache_update" on public.ai_critique_cache;
create policy "ai_critique_cache_update"
  on public.ai_critique_cache
  for update
  to authenticated
  using (true)
  with check (true);

-- 3. Preserve custom uploaded bucket avatars when OAuth logins update auth.users metadata
create or replace function public.handle_user_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set
    username = coalesce(nullif(trim(new.raw_user_meta_data->>'username'), ''), username),
    full_name = coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), full_name),
    avatar_url = case
      when coalesce(avatar_url, '') like '%/storage/v1/object/public/avatars/%'
           and coalesce(new.raw_user_meta_data->>'avatar_url', '') not like '%/storage/v1/object/public/avatars/%'
      then avatar_url
      else coalesce(nullif(trim(new.raw_user_meta_data->>'avatar_url'), ''), avatar_url)
    end,
    updated_at = now()
  where id = new.id;
  return new;
end;
$$;

-- 4. Additional Nano-compute performance indexes
create index if not exists idx_workout_programs_public_created
  on public.workout_programs (is_public, created_at desc)
  where is_public = true;

create index if not exists idx_workout_logs_user_completed_desc
  on public.workout_logs (user_id, completed_at desc);

create index if not exists idx_user_exercise_prs_user_ex
  on public.user_exercise_prs (user_id, exercise_id);
