-- Creator wallet integrity hardening.
-- Keep revenue references case-insensitively unique and allocate creator shares exactly to the cent.
create unique index if not exists creator_ad_revenue_batches_reference_ci_unique
on private.creator_ad_revenue_batches (lower(trim(reference)));

create or replace function public.service_distribute_creator_ad_revenue(
 p_actor uuid,p_period_start date,p_period_end date,p_gross_amount numeric,p_creator_share_pct numeric,p_reference text,p_note text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_pool numeric(14,2); v_pool_cents bigint; v_total_seconds bigint;
 v_allocated numeric(14,2):=0; v_batch_id uuid; v_creator_count integer:=0;
begin
 if not exists(select 1 from private.ad_center_admins a where a.user_id=p_actor) then raise exception 'Admin permission required'; end if;
 if p_period_end<p_period_start or p_gross_amount<=0 or p_gross_amount<>round(p_gross_amount,2)
    or p_creator_share_pct<0 or p_creator_share_pct>100 or length(trim(coalesce(p_reference,'')))<4 then
  raise exception 'Invalid revenue batch details';
 end if;
 if exists(select 1 from private.creator_ad_revenue_batches where lower(trim(reference))=lower(trim(p_reference))) then
  raise exception 'This revenue reference has already been recorded';
 end if;
 v_pool:=round(p_gross_amount*p_creator_share_pct/100,2);
 v_pool_cents:=round(v_pool*100)::bigint;
 select coalesce(sum(w.watched_seconds),0)::bigint into v_total_seconds
 from public.creator_video_watch_events w
 join public.creator_monetization_applications a on a.user_id=w.creator_id and a.status='approved'
 where w.watched_on between p_period_start and p_period_end;
 if v_pool_cents>0 and v_total_seconds=0 then raise exception 'No eligible approved creator watch time exists in this period'; end if;
 insert into private.creator_ad_revenue_batches(reference,period_start,period_end,gross_amount,creator_pool_amount,platform_amount,creator_share_pct,note,created_by)
 values(trim(p_reference),p_period_start,p_period_end,p_gross_amount,v_pool,p_gross_amount-v_pool,p_creator_share_pct,nullif(trim(coalesce(p_note,'')),''),p_actor)
 returning id into v_batch_id;
 if v_pool_cents>0 then
  with creator_seconds as (
   select w.creator_id,sum(w.watched_seconds)::bigint seconds
   from public.creator_video_watch_events w
   join public.creator_monetization_applications a on a.user_id=w.creator_id and a.status='approved'
   where w.watched_on between p_period_start and p_period_end
   group by w.creator_id having sum(w.watched_seconds)>0
  ), base_allocations as (
   select creator_id,
    floor((v_pool_cents::numeric*seconds::numeric)/v_total_seconds)::bigint base_cents,
    mod(v_pool_cents::numeric*seconds::numeric,v_total_seconds::numeric) remainder
   from creator_seconds
  ), ranked_allocations as (
   select creator_id,base_cents,remainder,row_number() over(order by remainder desc,creator_id) rank_no,
    v_pool_cents-sum(base_cents) over() leftover_cents
   from base_allocations
  ), final_allocations as (
   select creator_id,base_cents+case when rank_no<=leftover_cents then 1 else 0 end amount_cents
   from ranked_allocations
  )
  insert into private.creator_wallet_ledger(user_id,amount,entry_type,reference_id,description)
  select creator_id,amount_cents::numeric/100,'ad_revenue',v_batch_id,'Verified advertising revenue share'
  from final_allocations where amount_cents>0;
  select coalesce(sum(amount),0),count(*)::integer into v_allocated,v_creator_count
  from private.creator_wallet_ledger where reference_id=v_batch_id and entry_type='ad_revenue';
 end if;
 update private.creator_ad_revenue_batches set platform_amount=gross_amount-v_allocated,creator_pool_amount=v_allocated where id=v_batch_id;
 insert into public.admin_audit_logs(actor_id,entity_type,entity_id,action,details)
 values(p_actor,'creator_revenue_batch',v_batch_id::text,'creator_revenue_distributed',
  jsonb_build_object('reference',trim(p_reference),'period_start',p_period_start,'period_end',p_period_end,
   'gross_amount',p_gross_amount,'creator_pool_amount',v_allocated,'platform_amount',p_gross_amount-v_allocated,
   'creator_share_pct',p_creator_share_pct,'creator_count',v_creator_count));
 return jsonb_build_object('batch_id',v_batch_id,'gross_amount',p_gross_amount,'creator_pool_amount',v_allocated,
  'platform_amount',p_gross_amount-v_allocated,'creators_paid',v_creator_count);
end; $$;
revoke all on function public.service_distribute_creator_ad_revenue(uuid,date,date,numeric,numeric,text,text) from public,anon,authenticated;
grant execute on function public.service_distribute_creator_ad_revenue(uuid,date,date,numeric,numeric,text,text) to service_role;

create or replace function public.service_review_creator_withdrawal(
 p_actor uuid,p_request_id uuid,p_decision text,p_payout_reference text default null,p_note text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_req private.creator_withdrawal_requests%rowtype;
begin
 if not exists(select 1 from private.ad_center_admins a where a.user_id=p_actor) then raise exception 'Admin permission required'; end if;
 select * into v_req from private.creator_withdrawal_requests where id=p_request_id for update;
 if not found then raise exception 'Withdrawal request not found'; end if;
 if v_req.status not in ('pending_review','approved') then raise exception 'This withdrawal request has already been closed'; end if;
 if p_decision not in ('approved','rejected','paid') then raise exception 'Invalid decision'; end if;
 if p_decision='paid' then
  if v_req.status<>'approved' then raise exception 'Withdrawal must be approved before payout'; end if;
  if not exists(select 1 from public.kyc_submissions k where k.user_id=v_req.user_id and k.status='approved') then
   raise exception 'Current KYC approval is required before payout';
  end if;
  if length(trim(coalesce(p_payout_reference,'')))<3 then raise exception 'Payout transaction reference is required'; end if;
  if exists(select 1 from private.creator_withdrawal_requests x where x.status='paid' and lower(trim(x.payout_reference))=lower(trim(p_payout_reference))) then
   raise exception 'This payout transaction reference has already been used';
  end if;
  insert into private.creator_wallet_ledger(user_id,amount,entry_type,reference_id,description)
  values(v_req.user_id,-v_req.amount,'withdrawal_paid',v_req.id,'Creator withdrawal paid');
  update private.creator_withdrawal_requests set status='paid',payout_reference=trim(p_payout_reference),
   admin_note=nullif(trim(coalesce(p_note,'')),''),reviewed_at=now(),reviewed_by=p_actor,paid_at=now()
  where id=p_request_id;
 else
  update private.creator_withdrawal_requests set status=p_decision,
   admin_note=nullif(trim(coalesce(p_note,'')),''),reviewed_at=now(),reviewed_by=p_actor where id=p_request_id;
 end if;
 insert into public.admin_audit_logs(actor_id,target_user_id,entity_type,entity_id,action,details)
 values(p_actor,v_req.user_id,'creator_withdrawal',p_request_id::text,
  case when p_decision='paid' then 'creator_withdrawal_paid' when p_decision='approved' then 'creator_withdrawal_approved' else 'creator_withdrawal_rejected' end,
  jsonb_build_object('amount',v_req.amount,'currency',v_req.currency,'decision',p_decision,
   'payout_reference',case when p_decision='paid' then trim(p_payout_reference) else null end,
   'note',nullif(trim(coalesce(p_note,'')),'')));
 return jsonb_build_object('id',p_request_id,'status',case when p_decision='paid' then 'paid' else p_decision end);
end; $$;
revoke all on function public.service_review_creator_withdrawal(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.service_review_creator_withdrawal(uuid,uuid,text,text,text) to service_role;
notify pgrst,'reload schema';
