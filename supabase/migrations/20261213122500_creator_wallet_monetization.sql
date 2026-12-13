-- Justice ULM creator monetization, wallet, revenue sharing and withdrawals.
create schema if not exists private;

create table if not exists private.creator_ad_revenue_batches (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  period_start date not null,
  period_end date not null,
  gross_amount numeric(14,2) not null check (gross_amount > 0),
  creator_pool_amount numeric(14,2) not null check (creator_pool_amount >= 0),
  platform_amount numeric(14,2) not null check (platform_amount >= 0),
  creator_share_pct numeric(5,2) not null check (creator_share_pct between 0 and 100),
  currency text not null default 'BDT' check (currency = 'BDT'),
  note text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  check (period_end >= period_start),
  check (gross_amount = creator_pool_amount + platform_amount)
);
create table if not exists private.creator_wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(14,2) not null check (amount <> 0),
  currency text not null default 'BDT' check (currency = 'BDT'),
  entry_type text not null check (entry_type in ('ad_revenue','withdrawal_paid','admin_adjustment','reversal')),
  reference_id uuid,
  description text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists creator_wallet_ledger_user_created_idx on private.creator_wallet_ledger(user_id,created_at desc);
create unique index if not exists creator_wallet_ledger_unique_batch_credit on private.creator_wallet_ledger(user_id,reference_id,entry_type) where entry_type='ad_revenue';

create table if not exists private.creator_payment_methods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  method_type text not null check (method_type in ('bank','bkash','nagad','rocket')),
  account_holder text not null,
  account_number text not null,
  bank_name text,
  branch_name text,
  routing_number text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists creator_payment_methods_user_idx on private.creator_payment_methods(user_id);

create table if not exists private.creator_withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  payment_method_id uuid not null references private.creator_payment_methods(id),
  amount numeric(14,2) not null check (amount >= 500),
  currency text not null default 'BDT' check (currency='BDT'),
  status text not null default 'pending_review' check (status in ('pending_review','approved','paid','rejected')),
  payout_reference text,
  admin_note text,
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  paid_at timestamptz
);
create index if not exists creator_withdrawals_status_idx on private.creator_withdrawal_requests(status,requested_at desc);
create index if not exists creator_withdrawals_user_idx on private.creator_withdrawal_requests(user_id,requested_at desc);

revoke all on all tables in schema private from anon,authenticated;
grant usage on schema private to service_role;
grant all on all tables in schema private to service_role;

create or replace function public.service_distribute_creator_ad_revenue(
 p_actor uuid,p_period_start date,p_period_end date,p_gross_amount numeric,p_creator_share_pct numeric,p_reference text,p_note text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_pool numeric(14,2); v_total_seconds bigint; v_allocated numeric(14,2):=0; v_batch_id uuid; v_row record; v_amount numeric(14,2);
begin
 if not exists(select 1 from private.ad_center_admins a where a.user_id=p_actor) then raise exception 'Admin permission required'; end if;
 if p_period_end<p_period_start or p_gross_amount<=0 or p_creator_share_pct<0 or p_creator_share_pct>100 or length(trim(coalesce(p_reference,'')))<4 then raise exception 'Invalid revenue batch details'; end if;
 if exists(select 1 from private.creator_ad_revenue_batches where reference=trim(p_reference)) then raise exception 'This revenue reference has already been recorded'; end if;
 v_pool:=round(p_gross_amount*p_creator_share_pct/100,2);
 select coalesce(sum(w.watched_seconds),0)::bigint into v_total_seconds
 from public.creator_video_watch_events w join public.creator_monetization_applications a on a.user_id=w.creator_id and a.status='approved'
 where w.watched_on between p_period_start and p_period_end;
 if v_pool>0 and v_total_seconds=0 then raise exception 'No eligible approved creator watch time exists in this period'; end if;
 insert into private.creator_ad_revenue_batches(reference,period_start,period_end,gross_amount,creator_pool_amount,platform_amount,creator_share_pct,note,created_by)
 values(trim(p_reference),p_period_start,p_period_end,p_gross_amount,v_pool,p_gross_amount-v_pool,p_creator_share_pct,nullif(trim(coalesce(p_note,'')),''),p_actor)
 returning id into v_batch_id;
 if v_pool>0 then
  for v_row in
   select w.creator_id,sum(w.watched_seconds)::bigint as seconds from public.creator_video_watch_events w
   join public.creator_monetization_applications a on a.user_id=w.creator_id and a.status='approved'
   where w.watched_on between p_period_start and p_period_end group by w.creator_id having sum(w.watched_seconds)>0 order by w.creator_id
  loop
   v_amount:=round(v_pool*v_row.seconds/v_total_seconds,2);
   if v_amount>0 then
    insert into private.creator_wallet_ledger(user_id,amount,entry_type,reference_id,description)
    values(v_row.creator_id,v_amount,'ad_revenue',v_batch_id,'Verified advertising revenue share');
    v_allocated:=v_allocated+v_amount;
   end if;
  end loop;
 end if;
 update private.creator_ad_revenue_batches set platform_amount=gross_amount-v_allocated,creator_pool_amount=v_allocated where id=v_batch_id;
 return jsonb_build_object('batch_id',v_batch_id,'gross_amount',p_gross_amount,'creator_pool_amount',v_allocated,'platform_amount',p_gross_amount-v_allocated,
  'creators_paid',(select count(*) from private.creator_wallet_ledger where reference_id=v_batch_id and entry_type='ad_revenue'));
end; $$;
revoke all on function public.service_distribute_creator_ad_revenue(uuid,date,date,numeric,numeric,text,text) from public,anon,authenticated;
grant execute on function public.service_distribute_creator_ad_revenue(uuid,date,date,numeric,numeric,text,text) to service_role;

create or replace function public.service_request_creator_withdrawal(p_user_id uuid,p_payment_method_id uuid,p_amount numeric)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_balance numeric(14,2); v_reserved numeric(14,2); v_id uuid;
begin
 if p_user_id is null or p_amount<500 or round(p_amount,2)<>p_amount then raise exception 'Minimum withdrawal is BDT 500.00'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,0));
 if not exists(select 1 from private.creator_payment_methods m where m.id=p_payment_method_id and m.user_id=p_user_id) then raise exception 'Payment method not found'; end if;
 select coalesce(sum(amount),0) into v_balance from private.creator_wallet_ledger where user_id=p_user_id;
 select coalesce(sum(amount),0) into v_reserved from private.creator_withdrawal_requests where user_id=p_user_id and status in ('pending_review','approved');
 if p_amount>v_balance-v_reserved then raise exception 'Insufficient available balance'; end if;
 insert into private.creator_withdrawal_requests(user_id,payment_method_id,amount) values(p_user_id,p_payment_method_id,p_amount) returning id into v_id;
 return jsonb_build_object('id',v_id,'status','pending_review','amount',p_amount);
end; $$;
revoke all on function public.service_request_creator_withdrawal(uuid,uuid,numeric) from public,anon,authenticated;
grant execute on function public.service_request_creator_withdrawal(uuid,uuid,numeric) to service_role;

create or replace function public.service_review_creator_withdrawal(p_actor uuid,p_request_id uuid,p_decision text,p_payout_reference text default null,p_note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_req private.creator_withdrawal_requests%rowtype;
begin
 if not exists(select 1 from private.ad_center_admins a where a.user_id=p_actor) then raise exception 'Admin permission required'; end if;
 select * into v_req from private.creator_withdrawal_requests where id=p_request_id for update;
 if not found then raise exception 'Withdrawal request not found'; end if;
 if v_req.status not in ('pending_review','approved') then raise exception 'This withdrawal request has already been closed'; end if;
 if p_decision not in ('approved','rejected','paid') then raise exception 'Invalid decision'; end if;
 if p_decision='paid' then
  if length(trim(coalesce(p_payout_reference,'')))<3 then raise exception 'Payout transaction reference is required'; end if;
  insert into private.creator_wallet_ledger(user_id,amount,entry_type,reference_id,description) values(v_req.user_id,-v_req.amount,'withdrawal_paid',v_req.id,'Creator withdrawal paid');
  update private.creator_withdrawal_requests set status='paid',payout_reference=trim(p_payout_reference),admin_note=nullif(trim(coalesce(p_note,'')),''),reviewed_at=now(),reviewed_by=p_actor,paid_at=now() where id=p_request_id;
 else
  update private.creator_withdrawal_requests set status=p_decision,admin_note=nullif(trim(coalesce(p_note,'')),''),reviewed_at=now(),reviewed_by=p_actor where id=p_request_id;
 end if;
 return jsonb_build_object('id',p_request_id,'status',case when p_decision='paid' then 'paid' else p_decision end);
end; $$;
revoke all on function public.service_review_creator_withdrawal(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.service_review_creator_withdrawal(uuid,uuid,text,text,text) to service_role;

create or replace function public.service_get_creator_wallet(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_balance numeric(14,2); v_reserved numeric(14,2); v_application text; v_entries jsonb; v_methods jsonb; v_withdrawals jsonb;
begin
 select coalesce(sum(amount),0) into v_balance from private.creator_wallet_ledger where user_id=p_user_id;
 select coalesce(sum(amount),0) into v_reserved from private.creator_withdrawal_requests where user_id=p_user_id and status in ('pending_review','approved');
 select status into v_application from public.creator_monetization_applications where user_id=p_user_id;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'amount',amount,'entry_type',entry_type,'description',description,'created_at',created_at) order by created_at desc),'[]'::jsonb)
 into v_entries from (select * from private.creator_wallet_ledger where user_id=p_user_id order by created_at desc limit 100) x;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'method_type',method_type,'account_holder',account_holder,'account_number_masked','••••'||right(account_number,4),'bank_name',bank_name,'branch_name',branch_name,'routing_number',routing_number,'is_default',is_default) order by created_at desc),'[]'::jsonb)
 into v_methods from private.creator_payment_methods where user_id=p_user_id;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'amount',amount,'status',status,'payout_reference',payout_reference,'admin_note',admin_note,'requested_at',requested_at,'paid_at',paid_at) order by requested_at desc),'[]'::jsonb)
 into v_withdrawals from (select * from private.creator_withdrawal_requests where user_id=p_user_id order by requested_at desc limit 50) x;
 return jsonb_build_object('success',true,'balance',v_balance,'reserved',v_reserved,'available',v_balance-v_reserved,'application_status',coalesce(v_application,'not_applied'),'entries',v_entries,'payment_methods',v_methods,'withdrawals',v_withdrawals,'minimum_withdrawal',500,'currency','BDT');
end; $$;
revoke all on function public.service_get_creator_wallet(uuid) from public,anon,authenticated;
grant execute on function public.service_get_creator_wallet(uuid) to service_role;

create or replace function public.service_save_creator_payment_method(p_user_id uuid,p_method_type text,p_account_holder text,p_account_number text,p_bank_name text default null,p_branch_name text default null,p_routing_number text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if not exists(select 1 from public.kyc_submissions where user_id=p_user_id and status='approved') then raise exception 'KYC approval is required before saving a payment method'; end if;
 if p_method_type not in ('bank','bkash','nagad','rocket') or length(trim(p_account_holder))<2 or length(regexp_replace(p_account_number,'\s','','g'))<6 then raise exception 'Invalid payment method details'; end if;
 if p_method_type='bank' and (coalesce(trim(p_bank_name),'')='' or coalesce(trim(p_branch_name),'')='') then raise exception 'Bank name and branch are required'; end if;
 update private.creator_payment_methods set is_default=false where user_id=p_user_id;
 insert into private.creator_payment_methods(user_id,method_type,account_holder,account_number,bank_name,branch_name,routing_number,is_default)
 values(p_user_id,p_method_type,trim(p_account_holder),regexp_replace(p_account_number,'\s','','g'),nullif(trim(p_bank_name),''),nullif(trim(p_branch_name),''),nullif(trim(p_routing_number),''),true)
 returning id into v_id;
 return jsonb_build_object('id',v_id,'success',true);
end; $$;
revoke all on function public.service_save_creator_payment_method(uuid,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.service_save_creator_payment_method(uuid,text,text,text,text,text,text) to service_role;

create or replace function public.service_review_creator_monetization_application(p_actor uuid,p_application_id uuid,p_decision text,p_note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_app public.creator_monetization_applications%rowtype;
begin
 if not exists(select 1 from private.ad_center_admins where user_id=p_actor) then raise exception 'Admin permission required'; end if;
 if p_decision not in ('approved','rejected') then raise exception 'Invalid review decision'; end if;
 select * into v_app from public.creator_monetization_applications where id=p_application_id for update;
 if not found then raise exception 'Creator application not found'; end if;
 if v_app.status not in ('pending_review','rejected') then raise exception 'This application cannot be reviewed in its current state'; end if;
 update public.creator_monetization_applications set status=p_decision,review_note=nullif(trim(coalesce(p_note,'')),''),reviewed_at=now(),reviewed_by=p_actor where id=p_application_id;
 return jsonb_build_object('id',p_application_id,'user_id',v_app.user_id,'status',p_decision);
end; $$;
revoke all on function public.service_review_creator_monetization_application(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.service_review_creator_monetization_application(uuid,uuid,text,text) to service_role;

create or replace function public.service_get_admin_creator_finance()
returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object(
  'batches',coalesce((select jsonb_agg(to_jsonb(b) order by b.created_at desc) from private.creator_ad_revenue_batches b),'[]'::jsonb),
  'applications',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'user_id',a.user_id,'status',a.status,'follower_count_at_apply',a.follower_count_at_apply,'watch_hours_30d_at_apply',a.watch_hours_30d_at_apply,'review_note',a.review_note,'submitted_at',a.submitted_at,'reviewed_at',a.reviewed_at,'creator',jsonb_build_object('display_name',p.display_name,'username',p.username)) order by a.submitted_at desc) from public.creator_monetization_applications a left join public.profiles p on p.id=a.user_id),'[]'::jsonb),
  'withdrawals',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'user_id',w.user_id,'payment_method_id',w.payment_method_id,'amount',w.amount,'status',w.status,'payout_reference',w.payout_reference,'admin_note',w.admin_note,'requested_at',w.requested_at,'paid_at',w.paid_at,'payment_method',jsonb_build_object('method_type',m.method_type,'account_holder',m.account_holder,'account_number',m.account_number,'bank_name',m.bank_name,'branch_name',m.branch_name,'routing_number',m.routing_number),'creator',jsonb_build_object('display_name',p.display_name,'username',p.username)) order by w.requested_at desc) from private.creator_withdrawal_requests w join private.creator_payment_methods m on m.id=w.payment_method_id left join public.profiles p on p.id=w.user_id),'[]'::jsonb),
  'total_creator_earnings',coalesce((select sum(amount) from private.creator_wallet_ledger where entry_type='ad_revenue' and amount>0),0),
  'total_paid',coalesce((select sum(abs(amount)) from private.creator_wallet_ledger where entry_type='withdrawal_paid'),0),
  'total_platform_revenue',coalesce((select sum(platform_amount) from private.creator_ad_revenue_batches),0)
 );
$$;
revoke all on function public.service_get_admin_creator_finance() from public,anon,authenticated;
grant execute on function public.service_get_admin_creator_finance() to service_role;
notify pgrst,'reload schema';