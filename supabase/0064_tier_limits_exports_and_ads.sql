-- Migration 0064: Free vs Pro tier limits, archived program slot management, and rewarded ad Spark claims
-- Implements:
--   1. profiles.ad_cooldown_until (60s global cooldown across rewarded ad claims, protected from client tampering)
--   2. workout_programs.is_archived + server-side 3-active-program limit for Free users (Pro/Lifetime unlimited)
--   3. claim_rewarded_ad_spark() RPC (1 Ad = +1 permanent banked Spark, 60s global cooldown, Pro bypassed)
--   4. get_program_slot_status() RPC + preserve banked Sparks > 5 in refund_ai_quota()

-- 1. Rewarded ad cooldown tracking on profiles
alter table public.profiles
  add column if not exists ad_cooldown_until timestamptz;

comment on column public.profiles.ad_cooldown_until is 'Timestamp until the user must wait before claiming another rewarded video ad Spark';

-- Re-declare profile tamper protection trigger including ad_cooldown_until
create or replace function public.protect_profile_server_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.subscription_tier := 'free';
      new.ai_credits_remaining := 5;
      new.ai_credits_reset_at := now() + interval '1 day';
      new.ad_cooldown_until := null;
      new.avatar_locked := false;
      new.username_locked := false;
      new.strike_count := 0;
      new.banned_until := null;
      new.moderation_note := null;
    elsif tg_op = 'UPDATE' then
      if new.subscription_tier is distinct from old.subscription_tier
         or new.ai_credits_remaining is distinct from old.ai_credits_remaining
         or new.ai_credits_reset_at is distinct from old.ai_credits_reset_at
         or new.ad_cooldown_until is distinct from old.ad_cooldown_until
         or new.avatar_locked is distinct from old.avatar_locked
         or new.username_locked is distinct from old.username_locked
         or new.strike_count is distinct from old.strike_count
         or new.banned_until is distinct from old.banned_until
         or new.moderation_note is distinct from old.moderation_note then
        raise exception 'Server-managed profile fields cannot be updated directly' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- 2. Program archive flag + server-side 3-active-program limit for Free tier
alter table public.workout_programs
  add column if not exists is_archived boolean not null default false;

create index if not exists workout_programs_author_active_idx
  on public.workout_programs (author_id, is_archived)
  where is_archived = false;

comment on column public.workout_programs.is_archived is 'Archived programs stay viewable & keep logs, but do not consume a Free-tier 3 active program slot';

create or replace function public.enforce_free_program_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tier text;
  v_active_count int;
  v_needs_slot boolean := false;
begin
  -- Only restrict authenticated/client mutations when a program is active (not archived)
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_needs_slot := (coalesce(new.is_archived, false) = false);
  elsif tg_op = 'UPDATE' then
    -- Only check the slot limit when restoring an archived program to active.
    -- Existing >3 libraries from downgraded users can still be viewed, edited, archived, or deleted.
    v_needs_slot := (coalesce(old.is_archived, false) = true and coalesce(new.is_archived, false) = false);
  end if;

  if not v_needs_slot then
    return new;
  end if;

  select subscription_tier
  into v_tier
  from public.profiles
  where id = new.author_id;

  if coalesce(v_tier, 'free') in ('pro', 'lifetime') then
    return new;
  end if;

  select count(*)::int
  into v_active_count
  from public.workout_programs
  where author_id = new.author_id
    and coalesce(is_archived, false) = false
    and (tg_op = 'INSERT' or id <> new.id);

  if v_active_count >= 3 then
    raise exception 'FREE_PROGRAM_LIMIT_REACHED: Free accounts can keep up to 3 active workout programs. Upgrade to Pro for unlimited programs, or archive/delete an older program to make room.'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_free_program_limit on public.workout_programs;
create trigger trg_enforce_free_program_limit
  before insert or update on public.workout_programs
  for each row execute function public.enforce_free_program_limit();

-- Lightweight status helper for UI program quota badges
create or replace function public.get_program_slot_status(
  p_user_uuid uuid default auth.uid()
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tier text;
  v_is_pro boolean;
  v_active_count int;
  v_archived_count int;
begin
  if current_user in ('authenticated', 'anon')
     and (auth.uid() is null or auth.uid() <> p_user_uuid) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  select coalesce(subscription_tier, 'free')
  into v_tier
  from public.profiles
  where id = p_user_uuid;

  v_is_pro := (v_tier in ('pro', 'lifetime'));

  select
    count(*) filter (where coalesce(is_archived, false) = false)::int,
    count(*) filter (where coalesce(is_archived, false) = true)::int
  into v_active_count, v_archived_count
  from public.workout_programs
  where author_id = p_user_uuid;

  return jsonb_build_object(
    'is_pro', v_is_pro,
    'subscription_tier', coalesce(v_tier, 'free'),
    'active_count', coalesce(v_active_count, 0),
    'archived_count', coalesce(v_archived_count, 0),
    'max_active', case when v_is_pro then null else 3 end
  );
end;
$$;

revoke all on function public.get_program_slot_status(uuid) from public, anon;
grant execute on function public.get_program_slot_status(uuid) to authenticated, service_role;

-- 3. Preserve banked Sparks above 5 when refunding failed AI calls
create or replace function public.refund_ai_quota(
  p_user_uuid uuid,
  p_event_id bigint default null,
  p_refund_credit boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_credits int;
begin
  if current_user in ('authenticated', 'anon') then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  if p_event_id is not null then
    delete from public.ai_request_events
    where id = p_event_id
      and user_id = p_user_uuid;
  end if;

  if p_refund_credit then
    update public.profiles
    set ai_credits_remaining = least(999, ai_credits_remaining + 1)
    where id = p_user_uuid
      and subscription_tier not in ('pro', 'lifetime')
    returning ai_credits_remaining into v_credits;
  end if;

  return jsonb_build_object(
    'refunded', true,
    'credits_remaining', v_credits
  );
end;
$$;

-- 4. Rewarded Ad Spark claim RPC (1 Ad = +1 permanent banked Spark, 60s global cooldown)
create or replace function public.claim_rewarded_ad_spark(
  p_user_uuid uuid default auth.uid()
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tier text;
  v_is_pro boolean;
  v_credits int;
  v_reset_at timestamptz;
  v_cooldown_until timestamptz;
  v_now timestamptz := now();
  v_retry_seconds int;
begin
  if current_user in ('authenticated', 'anon')
     and (auth.uid() is null or auth.uid() <> p_user_uuid) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  select subscription_tier, ai_credits_remaining, ai_credits_reset_at, ad_cooldown_until
  into v_tier, v_credits, v_reset_at, v_cooldown_until
  from public.profiles
  where id = p_user_uuid
  for update;

  if not found then
    return jsonb_build_object('granted', false, 'error', 'Profile not found');
  end if;

  v_is_pro := (v_tier in ('pro', 'lifetime'));

  if v_is_pro then
    return jsonb_build_object(
      'granted', false,
      'is_pro', true,
      'subscription_tier', coalesce(v_tier, 'pro'),
      'error', 'PRO_UNLIMITED',
      'credits_remaining', null
    );
  end if;

  -- Apply any earned 24h daily refill before granting the ad bonus
  if v_credits < 5 and v_reset_at is not null and v_now >= v_reset_at then
    v_credits := least(5, v_credits + floor(extract(epoch from (v_now - v_reset_at)) / 86400)::int + 1);
    v_reset_at := v_now + interval '1 day';
  end if;

  -- Enforce 60-second global cooldown across devices/sessions
  if v_cooldown_until is not null and v_cooldown_until > v_now then
    v_retry_seconds := greatest(1, ceil(extract(epoch from (v_cooldown_until - v_now)))::int);
    return jsonb_build_object(
      'granted', false,
      'is_pro', false,
      'error', 'AD_COOLDOWN_ACTIVE',
      'retry_after_seconds', v_retry_seconds,
      'cooldown_until', v_cooldown_until,
      'credits_remaining', v_credits,
      'reset_at', v_reset_at
    );
  end if;

  v_credits := least(999, v_credits + 1);
  v_cooldown_until := v_now + interval '60 seconds';

  update public.profiles
  set ai_credits_remaining = v_credits,
      ai_credits_reset_at = v_reset_at,
      ad_cooldown_until = v_cooldown_until
  where id = p_user_uuid;

  return jsonb_build_object(
    'granted', true,
    'is_pro', false,
    'subscription_tier', coalesce(v_tier, 'free'),
    'credits_remaining', v_credits,
    'reset_at', v_reset_at,
    'cooldown_until', v_cooldown_until
  );
end;
$$;

revoke all on function public.claim_rewarded_ad_spark(uuid) from public, anon;
grant execute on function public.claim_rewarded_ad_spark(uuid) to authenticated, service_role;
