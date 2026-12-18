-- Central Revenue System: bank-first collection with secure manual ledger.
-- Automatic gateway remains disabled until a Bangladesh PSP merchant account and webhook are configured.
create table if not exists private.revenue_bank_settings (
 id boolean primary key default true check(id=true), bank_name text not null default '', account_name text not null default '', account_number text not null default '', branch_name text not null default '', routing_number text not null default '', payment_instructions text not null default '', gateway_provider text not null default '', automatic_gateway_enabled boolean not null default false, updated_by uuid, updated_at timestamptz not null default now()
);
insert into private.revenue_bank_settings(id) values(true) on conflict(id) do nothing;
create table if not exists private.revenue_transactions (
 id uuid primary key default gen_random_uuid(), category text not null check(category in ('advertising','marketplace_commission','premium_membership','creator_ad_revenue','other')), source text not null default 'manual_bank_entry', amount numeric(14,2) not null check(amount>0), currency text not null default 'BDT' check(currency='BDT'), payment_method text not null check(payment_method in ('bank_transfer','gateway')), status text not null default 'pending' check(status in ('pending','confirmed','rejected','refunded')), payer_name text, payment_reference text, provider_transaction_id text, description text, proof_url text, provider_payload jsonb not null default '{}'::jsonb, recorded_by uuid, verified_by uuid, created_at timestamptz not null default now(), verified_at timestamptz
);
create unique index if not exists revenue_transactions_payment_reference_uidx on private.revenue_transactions(lower(payment_reference)) where payment_reference is not null and payment_reference<>'';
create unique index if not exists revenue_transactions_provider_tx_uidx on private.revenue_transactions(provider_transaction_id) where provider_transaction_id is not null and provider_transaction_id<>'';
create table if not exists private.revenue_ledger (
 id uuid primary key default gen_random_uuid(), transaction_id uuid not null unique references private.revenue_transactions(id), category text not null, amount numeric(14,2) not null check(amount>0), currency text not null default 'BDT', description text, recorded_at timestamptz not null default now()
);
alter table private.revenue_bank_settings enable row level security;
alter table private.revenue_transactions enable row level security;
alter table private.revenue_ledger enable row level security;
revoke all on private.revenue_bank_settings,private.revenue_transactions,private.revenue_ledger from anon,authenticated;
create or replace function public.admin_revenue_dashboard() returns jsonb language plpgsql security definer set search_path=pg_catalog,public,private as $$
declare v_uid uuid:=auth.uid(); v_result jsonb;
begin
 if v_uid is null or not exists(select 1 from private.ad_center_admins a where a.user_id=v_uid) then raise exception 'Admin permission required' using errcode='42501'; end if;
 select jsonb_build_object(
 'bank_settings',(select to_jsonb(s)-'updated_by' from private.revenue_bank_settings s where s.id=true),
 'total_collected',coalesce((select sum(l.amount) from private.revenue_ledger l),0),
 'transaction_count',(select count(*) from private.revenue_transactions),
 'pending_count',(select count(*) from private.revenue_transactions where status='pending'),
 'pending_amount',coalesce((select sum(amount) from private.revenue_transactions where status='pending'),0),
 'recent_transactions',coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc) from (select id,category,source,amount,currency,payment_method,status,payer_name,payment_reference,description,created_at,verified_at from private.revenue_transactions order by created_at desc limit 100)t),'[]'::jsonb),
 'marketplace_commission_due',coalesce((select sum(commission_amount) from private.marketplace_commission_ledger where collection_status in ('due','pending')),0),
 'marketplace_commission_collected',coalesce((select sum(commission_amount) from private.marketplace_commission_ledger where collection_status='collected'),0)
 ) into v_result; return v_result;
end; $$;
create or replace function public.admin_revenue_save_bank_settings(p_bank_name text,p_account_name text,p_account_number text,p_branch_name text default '',p_routing_number text default '',p_payment_instructions text default '',p_gateway_provider text default '') returns boolean language plpgsql security definer set search_path=pg_catalog,public,private as $$
declare v_uid uuid:=auth.uid();
begin
 if v_uid is null or not exists(select 1 from private.ad_center_admins a where a.user_id=v_uid) then raise exception 'Admin permission required' using errcode='42501'; end if;
 if length(trim(coalesce(p_bank_name,'')))>120 or length(trim(coalesce(p_account_name,'')))>120 or length(trim(coalesce(p_account_number,'')))>80 or length(trim(coalesce(p_branch_name,'')))>120 or length(trim(coalesce(p_routing_number,'')))>40 or length(coalesce(p_payment_instructions,''))>2000 or length(trim(coalesce(p_gateway_provider,'')))>60 then raise exception 'A bank settings field exceeds its allowed length'; end if;
 insert into private.revenue_bank_settings(id,bank_name,account_name,account_number,branch_name,routing_number,payment_instructions,gateway_provider,automatic_gateway_enabled,updated_by,updated_at)
 values(true,trim(coalesce(p_bank_name,'')),trim(coalesce(p_account_name,'')),trim(coalesce(p_account_number,'')),trim(coalesce(p_branch_name,'')),trim(coalesce(p_routing_number,'')),coalesce(p_payment_instructions,''),trim(coalesce(p_gateway_provider,'')),false,v_uid,now())
 on conflict(id) do update set bank_name=excluded.bank_name,account_name=excluded.account_name,account_number=excluded.account_number,branch_name=excluded.branch_name,routing_number=excluded.routing_number,payment_instructions=excluded.payment_instructions,gateway_provider=excluded.gateway_provider,automatic_gateway_enabled=false,updated_by=v_uid,updated_at=now();
 return true;
end; $$;
create or replace function public.admin_revenue_record_manual(p_category text,p_amount numeric,p_payment_reference text,p_payer_name text default '',p_description text default '',p_proof_url text default '') returns uuid language plpgsql security definer set search_path=pg_catalog,public,private as $$
declare v_uid uuid:=auth.uid(); v_id uuid;
begin
 if v_uid is null or not exists(select 1 from private.ad_center_admins a where a.user_id=v_uid) then raise exception 'Admin permission required' using errcode='42501'; end if;
 if p_category not in ('advertising','marketplace_commission','premium_membership','creator_ad_revenue','other') or p_amount is null or p_amount<=0 or p_amount>100000000 or length(trim(coalesce(p_payment_reference,'')))<3 or length(coalesce(p_description,''))>1000 or length(coalesce(p_proof_url,''))>1000 then raise exception 'Invalid revenue transaction details'; end if;
 insert into private.revenue_transactions(category,source,amount,payment_method,status,payer_name,payment_reference,description,proof_url,recorded_by,verified_by,verified_at)
 values(p_category,'manual_bank_entry',round(p_amount,2),'bank_transfer','confirmed',nullif(trim(coalesce(p_payer_name,'')),''),trim(p_payment_reference),nullif(trim(coalesce(p_description,'')),''),nullif(trim(coalesce(p_proof_url,'')),''),v_uid,v_uid,now()) returning id into v_id;
 insert into private.revenue_ledger(transaction_id,category,amount,description) values(v_id,p_category,round(p_amount,2),nullif(trim(coalesce(p_description,'')),''));
 return v_id;
end; $$;
revoke all on function public.admin_revenue_dashboard() from public,anon;
revoke all on function public.admin_revenue_save_bank_settings(text,text,text,text,text,text,text) from public,anon;
revoke all on function public.admin_revenue_record_manual(text,numeric,text,text,text,text) from public,anon;
grant execute on function public.admin_revenue_dashboard() to authenticated;
grant execute on function public.admin_revenue_save_bank_settings(text,text,text,text,text,text,text) to authenticated;
grant execute on function public.admin_revenue_record_manual(text,numeric,text,text,text,text) to authenticated;