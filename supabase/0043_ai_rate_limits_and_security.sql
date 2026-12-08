-- Migration 0043: Server-side sliding-window AI rate limits (minute / hour / day),
-- atomic pre-call quota reservation & failure refund RPCs, and lock down client-editable credit columns.

-- 1. Extend profile protection trigger so clients cannot tamper with subscription_tier OR ai_credits directly.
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
    elsif tg_op = 'UPDATE' then
      if new.subscription_tier is distinct from old.subscription_tier
         or new.ai_credits_remaining is distinct from old.ai_credits_remaining
         or new.ai_credits_reset_at is distinct from old.ai_credits_reset_at then
        raise exception 'Server-managed profile fields cannot be updated directly' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_subscription_tier on public.profiles;
drop trigger if exists trg_protect_profile_server_fields on public.profiles;
create trigger trg_protect_profile_server_fields
  before insert or update on public.profiles
  for each row execute function public.protect_profile_server_fields();

-- 2. Sliding-window event log for AI requests (service / SECURITY DEFINER RPC access only).
create table if not exists public.ai_request_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  action text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_request_events_user_created
  on public.ai_request_events (user_id, created_at desc);

alter table public.ai_request_events enable row level security;

-- 3. Atomic pre-call rate-limit check & quota reservation.
-- Pro limits: 20/min, 120/hr, 300/24h (0 Sparks deducted).
-- Free limits: 10/min, 60/hr, 100/24h burst guard + 5 daily Sparks (24h rolling +1 refill).
create or replace function public.reserve_ai_quota(
  p_user_uuid uuid,
  p_action text default 'unknown'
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
  v_now timestamptz := now();

  v_min_limit int;
  v_hour_limit int;
  v_day_limit int;

  v_min_count int;
  v_hour_count int;
  v_day_count int;
  v_min_oldest timestamptz;
  v_hour_oldest timestamptz;
  v_day_oldest timestamptz;

  v_retry_seconds int;
  v_window_reset timestamptz;
  v_event_id bigint;
begin
  if current_user in ('authenticated', 'anon')
     and (auth.uid() is null or auth.uid() <> p_user_uuid) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  select subscription_tier, ai_credits_remaining, ai_credits_reset_at
  into v_tier, v_credits, v_reset_at
  from public.profiles
  where id = p_user_uuid
  for update;

  if not found then
    return jsonb_build_object('allowed', false, 'error', 'Profile not found');
  end if;

  v_is_pro := (v_tier = 'pro');

  if v_is_pro then
    v_min_limit := 20;
    v_hour_limit := 120;
    v_day_limit := 300;
  else
    v_min_limit := 10;
    v_hour_limit := 60;
    v_day_limit := 100;
  end if;

  -- Prune expired >24h events for this user so the table stays compact.
  delete from public.ai_request_events
  where user_id = p_user_uuid
    and created_at < v_now - interval '24 hours';

  select
    count(*) filter (where created_at >= v_now - interval '1 minute')::int,
    min(created_at) filter (where created_at >= v_now - interval '1 minute'),
    count(*) filter (where created_at >= v_now - interval '1 hour')::int,
    min(created_at) filter (where created_at >= v_now - interval '1 hour'),
    count(*)::int,
    min(created_at)
  into
    v_min_count, v_min_oldest,
    v_hour_count, v_hour_oldest,
    v_day_count, v_day_oldest
  from public.ai_request_events
  where user_id = p_user_uuid
    and created_at >= v_now - interval '24 hours';

  if v_min_count >= v_min_limit then
    v_window_reset := v_min_oldest + interval '1 minute';
    v_retry_seconds := greatest(1, ceil(extract(epoch from (v_window_reset - v_now)))::int);
    return jsonb_build_object(
      'allowed', false,
      'error', 'RATE_LIMITED',
      'window', 'minute',
      'limit', v_min_limit,
      'retry_after_seconds', v_retry_seconds,
      'reset_at', v_window_reset,
      'is_pro', v_is_pro
    );
  end if;

  if v_hour_count >= v_hour_limit then
    v_window_reset := v_hour_oldest + interval '1 hour';
    v_retry_seconds := greatest(1, ceil(extract(epoch from (v_window_reset - v_now)))::int);
    return jsonb_build_object(
      'allowed', false,
      'error', 'RATE_LIMITED',
      'window', 'hour',
      'limit', v_hour_limit,
      'retry_after_seconds', v_retry_seconds,
      'reset_at', v_window_reset,
      'is_pro', v_is_pro
    );
  end if;

  if v_day_count >= v_day_limit then
    v_window_reset := v_day_oldest + interval '24 hours';
    v_retry_seconds := greatest(1, ceil(extract(epoch from (v_window_reset - v_now)))::int);
    return jsonb_build_object(
      'allowed', false,
      'error', 'RATE_LIMITED',
      'window', 'day',
      'limit', v_day_limit,
      'retry_after_seconds', v_retry_seconds,
      'reset_at', v_window_reset,
      'is_pro', v_is_pro
    );
  end if;

  if not v_is_pro then
    if v_credits < 5 and v_now >= v_reset_at then
      v_credits := least(5, v_credits + floor(extract(epoch from (v_now - v_reset_at)) / 86400)::int + 1);
      v_reset_at := v_now + interval '1 day';
    elsif v_credits >= 5 then
      v_reset_at := v_now + interval '1 day';
    end if;

    if v_credits <= 0 then
      return jsonb_build_object(
        'allowed', false,
        'error', 'OUT_OF_CREDITS',
        'remaining', 0,
        'reset_at', v_reset_at,
        'is_pro', false
      );
    end if;

    v_credits := v_credits - 1;
    update public.profiles
    set ai_credits_remaining = v_credits,
        ai_credits_reset_at = v_reset_at
    where id = p_user_uuid;
  end if;

  insert into public.ai_request_events (user_id, action, created_at)
  values (p_user_uuid, coalesce(nullif(trim(p_action), ''), 'unknown'), v_now)
  returning id into v_event_id;

  return jsonb_build_object(
    'allowed', true,
    'is_pro', v_is_pro,
    'event_id', v_event_id,
    'credits_remaining', case when v_is_pro then null else v_credits end,
    'reset_at', case when v_is_pro then null else v_reset_at end,
    'limits', jsonb_build_object(
      'minute', jsonb_build_object('limit', v_min_limit, 'remaining', greatest(0, v_min_limit - (v_min_count + 1))),
      'hour', jsonb_build_object('limit', v_hour_limit, 'remaining', greatest(0, v_hour_limit - (v_hour_count + 1))),
      'day', jsonb_build_object('limit', v_day_limit, 'remaining', greatest(0, v_day_limit - (v_day_count + 1)))
    )
  );
end;
$$;

-- 4. Refund RPC called only by backend service_role when all upstream AI models fail.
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
    set ai_credits_remaining = ai_credits_remaining + 1
    where id = p_user_uuid
      and subscription_tier <> 'pro'
    returning ai_credits_remaining into v_credits;
  end if;

  return jsonb_build_object(
    'refunded', true,
    'credits_remaining', v_credits
  );
end;
$$;

revoke all on function public.refund_ai_quota(uuid, bigint, boolean) from public, anon, authenticated;
grant execute on function public.refund_ai_quota(uuid, bigint, boolean) to service_role;

-- Lock down legacy consume_ai_credit RPC so it cannot be abused directly by clients.
revoke all on function public.consume_ai_credit(uuid) from public, anon, authenticated;
grant execute on function public.consume_ai_credit(uuid) to service_role;
