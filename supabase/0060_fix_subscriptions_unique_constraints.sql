-- Migration 0060: Replace partial unique indexes on subscriptions with full unique constraints
-- so PostgREST UPSERT (onConflict: 'provider,external_subscription_id' / 'provider,external_transaction_id')
-- matches cleanly while still allowing NULLs.

drop index if exists public.idx_subscriptions_provider_sub;
drop index if exists public.idx_subscriptions_provider_txn;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'subscriptions_provider_sub_unique' and conrelid = 'public.subscriptions'::regclass
  ) then
    alter table public.subscriptions
      add constraint subscriptions_provider_sub_unique
      unique (provider, external_subscription_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'subscriptions_provider_txn_unique' and conrelid = 'public.subscriptions'::regclass
  ) then
    alter table public.subscriptions
      add constraint subscriptions_provider_txn_unique
      unique (provider, external_transaction_id);
  end if;
end $$;
