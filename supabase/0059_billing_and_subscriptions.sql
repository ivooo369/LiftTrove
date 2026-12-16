-- Migration 0059: Unified cross-platform Billing & Subscriptions (Paddle Web + RevenueCat Mobile)
-- Guarantees synchronized entitlements, no double-charging across platforms, and automatic
-- profiles.subscription_tier recalculation (which triggers alerts-notify on tier changes).

-- 1. Billing customers map (server-managed; clients may read their own row)
create table if not exists public.billing_customers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  paddle_customer_id text unique,
  revenuecat_app_user_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.billing_customers enable row level security;

drop policy if exists "billing_customers_own_read" on public.billing_customers;
create policy "billing_customers_own_read"
  on public.billing_customers
  for select using (auth.uid() = user_id);

-- 2. Unified subscriptions table across Web (Paddle) and Mobile (RevenueCat)
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  external_subscription_id text,
  external_transaction_id text,
  product_id text,
  price_id text,
  plan_key text not null,
  status text not null,
  store text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  grace_period_expires_at timestamptz,
  raw_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'subscriptions_provider_check' and conrelid = 'public.subscriptions'::regclass
  ) then
    alter table public.subscriptions
      add constraint subscriptions_provider_check
      check (provider in ('paddle', 'revenuecat'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'subscriptions_plan_key_check' and conrelid = 'public.subscriptions'::regclass
  ) then
    alter table public.subscriptions
      add constraint subscriptions_plan_key_check
      check (plan_key in ('monthly', 'annual', 'lifetime'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'subscriptions_status_check' and conrelid = 'public.subscriptions'::regclass
  ) then
    alter table public.subscriptions
      add constraint subscriptions_status_check
      check (status in ('active', 'trialing', 'past_due', 'paused', 'canceled', 'expired', 'refunded'));
  end if;
end $$;

create index if not exists idx_subscriptions_user_updated
  on public.subscriptions (user_id, updated_at desc);

create unique index if not exists idx_subscriptions_provider_sub
  on public.subscriptions (provider, external_subscription_id)
  where external_subscription_id is not null;

create unique index if not exists idx_subscriptions_provider_txn
  on public.subscriptions (provider, external_transaction_id)
  where external_transaction_id is not null;

alter table public.subscriptions enable row level security;

drop policy if exists "subscriptions_own_read" on public.subscriptions;
create policy "subscriptions_own_read"
  on public.subscriptions
  for select using (auth.uid() = user_id);

-- 3. Webhook idempotency log (strictly service_role only)
create table if not exists public.billing_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz not null default now()
);

create unique index if not exists idx_billing_events_provider_event
  on public.billing_events (provider, event_id);

alter table public.billing_events enable row level security;

-- 4. Recalculate a user's authoritative profiles.subscription_tier from all subscriptions
create or replace function public.recalculate_user_subscription_tier(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_has_lifetime boolean := false;
  v_has_active_pro boolean := false;
  v_next_tier text := 'free';
  v_now timestamptz := now();
begin
  if p_user_id is null then
    return 'free';
  end if;

  -- Mark any canceled/past-period rows whose period has elapsed as expired
  update public.subscriptions
  set
    status = 'expired',
    updated_at = v_now
  where user_id = p_user_id
    and plan_key <> 'lifetime'
    and current_period_end is not null
    and current_period_end <= v_now
    and status in ('canceled', 'active', 'trialing')
    and (
      cancel_at_period_end = true
      or status = 'canceled'
      or current_period_end <= v_now - interval '24 hours'
    );

  select exists (
    select 1
    from public.subscriptions s
    where s.user_id = p_user_id
      and s.plan_key = 'lifetime'
      and s.status = 'active'
  ) into v_has_lifetime;

  if v_has_lifetime then
    v_next_tier := 'lifetime';
  else
    select exists (
      select 1
      from public.subscriptions s
      where s.user_id = p_user_id
        and s.plan_key in ('monthly', 'annual')
        and (
          (s.status in ('active', 'trialing') and (s.current_period_end is null or s.current_period_end > v_now - interval '24 hours'))
          or (s.status = 'canceled' and s.current_period_end is not null and s.current_period_end > v_now)
          or (s.status = 'past_due' and (s.grace_period_expires_at is null or s.grace_period_expires_at > v_now))
        )
    ) into v_has_active_pro;

    if v_has_active_pro then
      v_next_tier := 'pro';
    end if;
  end if;

  update public.profiles
  set
    subscription_tier = v_next_tier,
    updated_at = v_now
  where id = p_user_id
    and subscription_tier is distinct from v_next_tier;

  return v_next_tier;
end;
$$;

create or replace function public.trg_sync_subscription_tier()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_trigger_depth() > 1 then
    return coalesce(new, old);
  end if;

  if tg_op = 'DELETE' then
    perform public.recalculate_user_subscription_tier(old.user_id);
    return old;
  end if;

  perform public.recalculate_user_subscription_tier(new.user_id);
  return new;
end;
$$;

drop trigger if exists trg_subscriptions_sync_tier on public.subscriptions;
create trigger trg_subscriptions_sync_tier
  after insert or update or delete on public.subscriptions
  for each row execute function public.trg_sync_subscription_tier();

-- 5. Client-callable sync RPC on app focus/resume (safely expires lapsed periods & returns fresh tier + sub)
create or replace function public.sync_my_subscription_state()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tier text;
  v_sub record;
begin
  if v_uid is null then
    return jsonb_build_object('tier', 'free', 'subscription', null);
  end if;

  v_tier := public.recalculate_user_subscription_tier(v_uid);

  select
    id, provider, plan_key, status, store,
    current_period_start, current_period_end,
    cancel_at_period_end, canceled_at, updated_at
  into v_sub
  from public.subscriptions
  where user_id = v_uid
  order by
    case
      when plan_key = 'lifetime' and status = 'active' then 0
      when status in ('active', 'trialing', 'past_due') then 1
      when status = 'canceled' and current_period_end > now() then 2
      else 3
    end asc,
    updated_at desc
  limit 1;

  return jsonb_build_object(
    'tier', coalesce(v_tier, 'free'),
    'subscription', case when v_sub.id is null then null else to_jsonb(v_sub) end
  );
end;
$$;

revoke all on function public.recalculate_user_subscription_tier(uuid) from public, anon, authenticated;
grant execute on function public.recalculate_user_subscription_tier(uuid) to service_role, postgres;

revoke all on function public.sync_my_subscription_state() from public, anon;
grant execute on function public.sync_my_subscription_state() to authenticated, service_role;
