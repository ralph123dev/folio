alter table public.payment_transactions
  add column if not exists provider text not null default 'saspay';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'payment_transactions_provider_check'
      and conrelid = 'public.payment_transactions'::regclass
  ) then
    alter table public.payment_transactions
      add constraint payment_transactions_provider_check
      check (provider in ('saspay', 'kpay'));
  end if;
end
$$;

create index if not exists payment_transactions_provider_status_idx
  on public.payment_transactions (provider, status);
