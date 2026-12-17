create table if not exists public.platform_payment_transactions (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.platform_expenses(id) on delete restrict,
  provider text not null check (provider in ('sslcommerz','bkash')),
  merchant_reference text not null unique,
  provider_transaction_id text unique,
  provider_session_id text,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null check (currency = 'BDT'),
  status text not null default 'pending' check (status in ('pending','processing','paid','failed','cancelled')),
  checkout_url text,
  callback_payload jsonb not null default '{}'::jsonb,
  validation_response jsonb not null default '{}'::jsonb,
  error_message text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists platform_payment_transactions_expense_idx on public.platform_payment_transactions(expense_id, created_at desc);
create index if not exists platform_payment_transactions_status_idx on public.platform_payment_transactions(status, created_at desc);
alter table public.platform_payment_transactions enable row level security;
create table if not exists public.platform_gateway_tokens (
  provider text primary key check (provider = 'bkash'),
  id_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);
alter table public.platform_gateway_tokens enable row level security;
create or replace function public.finalize_platform_gateway_payment(
 p_transaction_id uuid,p_provider_transaction_id text,p_amount numeric,p_currency text,p_validation jsonb default '{}'::jsonb
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_tx public.platform_payment_transactions%rowtype; v_total numeric(14,2);
begin
 select * into v_tx from public.platform_payment_transactions where id=p_transaction_id for update;
 if not found then raise exception 'Payment transaction not found'; end if;
 if v_tx.status='paid' then return jsonb_build_object('success',true,'already_paid',true,'transaction_id',v_tx.id); end if;
 if v_tx.status not in ('pending','processing') then raise exception 'Payment transaction is not payable'; end if;
 if round(p_amount::numeric,2)<>round(v_tx.amount::numeric,2) or upper(p_currency)<>v_tx.currency then raise exception 'Verified amount or currency does not match invoice'; end if;
 if coalesce(trim(p_provider_transaction_id),'')='' then raise exception 'Provider transaction reference is missing'; end if;
 insert into public.platform_expense_payments(expense_id,payment_method_id,amount,currency,transaction_reference,payment_date,notes,recorded_by)
 values(v_tx.expense_id,null,v_tx.amount,v_tx.currency,p_provider_transaction_id,now(),'Verified online gateway payment: '||v_tx.provider||' ('||v_tx.id::text||')',v_tx.created_by);
 update public.platform_payment_transactions set status='paid',provider_transaction_id=p_provider_transaction_id,validation_response=coalesce(p_validation,'{}'::jsonb),paid_at=now(),updated_at=now(),error_message=null where id=v_tx.id;
 select coalesce(sum(amount),0) into v_total from public.platform_expense_payments where expense_id=v_tx.expense_id;
 update public.platform_expenses set status=case when v_total>=amount then 'paid' else 'due' end,updated_at=now() where id=v_tx.expense_id;
 return jsonb_build_object('success',true,'already_paid',false,'transaction_id',v_tx.id);
end; $$;
revoke all on function public.finalize_platform_gateway_payment(uuid,text,numeric,text,jsonb) from public,anon,authenticated;
grant execute on function public.finalize_platform_gateway_payment(uuid,text,numeric,text,jsonb) to service_role;