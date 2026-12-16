-- Migration 0062: Replace legacy empty billing_customers table with the unified 0059 schema
-- and backfill paddle_customer_id for existing sandbox/live customers from billing_events.

drop table if exists public.billing_customers cascade;

create table public.billing_customers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  paddle_customer_id text unique,
  revenuecat_app_user_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.billing_customers enable row level security;

create policy "billing_customers_own_read"
  on public.billing_customers
  for select using (auth.uid() = user_id);

-- Backfill paddle_customer_id from recorded Paddle webhook events where user_id exists
insert into public.billing_customers (user_id, paddle_customer_id, revenuecat_app_user_id)
select distinct on (u.id)
  u.id as user_id,
  be.payload -> 'data' ->> 'customer_id' as paddle_customer_id,
  u.id::text as revenuecat_app_user_id
from public.billing_events be
join auth.users u
  on u.id::text = (be.payload -> 'data' -> 'custom_data' ->> 'user_id')
where be.provider = 'paddle'
  and nullif(trim(be.payload -> 'data' ->> 'customer_id'), '') is not null
order by u.id, be.processed_at desc
on conflict (user_id) do update
set
  paddle_customer_id = coalesce(excluded.paddle_customer_id, public.billing_customers.paddle_customer_id),
  updated_at = now();
