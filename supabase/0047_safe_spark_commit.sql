-- Migration 0047: Two-phase AI Spark quota verification & commit
-- Guarantees failed / timed-out AI generations or imports NEVER lose a user's Spark.

-- 1. Pre-flight check & rate-limit lock WITHOUT decrementing ai_credits_remaining yet.
create or replace function public.check_ai_quota(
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

  v_is_pro := (v_tier in ('pro', 'lifetime'));

  if v_is_pro then
    v_min_limit := 20;
    v_hour_limit := 120;
    v_day_limit := 300;
  else
    v_min_limit := 10;
    v_hour_limit := 60;
    v_day_limit := 100;
  end if;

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
    if v_credits < 5 and v_reset_at is not null and v_now >= v_reset_at then
      v_credits := least(5, v_credits + floor(extract(epoch from (v_now - v_reset_at)) / 86400)::int + 1);
      v_reset_at := v_now + interval '1 day';
      update public.profiles
      set ai_credits_remaining = v_credits,
          ai_credits_reset_at = v_reset_at
      where id = p_user_uuid;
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
  end if;

  insert into public.ai_request_events (user_id, action, created_at)
  values (p_user_uuid, coalesce(nullif(trim(p_action), ''), 'unknown'), v_now)
  returning id into v_event_id;

  return jsonb_build_object(
    'allowed', true,
    'is_pro', v_is_pro,
    'subscription_tier', coalesce(v_tier, 'free'),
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

-- 2. Deduct 1 Spark ONLY after the upstream AI / generation action actually succeeds.
create or replace function public.commit_ai_credit(
  p_user_uuid uuid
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
    return jsonb_build_object('is_pro', false, 'credits_remaining', null, 'reset_at', null);
  end if;

  v_is_pro := (v_tier in ('pro', 'lifetime'));

  if not v_is_pro then
    if v_credits < 5 and v_reset_at is not null and v_now >= v_reset_at then
      v_credits := least(5, v_credits + floor(extract(epoch from (v_now - v_reset_at)) / 86400)::int + 1);
      v_reset_at := v_now + interval '1 day';
    elsif v_credits >= 5 or v_reset_at is null then
      v_reset_at := v_now + interval '1 day';
    end if;

    v_credits := greatest(0, v_credits - 1);

    update public.profiles
    set ai_credits_remaining = v_credits,
        ai_credits_reset_at = v_reset_at
    where id = p_user_uuid;
  end if;

  return jsonb_build_object(
    'is_pro', v_is_pro,
    'subscription_tier', coalesce(v_tier, 'free'),
    'credits_remaining', case when v_is_pro then null else v_credits end,
    'reset_at', case when v_is_pro then null else v_reset_at end
  );
end;
$$;

revoke all on function public.check_ai_quota(uuid, text) from public, anon;
grant execute on function public.check_ai_quota(uuid, text) to authenticated, service_role;

revoke all on function public.commit_ai_credit(uuid) from public, anon;
grant execute on function public.commit_ai_credit(uuid) to authenticated, service_role;
