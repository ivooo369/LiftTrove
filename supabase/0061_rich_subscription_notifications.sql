-- Migration 0061: Enrich subscription_change notifications with exact plan & pricing
-- (Pro Monthly $4.99/mo, Pro Annual $29.99/yr, Lifetime Pro $59.99) and notify on
-- same-tier switches, scheduled cancellations, resumes, and past-due billing issues.

create or replace function public.format_subscription_plan_label(p_plan_key text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case lower(coalesce(trim(p_plan_key), ''))
    when 'monthly' then 'Pro (Monthly $4.99/mo)'
    when 'annual' then 'Pro (Annual $29.99/yr)'
    when 'lifetime' then 'Lifetime Pro ($59.99)'
    when '' then 'free'
    else lower(trim(p_plan_key))
  end;
$$;

create or replace function public.notify_profile_lifecycle_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total_users int;
  v_handle text;
  v_sub record;
  v_old_tier text;
  v_new_tier text;
  v_old_label text;
  v_new_label text;
  v_via text;
  v_title text;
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
      v_old_tier := coalesce(old.subscription_tier, 'free');
      v_new_tier := coalesce(new.subscription_tier, 'free');

      select
        s.plan_key,
        s.provider,
        s.store,
        s.status,
        s.cancel_at_period_end,
        s.current_period_end
      into v_sub
      from public.subscriptions s
      where s.user_id = new.id
      order by
        case
          when s.plan_key = 'lifetime' and s.status = 'active' then 0
          when s.status in ('active', 'trialing', 'past_due') then 1
          when s.status = 'canceled' and s.current_period_end > now() then 2
          else 3
        end asc,
        s.updated_at desc
      limit 1;

      v_old_label := case
        when v_old_tier = 'pro' and v_sub.plan_key in ('monthly', 'annual') and v_new_tier = 'free'
          then public.format_subscription_plan_label(v_sub.plan_key)
        when v_old_tier = 'lifetime'
          then public.format_subscription_plan_label('lifetime')
        else v_old_tier
      end;

      v_new_label := case
        when v_new_tier = 'lifetime'
          then public.format_subscription_plan_label('lifetime')
        when v_new_tier = 'pro' and v_sub.plan_key in ('monthly', 'annual')
          then public.format_subscription_plan_label(v_sub.plan_key)
        else v_new_tier
      end;

      v_via := case
        when v_sub.provider is not null
          then format(' via %s (%s)', initcap(v_sub.provider), coalesce(v_sub.store, 'web'))
        else ''
      end;

      v_title := case
        when v_new_tier in ('pro', 'lifetime')
          then format('Plan Upgraded: %s -> %s', v_old_label, v_new_label)
        else format('Plan Ended: %s -> %s', v_old_label, v_new_label)
      end;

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
        case when v_new_tier in ('pro', 'lifetime') then 'success' else 'warning' end,
        v_title,
        format('Athlete %s moved from %s to %s%s.', v_handle, v_old_label, v_new_label, v_via),
        jsonb_build_object(
          'user_id', new.id,
          'username', new.username,
          'plan', v_new_label,
          'old_tier', v_old_tier,
          'new_tier', v_new_tier,
          'provider', v_sub.provider,
          'store', v_sub.store,
          'billing_status', v_sub.status,
          'renews_or_ends_at', v_sub.current_period_end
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

-- Notify on subscription switches (Monthly <-> Annual), scheduled cancellations,
-- resumes, and past-due payment issues even when profiles.subscription_tier remains 'pro'.
create or replace function public.notify_subscription_state_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_handle text;
  v_username text;
  v_old_label text;
  v_new_label text;
  v_title text;
  v_summary text;
  v_severity text := 'info';
begin
  -- Skip if notify_profile_lifecycle_events already emitted a subscription_change in this transaction
  if exists (
    select 1
    from public.app_notifications n
    where n.event_type = 'subscription_change'
      and n.created_at = now()
      and n.metadata ->> 'user_id' = new.user_id::text
  ) then
    return new;
  end if;

  v_old_label := public.format_subscription_plan_label(old.plan_key);
  v_new_label := public.format_subscription_plan_label(new.plan_key);

  if old.plan_key is distinct from new.plan_key
     and old.plan_key in ('monthly', 'annual')
     and new.plan_key in ('monthly', 'annual') then
    v_severity := 'success';
    v_title := format('Plan Switched: %s -> %s', v_old_label, v_new_label);
    v_summary := format('%s switched from %s to %s via %s.', '%HANDLE%', v_old_label, v_new_label, initcap(coalesce(new.provider, 'paddle')));
  elsif coalesce(old.cancel_at_period_end, false) = false
     and coalesce(new.cancel_at_period_end, false) = true
     and new.status in ('active', 'trialing', 'canceled') then
    v_severity := 'warning';
    v_title := format('Cancellation Scheduled: %s', v_new_label);
    v_summary := format('%s scheduled cancellation of %s (access until %s).', '%HANDLE%', v_new_label, coalesce(to_char(new.current_period_end at time zone 'UTC', 'YYYY-MM-DD'), 'period end'));
  elsif coalesce(old.cancel_at_period_end, false) = true
     and coalesce(new.cancel_at_period_end, false) = false
     and new.status = 'active' then
    v_severity := 'success';
    v_title := format('Subscription Resumed: %s', v_new_label);
    v_summary := format('%s resumed renewal on %s.', '%HANDLE%', v_new_label);
  elsif old.status is distinct from new.status and new.status = 'past_due' then
    v_severity := 'urgent';
    v_title := format('Payment Past Due: %s', v_new_label);
    v_summary := format('Renewal payment failed for %s on %s via %s.', '%HANDLE%', v_new_label, initcap(coalesce(new.provider, 'paddle')));
  else
    return new;
  end if;

  select p.username, coalesce(nullif(trim(p.username), ''), nullif(trim(p.full_name), ''), new.user_id::text)
  into v_username, v_handle
  from public.profiles p
  where p.id = new.user_id;

  v_handle := coalesce(v_handle, new.user_id::text);
  v_summary := replace(v_summary, '%HANDLE%', 'Athlete ' || v_handle);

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
    v_severity,
    v_title,
    v_summary,
    jsonb_build_object(
      'user_id', new.user_id,
      'username', v_username,
      'plan', v_new_label,
      'provider', new.provider,
      'store', coalesce(new.store, 'web'),
      'billing_status', new.status,
      'renews_or_ends_at', new.current_period_end
    )
  );

  return new;
end;
$$;

-- Alphabetical name (trg_z_...) ensures trg_subscriptions_sync_tier runs first
drop trigger if exists trg_z_subscriptions_lifecycle_notify on public.subscriptions;
create trigger trg_z_subscriptions_lifecycle_notify
  after update on public.subscriptions
  for each row execute function public.notify_subscription_state_changes();
