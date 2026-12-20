create table if not exists private.creator_ad_revenue_ledger_allocations (
 revenue_ledger_id uuid primary key references private.revenue_ledger(id) on delete restrict,
 batch_id uuid not null references private.creator_ad_revenue_batches(id) on delete restrict,
 allocated_amount numeric(14,2) not null check (allocated_amount > 0),
 created_at timestamptz not null default now()
);
alter table private.creator_ad_revenue_ledger_allocations enable row level security;
revoke all on table private.creator_ad_revenue_ledger_allocations from public, anon, authenticated;

create or replace function public.service_distribute_creator_ad_revenue(
 p_actor uuid,p_period_start date,p_period_end date,p_gross_amount numeric,
 p_creator_share_pct numeric,p_reference text,p_note text default null
) returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
 v_gross numeric(14,2); v_pool numeric(14,2); v_pool_cents bigint;
 v_total_seconds bigint; v_allocated numeric(14,2):=0; v_batch_id uuid; v_creator_count integer:=0;
begin
 if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then
  raise exception 'Service role required' using errcode='42501';
 end if;
 if p_actor is null or not exists(select 1 from private.ad_center_admins a where a.user_id=p_actor) then
  raise exception 'Admin permission required' using errcode='42501';
 end if;
 if p_period_start is null or p_period_end is null or p_period_end<p_period_start
  or p_gross_amount is null or p_gross_amount<=0 or p_creator_share_pct is distinct from 70::numeric
  or length(trim(coalesce(p_reference,'')))<4 or length(coalesce(p_note,''))>1000 then
  raise exception 'Invalid revenue batch details. Creator share is fixed at 70%%.';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('justice-ulm-creator-ad-revenue-pool-ledger',0));
 select coalesce(sum(l.amount),0)::numeric(14,2) into v_gross
 from private.revenue_ledger l join private.revenue_transactions t on t.id=l.transaction_id
 where l.category='advertising' and l.currency='BDT' and t.category='advertising' and t.currency='BDT'
  and t.status='confirmed' and t.verified_at is not null
  and (l.recorded_at at time zone 'utc')::date between p_period_start and p_period_end
  and not exists(select 1 from private.creator_ad_revenue_ledger_allocations x where x.revenue_ledger_id=l.id);
 if v_gross<=0 then raise exception 'No unallocated, confirmed advertising revenue ledger entries exist in the selected period.'; end if;
 if round(p_gross_amount,2)<>v_gross then
  raise exception 'Entered amount does not match confirmed, unallocated advertising revenue. Confirmed amount: % BDT.',v_gross;
 end if;
 if exists(select 1 from private.creator_ad_revenue_batches where lower(trim(reference))=lower(trim(p_reference))) then
  raise exception 'This revenue reference has already been recorded';
 end if;
 v_pool:=round(v_gross*70/100,2); v_pool_cents:=round(v_pool*100)::bigint;
 select coalesce(sum(w.watched_seconds),0)::bigint into v_total_seconds
 from public.creator_video_watch_events w join public.creator_monetization_applications a
  on a.user_id=w.creator_id and a.status='approved'
 where w.watched_on between p_period_start and p_period_end;
 if v_pool_cents>0 and v_total_seconds=0 then raise exception 'No eligible approved creator watch time exists in this period. No revenue was allocated.'; end if;
 insert into private.creator_ad_revenue_batches(reference,period_start,period_end,gross_amount,creator_pool_amount,platform_amount,creator_share_pct,note,created_by)
 values(trim(p_reference),p_period_start,p_period_end,v_gross,v_pool,v_gross-v_pool,70,nullif(trim(coalesce(p_note,'')),''),p_actor)
 returning id into v_batch_id;
 insert into private.creator_ad_revenue_ledger_allocations(revenue_ledger_id,batch_id,allocated_amount)
 select l.id,v_batch_id,l.amount from private.revenue_ledger l
 join private.revenue_transactions t on t.id=l.transaction_id
 where l.category='advertising' and l.currency='BDT' and t.category='advertising' and t.currency='BDT'
  and t.status='confirmed' and t.verified_at is not null
  and (l.recorded_at at time zone 'utc')::date between p_period_start and p_period_end
  and not exists(select 1 from private.creator_ad_revenue_ledger_allocations x where x.revenue_ledger_id=l.id);
 if v_pool_cents>0 then
  with creator_seconds as (
   select w.creator_id,sum(w.watched_seconds)::bigint seconds
   from public.creator_video_watch_events w join public.creator_monetization_applications a
    on a.user_id=w.creator_id and a.status='approved'
   where w.watched_on between p_period_start and p_period_end
   group by w.creator_id having sum(w.watched_seconds)>0
  ), base_allocations as (
   select creator_id,floor((v_pool_cents::numeric*seconds::numeric)/v_total_seconds)::bigint base_cents,
    mod(v_pool_cents::numeric*seconds::numeric,v_total_seconds::numeric) remainder from creator_seconds
  ), ranked_allocations as (
   select creator_id,base_cents,remainder,row_number() over(order by remainder desc,creator_id) rank_no,
    v_pool_cents-sum(base_cents) over() leftover_cents from base_allocations
  ), final_allocations as (
   select creator_id,base_cents+case when rank_no<=leftover_cents then 1 else 0 end amount_cents from ranked_allocations
  )
  insert into private.creator_wallet_ledger(user_id,amount,entry_type,reference_id,description)
  select creator_id,amount_cents::numeric/100,'ad_revenue',v_batch_id,'Share of Justice ULM confirmed platform advertising revenue'
  from final_allocations where amount_cents>0;
  select coalesce(sum(amount),0),count(*)::integer into v_allocated,v_creator_count
  from private.creator_wallet_ledger where reference_id=v_batch_id and entry_type='ad_revenue';
 end if;
 update private.creator_ad_revenue_batches set platform_amount=gross_amount-v_allocated,creator_pool_amount=v_allocated where id=v_batch_id;
 insert into public.admin_audit_logs(actor_id,entity_type,entity_id,action,details)
 values(p_actor,'creator_revenue_batch',v_batch_id::text,'creator_revenue_distributed',
  jsonb_build_object('reference',trim(p_reference),'period_start',p_period_start,'period_end',p_period_end,
   'gross_amount',v_gross,'creator_pool_amount',v_allocated,'platform_amount',v_gross-v_allocated,
   'creator_share_pct',70,'creator_count',v_creator_count,'source','confirmed_revenue_ledger_advertising'));
 return jsonb_build_object('batch_id',v_batch_id,'gross_amount',v_gross,'creator_pool_amount',v_allocated,
  'platform_amount',v_gross-v_allocated,'creators_paid',v_creator_count,'creator_share_pct',70,
  'source','confirmed_revenue_ledger_advertising');
end;
$function$;

create or replace function public.service_get_admin_creator_finance()
returns jsonb language sql security definer set search_path = ''
as $function$
 select jsonb_build_object(
  'batches',coalesce((select jsonb_agg(to_jsonb(b) order by b.created_at desc) from private.creator_ad_revenue_batches b),'[]'::jsonb),
  'applications',coalesce((select jsonb_agg(jsonb_build_object(
   'id',a.id,'user_id',a.user_id,'status',a.status,'follower_count_at_apply',a.follower_count_at_apply,
   'watch_hours_30d_at_apply',a.watch_hours_30d_at_apply,'review_note',a.review_note,'submitted_at',a.submitted_at,
   'reviewed_at',a.reviewed_at,'creator',jsonb_build_object('display_name',p.display_name,'username',p.username)
  ) order by a.submitted_at desc) from public.creator_monetization_applications a left join public.profiles p on p.id=a.user_id),'[]'::jsonb),
  'withdrawals',coalesce((select jsonb_agg(jsonb_build_object(
   'id',w.id,'user_id',w.user_id,'payment_method_id',w.payment_method_id,'amount',w.amount,'status',w.status,
   'payout_reference',w.payout_reference,'admin_note',w.admin_note,'requested_at',w.requested_at,'paid_at',w.paid_at,
   'payment_method',jsonb_build_object('method_type',m.method_type,'account_holder',m.account_holder,'account_number',m.account_number,
    'bank_name',m.bank_name,'branch_name',m.branch_name,'routing_number',m.routing_number),
   'creator',jsonb_build_object('display_name',p.display_name,'username',p.username)
  ) order by w.requested_at desc) from private.creator_withdrawal_requests w join private.creator_payment_methods m on m.id=w.payment_method_id
   left join public.profiles p on p.id=w.user_id),'[]'::jsonb),
  'total_creator_earnings',coalesce((select sum(amount) from private.creator_wallet_ledger where entry_type='ad_revenue' and amount>0),0),
  'total_paid',coalesce((select sum(abs(amount)) from private.creator_wallet_ledger where entry_type='withdrawal_paid'),0),
  'total_platform_revenue',coalesce((select sum(platform_amount) from private.creator_ad_revenue_batches),0),
  'available_ad_revenue',coalesce((select sum(l.amount) from private.revenue_ledger l join private.revenue_transactions t on t.id=l.transaction_id
   where l.category='advertising' and l.currency='BDT' and t.category='advertising' and t.currency='BDT'
    and t.status='confirmed' and t.verified_at is not null
    and not exists(select 1 from private.creator_ad_revenue_ledger_allocations x where x.revenue_ledger_id=l.id)),0)
 );
$function$;

revoke all on function public.service_distribute_creator_ad_revenue(uuid,date,date,numeric,numeric,text,text) from public,anon,authenticated;
grant execute on function public.service_distribute_creator_ad_revenue(uuid,date,date,numeric,numeric,text,text) to service_role;
revoke all on function public.service_get_admin_creator_finance() from public,anon,authenticated;
grant execute on function public.service_get_admin_creator_finance() to service_role;
