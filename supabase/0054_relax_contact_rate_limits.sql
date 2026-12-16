-- Migration 0054: Balance contact form rate limits (avoid blocking shared networks / normal testing while still stopping floods)

create or replace function public.submit_contact_message(
  p_user_id uuid default null,
  p_sender_name text default '',
  p_sender_email text default '',
  p_category text default 'question',
  p_subject text default '',
  p_message text default '',
  p_page_context text default null,
  p_ip_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_name text := trim(coalesce(p_sender_name, ''));
  v_email text := lower(trim(coalesce(p_sender_email, '')));
  v_category text := lower(trim(coalesce(p_category, 'question')));
  v_subject text := trim(coalesce(p_subject, ''));
  v_message text := trim(coalesce(p_message, ''));
  v_context text := nullif(left(trim(coalesce(p_page_context, '')), 200), '');
  v_ip_hash text := nullif(trim(coalesce(p_ip_hash, '')), '');

  v_ip_hour_count int := 0;
  v_ip_hour_oldest timestamptz;
  v_ip_day_count int := 0;
  v_ip_day_oldest timestamptz;

  v_email_cooldown_latest timestamptz;
  v_email_day_count int := 0;
  v_email_day_oldest timestamptz;

  v_user_day_count int := 0;
  v_user_day_oldest timestamptz;
  v_banned_until timestamptz;

  v_url_count int := 0;
  v_retry_seconds int;
  v_inserted_id uuid;
begin
  if current_user in ('authenticated', 'anon') then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    return jsonb_build_object('allowed', false, 'error', 'INVALID_INPUT', 'message', 'Please enter a valid name (2-80 characters).');
  end if;

  if v_email !~* '^[^\s@]+@[^\s@]+\.[^\s@]+$' or char_length(v_email) > 160 then
    return jsonb_build_object('allowed', false, 'error', 'INVALID_INPUT', 'message', 'Please enter a valid email address.');
  end if;

  if v_category not in ('question', 'bug', 'account', 'billing', 'feature', 'other') then
    v_category := 'other';
  end if;

  if char_length(v_subject) < 3 or char_length(v_subject) > 140 then
    return jsonb_build_object('allowed', false, 'error', 'INVALID_INPUT', 'message', 'Subject must be between 3 and 140 characters.');
  end if;

  if char_length(v_message) < 1 or char_length(v_message) > 3000 then
    return jsonb_build_object('allowed', false, 'error', 'INVALID_INPUT', 'message', 'Message cannot be empty or exceed 3,000 characters.');
  end if;

  -- Block link-spam messages containing more than 3 URLs
  select count(*)::int into v_url_count
  from regexp_matches(v_subject || ' ' || v_message, '(https?://|www\.)', 'gi');
  if v_url_count > 3 then
    return jsonb_build_object('allowed', false, 'error', 'SPAM_BLOCKED', 'message', 'Too many links in message. Please include at most 3 links.');
  end if;

  -- Check signed-in user limits (max 8/24h, or 1/24h if suspended)
  if p_user_id is not null then
    select banned_until into v_banned_until
    from public.profiles
    where id = p_user_id;

    select count(*)::int, min(created_at)
    into v_user_day_count, v_user_day_oldest
    from public.contact_messages
    where user_id = p_user_id
      and created_at >= v_now - interval '24 hours';

    if v_banned_until is not null and v_banned_until > v_now and v_user_day_count >= 1 then
      v_retry_seconds := greatest(1, ceil(extract(epoch from ((v_user_day_oldest + interval '24 hours') - v_now)))::int);
      return jsonb_build_object(
        'allowed', false,
        'error', 'RATE_LIMITED',
        'retry_after_seconds', v_retry_seconds,
        'message', 'You have already sent a message today. Please wait before sending another.'
      );
    end if;

    if v_user_day_count >= 8 then
      v_retry_seconds := greatest(1, ceil(extract(epoch from ((v_user_day_oldest + interval '24 hours') - v_now)))::int);
      return jsonb_build_object(
        'allowed', false,
        'error', 'RATE_LIMITED',
        'retry_after_seconds', v_retry_seconds,
        'message', 'Daily contact limit reached (8 messages per 24 hours). Please try again later.'
      );
    end if;
  end if;

  -- Email cooldown (1 per 60 seconds) and daily cap (5 per 24 hours per email)
  select
    max(created_at) filter (where created_at >= v_now - interval '1 minute'),
    count(*) filter (where created_at >= v_now - interval '24 hours')::int,
    min(created_at) filter (where created_at >= v_now - interval '24 hours')
  into v_email_cooldown_latest, v_email_day_count, v_email_day_oldest
  from public.contact_messages
  where lower(sender_email) = v_email
    and created_at >= v_now - interval '24 hours';

  if v_email_cooldown_latest is not null then
    v_retry_seconds := greatest(1, ceil(extract(epoch from ((v_email_cooldown_latest + interval '1 minute') - v_now)))::int);
    return jsonb_build_object(
      'allowed', false,
      'error', 'RATE_LIMITED',
      'retry_after_seconds', v_retry_seconds,
      'message', format('Please wait %s seconds before sending another message.', v_retry_seconds)
    );
  end if;

  if v_email_day_count >= 5 then
    v_retry_seconds := greatest(1, ceil(extract(epoch from ((v_email_day_oldest + interval '24 hours') - v_now)))::int);
    return jsonb_build_object(
      'allowed', false,
      'error', 'RATE_LIMITED',
      'retry_after_seconds', v_retry_seconds,
      'message', 'You have reached the daily message limit for this email address (5 per 24 hours).'
    );
  end if;

  -- IP hash limit (15 per hour, 30 per 24 hours to support shared Wi-Fi / CGNAT while stopping floods)
  if v_ip_hash is not null then
    select
      count(*) filter (where created_at >= v_now - interval '1 hour')::int,
      min(created_at) filter (where created_at >= v_now - interval '1 hour'),
      count(*)::int,
      min(created_at)
    into v_ip_hour_count, v_ip_hour_oldest, v_ip_day_count, v_ip_day_oldest
    from public.contact_messages
    where ip_hash = v_ip_hash
      and created_at >= v_now - interval '24 hours';

    if v_ip_hour_count >= 15 then
      v_retry_seconds := greatest(1, ceil(extract(epoch from ((v_ip_hour_oldest + interval '1 hour') - v_now)))::int);
      return jsonb_build_object(
        'allowed', false,
        'error', 'RATE_LIMITED',
        'retry_after_seconds', v_retry_seconds,
        'message', 'Too many contact requests from your network. Please wait before trying again.'
      );
    end if;

    if v_ip_day_count >= 30 then
      v_retry_seconds := greatest(1, ceil(extract(epoch from ((v_ip_day_oldest + interval '24 hours') - v_now)))::int);
      return jsonb_build_object(
        'allowed', false,
        'error', 'RATE_LIMITED',
        'retry_after_seconds', v_retry_seconds,
        'message', 'Daily contact limit reached from your network. Please try again tomorrow.'
      );
    end if;
  end if;

  insert into public.contact_messages (
    user_id,
    sender_name,
    sender_email,
    category,
    subject,
    message,
    page_context,
    ip_hash,
    status
  )
  values (
    p_user_id,
    v_name,
    v_email,
    v_category,
    v_subject,
    v_message,
    v_context,
    v_ip_hash,
    'open'
  )
  returning id into v_inserted_id;

  return jsonb_build_object(
    'allowed', true,
    'id', v_inserted_id,
    'created_at', v_now
  );
end;
$$;
