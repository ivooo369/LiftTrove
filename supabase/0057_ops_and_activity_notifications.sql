-- Migration 0057: Operational & Growth Notifications (Auto-Quarantine, Auto-Suspension,
-- Subscription Tier Changes, Throttled AI Outages, New Signups, Account Deletions)
-- Intentionally excludes new public program creation per owner preference.

-- 1. Server-only notification event log (triggers ops-notify webhook on INSERT)
create table if not exists public.app_notifications (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  channel_scope text not null default 'discord',
  severity text not null default 'info',
  title text not null,
  summary text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  discord_notified boolean not null default false,
  email_notified boolean not null default false,
  email_error text,
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'app_notifications_event_type_check' and conrelid = 'public.app_notifications'::regclass
  ) then
    alter table public.app_notifications
      add constraint app_notifications_event_type_check
      check (event_type in (
        'auto_quarantine',
        'auto_suspension',
        'subscription_change',
        'ai_outage',
        'user_signup',
        'account_deleted'
      ));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'app_notifications_scope_check' and conrelid = 'public.app_notifications'::regclass
  ) then
    alter table public.app_notifications
      add constraint app_notifications_scope_check
      check (channel_scope in ('both', 'discord'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'app_notifications_severity_check' and conrelid = 'public.app_notifications'::regclass
  ) then
    alter table public.app_notifications
      add constraint app_notifications_severity_check
      check (severity in ('urgent', 'warning', 'success', 'info'));
  end if;
end $$;

create index if not exists idx_app_notifications_type_created
  on public.app_notifications (event_type, created_at desc);

alter table public.app_notifications enable row level security;
-- No client read/write policies: strictly server/service_role managed.

-- 2. Auto-Quarantine alert when a public program hits 3 distinct reporters
create or replace function public.auto_quarantine_reported_program()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_distinct_reporters int;
  v_title text;
  v_author_id uuid;
  v_author_username text;
begin
  if new.target_type = 'program' and new.program_id is not null then
    select count(distinct user_id)::int into v_distinct_reporters
    from public.reports
    where target_type = 'program'
      and program_id = new.program_id
      and status in ('open', 'action_taken');

    if v_distinct_reporters >= 3 then
      update public.workout_programs
      set is_public = false
      where id = new.program_id
        and is_public = true
      returning title, author_id into v_title, v_author_id;

      if found then
        if v_author_id is not null then
          select username into v_author_username
          from public.profiles
          where id = v_author_id;
        end if;

        insert into public.app_notifications (
          event_type,
          channel_scope,
          severity,
          title,
          summary,
          metadata
        )
        values (
          'auto_quarantine',
          'both',
          'urgent',
          'Program Auto-Quarantined (3+ Reports)',
          format('"%s" was automatically hidden from Discovery after receiving %s distinct reports.', coalesce(v_title, 'Untitled Program'), v_distinct_reporters),
          jsonb_build_object(
            'program_id', new.program_id,
            'program_title', coalesce(v_title, 'Untitled Program'),
            'author_id', v_author_id,
            'author_username', v_author_username,
            'distinct_reporters', v_distinct_reporters
          )
        );
      end if;
    end if;
  end if;

  return new;
end;
$$;

-- 3. Profiles lifecycle alerts:
--    - INSERT -> user_signup (Discord only, includes Athlete # count)
--    - UPDATE subscription_tier changed -> subscription_change (Both Email + Discord)
--    - UPDATE banned_until newly set/extended in future -> auto_suspension (Both Email + Discord)
--    - DELETE -> account_deleted (Discord only)
create or replace function public.notify_profile_lifecycle_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total_users int;
  v_handle text;
begin
  if tg_op = 'INSERT' then
    select count(*)::int into v_total_users from public.profiles;
    v_handle := coalesce(nullif(trim(new.username), ''), nullif(trim(new.full_name), ''), 'New Athlete');

    insert into public.app_notifications (
      event_type,
      channel_scope,
      severity,
      title,
      summary,
      metadata
    )
    values (
      'user_signup',
      'discord',
      'info',
      format('New Athlete Signup (#%s)', v_total_users),
      format('%s joined LiftTrove (Total athletes: %s).', v_handle, v_total_users),
      jsonb_build_object(
        'user_id', new.id,
        'username', new.username,
        'full_name', new.full_name,
        'total_athletes', v_total_users
      )
    );
    return new;
  end if;

  if tg_op = 'UPDATE' then
    v_handle := coalesce(nullif(trim(new.username), ''), nullif(trim(new.full_name), ''), new.id::text);

    if new.subscription_tier is distinct from old.subscription_tier then
      insert into public.app_notifications (
        event_type,
        channel_scope,
        severity,
        title,
        summary,
        metadata
      )
      values (
        'subscription_change',
        'both',
        case when new.subscription_tier in ('pro', 'lifetime') then 'success' else 'warning' end,
        format('Plan Changed: %s -> %s', coalesce(old.subscription_tier, 'free'), coalesce(new.subscription_tier, 'free')),
        format('Athlete %s moved from %s to %s.', v_handle, coalesce(old.subscription_tier, 'free'), coalesce(new.subscription_tier, 'free')),
        jsonb_build_object(
          'user_id', new.id,
          'username', new.username,
          'old_tier', coalesce(old.subscription_tier, 'free'),
          'new_tier', coalesce(new.subscription_tier, 'free')
        )
      );
    end if;

    if new.banned_until is not null
       and new.banned_until > now()
       and (old.banned_until is null or new.banned_until > old.banned_until) then
      insert into public.app_notifications (
        event_type,
        channel_scope,
        severity,
        title,
        summary,
        metadata
      )
      values (
        'auto_suspension',
        'both',
        'urgent',
        format('Account Suspended (Strike %s)', coalesce(new.strike_count, 0)),
        format('Athlete %s was suspended until %s.', v_handle, to_char(new.banned_until at time zone 'UTC', 'YYYY-MM-DD HH24:MI UTC')),
        jsonb_build_object(
          'user_id', new.id,
          'username', new.username,
          'strike_count', coalesce(new.strike_count, 0),
          'banned_until', new.banned_until,
          'avatar_locked', coalesce(new.avatar_locked, false),
          'username_locked', coalesce(new.username_locked, false)
        )
      );
    end if;

    return new;
  end if;

  if tg_op = 'DELETE' then
    v_handle := coalesce(nullif(trim(old.username), ''), nullif(trim(old.full_name), ''), old.id::text);

    insert into public.app_notifications (
      event_type,
      channel_scope,
      severity,
      title,
      summary,
      metadata
    )
    values (
      'account_deleted',
      'discord',
      'warning',
      'Account Deleted',
      format('Athlete account %s (%s tier, %s strikes) was deleted.', v_handle, coalesce(old.subscription_tier, 'free'), coalesce(old.strike_count, 0)),
      jsonb_build_object(
        'user_id', old.id,
        'username', old.username,
        'subscription_tier', coalesce(old.subscription_tier, 'free'),
        'strike_count', coalesce(old.strike_count, 0)
      )
    );
    return old;
  end if;

  return null;
end;
$$;

drop trigger if exists trg_notify_profile_lifecycle_events on public.profiles;
create trigger trg_notify_profile_lifecycle_events
  after insert or update or delete on public.profiles
  for each row execute function public.notify_profile_lifecycle_events();

-- 4. Cross-isolate throttled AI Coach failure alert RPC (max 1 alert per 20 minutes)
create or replace function public.record_ai_outage_alert(
  p_action text default 'unknown',
  p_user_id uuid default null,
  p_status_code integer default 503,
  p_details text default '',
  p_tried_count integer default 0
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  -- Throttle: avoid spamming inbox/Discord during a prolonged Gemini outage (1 alert per 20 min)
  if exists (
    select 1
    from public.app_notifications
    where event_type = 'ai_outage'
      and created_at >= now() - interval '20 minutes'
  ) then
    return false;
  end if;

  insert into public.app_notifications (
    event_type,
    channel_scope,
    severity,
    title,
    summary,
    metadata
  )
  values (
    'ai_outage',
    'both',
    'urgent',
    format('AI Coach Failure (HTTP %s)', coalesce(p_status_code, 503)),
    format('AI action "%s" exhausted %s fallback model(s). Zero Sparks were charged.', coalesce(nullif(trim(p_action), ''), 'unknown'), coalesce(p_tried_count, 0)),
    jsonb_build_object(
      'action', coalesce(p_action, 'unknown'),
      'user_id', p_user_id,
      'status_code', coalesce(p_status_code, 503),
      'tried_count', coalesce(p_tried_count, 0),
      'details', left(coalesce(p_details, ''), 500)
    )
  );

  return true;
end;
$$;

revoke all on function public.record_ai_outage_alert(text, uuid, integer, text, integer) from public, anon, authenticated;
grant execute on function public.record_ai_outage_alert(text, uuid, integer, text, integer) to service_role, postgres;

-- 5. Automatic Database Webhook trigger on public.app_notifications -> Edge Function ops-notify
drop trigger if exists "trg-app-notifications-webhook" on public.app_notifications;
create trigger "trg-app-notifications-webhook"
  after insert on public.app_notifications
  for each row execute function supabase_functions.http_request(
    'https://dusbwvueyoccvifpahyy.supabase.co/functions/v1/ops-notify',
    'POST',
    '{"Content-type":"application/json"}',
    '{}',
    '5000'
  );
