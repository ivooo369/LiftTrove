-- Migration 0051: Contact / Support messages table + anti-spam server rate limiting

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  sender_name text not null,
  sender_email text not null,
  category text not null default 'question',
  subject text not null,
  message text not null,
  page_context text,
  ip_hash text,
  status text not null default 'open',
  discord_notified boolean not null default false,
  email_notified boolean not null default false,
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'contact_messages_category_check' and conrelid = 'public.contact_messages'::regclass
  ) then
    alter table public.contact_messages
      add constraint contact_messages_category_check
      check (category in ('question', 'bug', 'account', 'billing', 'feature', 'other'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'contact_messages_status_check' and conrelid = 'public.contact_messages'::regclass
  ) then
    alter table public.contact_messages
      add constraint contact_messages_status_check
      check (status in ('open', 'replied', 'resolved', 'spam'));
  end if;
end $$;

create index if not exists idx_contact_messages_created
  on public.contact_messages (created_at desc);

create index if not exists idx_contact_messages_ip_created
  on public.contact_messages (ip_hash, created_at desc)
  where ip_hash is not null;

create index if not exists idx_contact_messages_email_created
  on public.contact_messages (lower(sender_email), created_at desc);

create index if not exists idx_contact_messages_user_created
  on public.contact_messages (user_id, created_at desc)
  where user_id is not null;

alter table public.contact_messages enable row level security;

-- Signed-in users can only view their own contact submissions; writes go exclusively through Edge Function (service_role)
drop policy if exists "contact_messages_own_read" on public.contact_messages;
create policy "contact_messages_own_read"
  on public.contact_messages
  for select using (auth.uid() = user_id);

-- Atomic server-side validation, spam/rate-limit check, and insert (service_role only)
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

  if char_length(v_message) < 10 or char_length(v_message) > 3000 then
    return jsonb_build_object('allowed', false, 'error', 'INVALID_INPUT', 'message', 'Message must be between 10 and 3,000 characters.');
  end if;

  -- Block link-spam messages containing more than 3 URLs
  select count(*)::int into v_url_count
  from regexp_matches(v_subject || ' ' || v_message, '(https?://|www\.)', 'gi');
  if v_url_count > 3 then
    return jsonb_build_object('allowed', false, 'error', 'SPAM_BLOCKED', 'message', 'Too many links in message. Please include at most 3 links.');
  end if;

  -- Check suspended user limit (allow at most 1 appeal/message per 24h)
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

    if v_user_day_count >= 5 then
      v_retry_seconds := greatest(1, ceil(extract(epoch from ((v_user_day_oldest + interval '24 hours') - v_now)))::int);
      return jsonb_build_object(
        'allowed', false,
        'error', 'RATE_LIMITED',
        'retry_after_seconds', v_retry_seconds,
        'message', 'Daily contact limit reached (5 messages per 24 hours). Please try again later.'
      );
    end if;
  end if;

  -- Email cooldown (1 per 2 minutes) and daily cap (3 per 24 hours per email)
  select
    max(created_at) filter (where created_at >= v_now - interval '2 minutes'),
    count(*) filter (where created_at >= v_now - interval '24 hours')::int,
    min(created_at) filter (where created_at >= v_now - interval '24 hours')
  into v_email_cooldown_latest, v_email_day_count, v_email_day_oldest
  from public.contact_messages
  where lower(sender_email) = v_email
    and created_at >= v_now - interval '24 hours';

  if v_email_cooldown_latest is not null then
    v_retry_seconds := greatest(1, ceil(extract(epoch from ((v_email_cooldown_latest + interval '2 minutes') - v_now)))::int);
    return jsonb_build_object(
      'allowed', false,
      'error', 'RATE_LIMITED',
      'retry_after_seconds', v_retry_seconds,
      'message', format('Please wait %s seconds before sending another message.', v_retry_seconds)
    );
  end if;

  if v_email_day_count >= 3 then
    v_retry_seconds := greatest(1, ceil(extract(epoch from ((v_email_day_oldest + interval '24 hours') - v_now)))::int);
    return jsonb_build_object(
      'allowed', false,
      'error', 'RATE_LIMITED',
      'retry_after_seconds', v_retry_seconds,
      'message', 'You have reached the daily message limit for this email address (3 per 24 hours).'
    );
  end if;

  -- IP hash limit (3 per hour, 6 per 24 hours)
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

    if v_ip_hour_count >= 3 then
      v_retry_seconds := greatest(1, ceil(extract(epoch from ((v_ip_hour_oldest + interval '1 hour') - v_now)))::int);
      return jsonb_build_object(
        'allowed', false,
        'error', 'RATE_LIMITED',
        'retry_after_seconds', v_retry_seconds,
        'message', 'Too many contact requests from your network. Please wait before trying again.'
      );
    end if;

    if v_ip_day_count >= 6 then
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

revoke all on function public.submit_contact_message(uuid, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_contact_message(uuid, text, text, text, text, text, text, text) to service_role, postgres;
