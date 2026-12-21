-- Use the JWT claims helper instead of the legacy singular request.jwt.claim.role GUC.
-- PostgREST supplies the role in the claims JSON; auth.jwt() reads that supported claim.
-- This fixes service-role RPCs that were returning HTTP 500 with 'Service role required'.

CREATE OR REPLACE FUNCTION public.service_distribute_creator_ad_revenue(p_actor uuid, p_period_start date, p_period_end date, p_gross_amount numeric, p_creator_share_pct numeric, p_reference text, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_gross numeric(14,2);
  v_pool numeric(14,2);
  v_pool_cents bigint;
  v_total_seconds bigint;
  v_allocated numeric(14,2):=0;
  v_batch_id uuid;
  v_creator_count integer:=0;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;
  if p_actor is null or not exists (
    select 1 from private.ad_center_admins a where a.user_id=p_actor
  ) then
    raise exception 'Admin permission required' using errcode='42501';
  end if;
  if p_period_start is null or p_period_end is null or p_period_end<p_period_start
     or p_gross_amount is null or p_gross_amount<=0
     or p_creator_share_pct is distinct from 70::numeric
     or length(trim(coalesce(p_reference,'')))<4
     or length(coalesce(p_note,''))>1000 then
    raise exception 'Invalid revenue batch details. Creator share is fixed at 70%%.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('justice-ulm-creator-ad-revenue-pool-ledger',0)
  );

  select coalesce(sum(l.amount),0)::numeric(14,2)
    into v_gross
  from private.revenue_ledger l
  join private.revenue_transactions t on t.id=l.transaction_id
  where l.category='advertising'
    and l.currency='BDT'
    and t.category='advertising'
    and t.currency='BDT'
    and t.status='confirmed'
    and t.verified_at is not null
    and (l.recorded_at at time zone 'utc')::date between p_period_start and p_period_end
    and not exists (
      select 1 from private.creator_ad_revenue_ledger_allocations x
      where x.revenue_ledger_id=l.id
    );

  if v_gross<=0 then
    raise exception 'No unallocated, confirmed advertising revenue ledger entries exist in the selected period.';
  end if;
  if round(p_gross_amount,2)<>v_gross then
    raise exception 'Entered amount does not match confirmed, unallocated advertising revenue. Confirmed amount: % BDT.', v_gross;
  end if;
  if exists (
    select 1 from private.creator_ad_revenue_batches
    where lower(trim(reference))=lower(trim(p_reference))
  ) then
    raise exception 'This revenue reference has already been recorded';
  end if;

  v_pool:=round(v_gross*70/100,2);
  v_pool_cents:=round(v_pool*100)::bigint;

  select coalesce(sum(w.watched_seconds),0)::bigint
    into v_total_seconds
  from public.creator_video_watch_events w
  join public.creator_monetization_applications a
    on a.user_id=w.creator_id and a.status='approved'
  where w.watched_on between p_period_start and p_period_end;

  if v_pool_cents>0 and v_total_seconds=0 then
    raise exception 'No eligible approved creator watch time exists in this period. No revenue was allocated.';
  end if;

  insert into private.creator_ad_revenue_batches
    (reference,period_start,period_end,gross_amount,creator_pool_amount,
     platform_amount,creator_share_pct,note,created_by)
  values
    (trim(p_reference),p_period_start,p_period_end,v_gross,v_pool,
     v_gross-v_pool,70,nullif(trim(coalesce(p_note,'')),''),p_actor)
  returning id into v_batch_id;

  insert into private.creator_ad_revenue_ledger_allocations
    (revenue_ledger_id,batch_id,allocated_amount)
  select l.id,v_batch_id,l.amount
  from private.revenue_ledger l
  join private.revenue_transactions t on t.id=l.transaction_id
  where l.category='advertising'
    and l.currency='BDT'
    and t.category='advertising'
    and t.currency='BDT'
    and t.status='confirmed'
    and t.verified_at is not null
    and (l.recorded_at at time zone 'utc')::date between p_period_start and p_period_end
    and not exists (
      select 1 from private.creator_ad_revenue_ledger_allocations x
      where x.revenue_ledger_id=l.id
    );

  if v_pool_cents>0 then
    with creator_seconds as (
      select w.creator_id,sum(w.watched_seconds)::bigint seconds
      from public.creator_video_watch_events w
      join public.creator_monetization_applications a
        on a.user_id=w.creator_id and a.status='approved'
      where w.watched_on between p_period_start and p_period_end
      group by w.creator_id
      having sum(w.watched_seconds)>0
    ),
    base_allocations as (
      select creator_id,
        floor((v_pool_cents::numeric*seconds::numeric)/v_total_seconds)::bigint base_cents,
        mod(v_pool_cents::numeric*seconds::numeric,v_total_seconds::numeric) remainder
      from creator_seconds
    ),
    ranked_allocations as (
      select creator_id,base_cents,remainder,
        row_number() over(order by remainder desc,creator_id) rank_no,
        v_pool_cents-sum(base_cents) over() leftover_cents
      from base_allocations
    ),
    final_allocations as (
      select creator_id,
        base_cents+case when rank_no<=leftover_cents then 1 else 0 end amount_cents
      from ranked_allocations
    )
    insert into private.creator_wallet_ledger
      (user_id,amount,entry_type,reference_id,description)
    select creator_id,amount_cents::numeric/100,'ad_revenue',v_batch_id,
      'Share of Justice ULM confirmed platform advertising revenue'
    from final_allocations
    where amount_cents>0;

    select coalesce(sum(amount),0),count(*)::integer
      into v_allocated,v_creator_count
    from private.creator_wallet_ledger
    where reference_id=v_batch_id and entry_type='ad_revenue';
  end if;

  update private.creator_ad_revenue_batches
  set platform_amount=gross_amount-v_allocated,
      creator_pool_amount=v_allocated
  where id=v_batch_id;

  insert into public.admin_audit_logs(actor_id,entity_type,entity_id,action,details)
  values(p_actor,'creator_revenue_batch',v_batch_id::text,'creator_revenue_distributed',
    jsonb_build_object(
      'reference',trim(p_reference),
      'period_start',p_period_start,
      'period_end',p_period_end,
      'gross_amount',v_gross,
      'creator_pool_amount',v_allocated,
      'platform_amount',v_gross-v_allocated,
      'creator_share_pct',70,
      'creator_count',v_creator_count,
      'source','confirmed_revenue_ledger_advertising'
    ));

  return jsonb_build_object(
    'batch_id',v_batch_id,
    'gross_amount',v_gross,
    'creator_pool_amount',v_allocated,
    'platform_amount',v_gross-v_allocated,
    'creators_paid',v_creator_count,
    'creator_share_pct',70,
    'source','confirmed_revenue_ledger_advertising'
  );
end;
$function$;
revoke all on function public.service_distribute_creator_ad_revenue(uuid,date,date,numeric,numeric,text,text) from public, anon, authenticated;
grant execute on function public.service_distribute_creator_ad_revenue(uuid,date,date,numeric,numeric,text,text) to service_role;

CREATE OR REPLACE FUNCTION public.service_get_ad_payment_queue(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'Service role required';
  end if;
  if not exists(select 1 from private.ad_center_admins a where a.user_id=p_actor) then
    raise exception 'Admin permission required';
  end if;
  return jsonb_build_object('success',true,'payments',coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',s.id,'campaign_id',s.campaign_id,'advertiser_id',s.advertiser_id,
      'amount',s.amount,'method',s.method,'reference',s.reference,'proof_url',s.proof_url,
      'status',s.status,'created_at',s.created_at,'title',c.title,'campaign_status',c.status
    ) order by s.created_at asc)
    from private.ad_campaign_payment_submissions s
    join public.ad_campaigns c on c.id=s.campaign_id
    where s.status='pending_review'
  ),'[]'::jsonb));
end;
$function$;
revoke all on function public.service_get_ad_payment_queue(uuid) from public, anon, authenticated;
grant execute on function public.service_get_ad_payment_queue(uuid) to service_role;

CREATE OR REPLACE FUNCTION public.service_get_live_ads(p_viewer_id uuid, p_placement text, p_creator_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_campaign public.ad_campaigns%rowtype;
  v_prepayment private.revenue_transactions%rowtype;
  v_ads jsonb;
  v_day date := (now() at time zone 'Asia/Dhaka')::date;
  v_charge numeric(12,2);
  v_remaining numeric(12,2);
  v_charged_today boolean := false;
  v_daily_charge_id uuid;
  v_daily_revenue_transaction_id uuid;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'Service role required'; end if;
  if p_viewer_id is null then raise exception 'Authenticated viewer required'; end if;
  if p_placement is null or p_placement not in ('feed','stories','sidebar','reels','video') then raise exception 'Unsupported ad placement'; end if;
  if p_placement in ('reels','video') then
    if p_creator_id is null or p_creator_id=p_viewer_id or not exists(
      select 1 from public.creator_monetization_applications a where a.user_id=p_creator_id and a.status='approved'
    ) then return jsonb_build_object('success',true,'ads','[]'::jsonb,'creator_eligible',false); end if;
  end if;

  update public.ad_campaigns c set status='completed'
  where c.status='active' and c.payment_status='paid' and c.total_spent>=c.total_budget
    and not exists(select 1 from private.ad_campaign_daily_charges d where d.campaign_id=c.id and d.charge_day=v_day);

  select c.* into v_campaign
  from public.ad_campaigns c left join public.profiles p on p.id=p_viewer_id
  where c.status='active' and c.payment_status='paid' and c.start_date<=v_day and c.end_date>=v_day
    and c.placement=p_placement and c.destination_url ~* '^https?://' and c.advertiser_id<>p_viewer_id
    and (c.audience_location='Global'
      or (c.audience_location='Bangladesh' and coalesce(nullif(p.country,''),'Bangladesh')='Bangladesh')
      or (coalesce(nullif(p.country,''),'Bangladesh')='Bangladesh' and c.audience_location in (p.division,p.district)))
  order by md5(c.id::text||p_viewer_id::text||v_day::text) limit 1 for update of c;
  if not found then return jsonb_build_object('success',true,'ads','[]'::jsonb); end if;

  select rt.* into v_prepayment from private.revenue_transactions rt
  where rt.source='direct_ad_campaign_prepayment' and rt.category='advertising' and rt.status='confirmed'
    and rt.verified_at is not null and rt.provider_payload->>'campaign_id'=v_campaign.id::text
  order by rt.created_at desc limit 1;
  if not found then return jsonb_build_object('success',true,'ads','[]'::jsonb,'payment_verified',false); end if;

  select exists(select 1 from private.ad_campaign_daily_charges d where d.campaign_id=v_campaign.id and d.charge_day=v_day) into v_charged_today;
  if not v_charged_today then
    v_remaining:=greatest(v_campaign.total_budget-v_campaign.total_spent,0);
    if v_remaining<=0 then update public.ad_campaigns set status='completed' where id=v_campaign.id; return jsonb_build_object('success',true,'ads','[]'::jsonb); end if;
    v_charge:=least(v_campaign.daily_budget,v_remaining);
    insert into private.ad_campaign_daily_charges(campaign_id,charge_day,amount)
    values(v_campaign.id,v_day,v_charge) on conflict(campaign_id,charge_day) do nothing returning id into v_daily_charge_id;
    if v_daily_charge_id is null then
      v_charged_today:=true;
    else
      update public.ad_campaigns set total_spent=total_spent+v_charge where id=v_campaign.id;
      insert into private.revenue_transactions(category,source,amount,currency,payment_method,status,payer_name,payment_reference,description,provider_payload,recorded_by,verified_by,verified_at)
      values('advertising','direct_ad_campaign_daily_charge',round(v_charge,2),'BDT',v_prepayment.payment_method,'confirmed',
        v_prepayment.payer_name,v_prepayment.payment_reference,left('Daily ad placement revenue: '||v_campaign.title,1000),
        jsonb_build_object('campaign_id',v_campaign.id,'daily_charge_id',v_daily_charge_id,'charge_day',v_day,'prepayment_transaction_id',v_prepayment.id),
        v_prepayment.recorded_by,v_prepayment.verified_by,v_prepayment.verified_at)
      returning id into v_daily_revenue_transaction_id;
      insert into private.revenue_ledger(transaction_id,category,amount,currency,description)
      values(v_daily_revenue_transaction_id,'advertising',round(v_charge,2),'BDT',left('Recognized daily ad placement revenue: '||v_campaign.title,1000));
      v_charged_today:=true;
    end if;
  end if;
  if not v_charged_today then return jsonb_build_object('success',true,'ads','[]'::jsonb); end if;
  select jsonb_build_object('id',c.id,'title',c.title,'description',c.description,'creative_url',c.creative_url,
    'destination_url',c.destination_url,'placement',c.placement,'audience_location',c.audience_location)
  into v_ads from public.ad_campaigns c where c.id=v_campaign.id;
  return jsonb_build_object('success',true,'ads',jsonb_build_array(v_ads),'creator_eligible',true);
end;
$function$;
revoke all on function public.service_get_live_ads(uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.service_get_live_ads(uuid,text,uuid) to service_role;

CREATE OR REPLACE FUNCTION public.service_review_ad_campaign(p_actor uuid, p_campaign_id uuid, p_decision text, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_campaign public.ad_campaigns%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'Service role required'; end if;
  if not exists(select 1 from private.ad_center_admins a where a.user_id=p_actor) then raise exception 'Admin permission required'; end if;
  if p_decision not in ('approved','rejected','active','paused') then raise exception 'Invalid campaign decision'; end if;
  select * into v_campaign from public.ad_campaigns where id=p_campaign_id for update;
  if not found then raise exception 'Campaign not found'; end if;
  if p_decision in ('approved','rejected') and v_campaign.status <> 'pending_review' then
    raise exception 'Only pending campaigns can be approved or rejected';
  end if;
  if p_decision='active' then
    if v_campaign.status not in ('approved','paused') then raise exception 'Campaign is not ready to activate'; end if;
    if v_campaign.payment_status <> 'paid' or coalesce(v_campaign.paid_amount,0) < v_campaign.total_budget then
      raise exception 'Verified full payment is required before activation';
    end if;
  end if;
  if p_decision='paused' and v_campaign.status <> 'active' then raise exception 'Only active campaigns can be paused'; end if;
  update public.ad_campaigns set status=p_decision,
    review_note=case when p_decision='rejected' then nullif(trim(coalesce(p_note,'')),'') else review_note end,
    reviewed_by=p_actor,reviewed_at=now()
  where id=p_campaign_id;
  insert into public.admin_audit_logs(actor_id,target_user_id,entity_type,entity_id,action,details)
  values(p_actor,v_campaign.advertiser_id,'ad_campaign',''||p_campaign_id,
    'ad_campaign_'||p_decision,
    jsonb_build_object('previous_status',v_campaign.status,'new_status',p_decision,
      'payment_status',v_campaign.payment_status,'payment_reference',v_campaign.payment_reference,
      'review_note',nullif(trim(coalesce(p_note,'')),'')));
  return jsonb_build_object('success',true,'campaign_id',p_campaign_id,'status',p_decision);
end;
$function$;
revoke all on function public.service_review_ad_campaign(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.service_review_ad_campaign(uuid,uuid,text,text) to service_role;

CREATE OR REPLACE FUNCTION public.service_review_ad_payment(p_actor uuid, p_submission_id uuid, p_decision text, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_submission private.ad_campaign_payment_submissions%rowtype;
  v_campaign public.ad_campaigns%rowtype;
  v_revenue_transaction_id uuid;
  v_payer_name text;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'Service role required'; end if;
  if p_actor is null or not exists(select 1 from private.ad_center_admins a where a.user_id=p_actor) then raise exception 'Admin permission required'; end if;
  if p_decision not in ('approved','rejected') then raise exception 'Invalid decision'; end if;
  select * into v_submission from private.ad_campaign_payment_submissions where id=p_submission_id for update;
  if not found or v_submission.status <> 'pending_review' then raise exception 'Payment submission is not pending'; end if;
  select * into v_campaign from public.ad_campaigns where id=v_submission.campaign_id and advertiser_id=v_submission.advertiser_id for update;
  if not found or v_campaign.status <> 'approved' or v_campaign.payment_status <> 'pending_review' or v_campaign.total_budget <> v_submission.amount then
    raise exception 'Campaign payment state does not match this submission';
  end if;
  update private.ad_campaign_payment_submissions set status=p_decision,review_note=nullif(trim(coalesce(p_note,'')),''),reviewed_by=p_actor,reviewed_at=now()
  where id=p_submission_id and status='pending_review';
  if p_decision='approved' then
    update public.ad_campaigns set payment_status='paid',paid_amount=v_submission.amount,payment_reference=v_submission.reference,payment_verified_at=now(),payment_verified_by=p_actor
    where id=v_campaign.id and advertiser_id=v_submission.advertiser_id;
    select coalesce(nullif(trim(p.display_name),''),v_submission.advertiser_id::text) into v_payer_name from public.profiles p where p.id=v_submission.advertiser_id;
    v_payer_name := coalesce(v_payer_name,v_submission.advertiser_id::text);
    insert into private.revenue_transactions(category,source,amount,currency,payment_method,status,payer_name,payment_reference,description,proof_url,provider_payload,recorded_by,verified_by,verified_at)
    values('advertising','direct_ad_campaign_prepayment',round(v_submission.amount,2),'BDT',
      case when v_submission.method='bank' then 'bank_transfer' else 'gateway' end,'confirmed',v_payer_name,v_submission.reference,
      left('Verified advertiser prepayment: '||v_campaign.title,1000),v_submission.proof_url,
      jsonb_build_object('campaign_id',v_campaign.id,'payment_submission_id',v_submission.id,'submitted_method',v_submission.method),
      p_actor,p_actor,now()) returning id into v_revenue_transaction_id;
  else
    update public.ad_campaigns set payment_status='rejected' where id=v_campaign.id and advertiser_id=v_submission.advertiser_id;
  end if;
  insert into public.admin_audit_logs(actor_id,target_user_id,entity_type,entity_id,action,details)
  values(p_actor,v_submission.advertiser_id,'ad_payment',p_submission_id::text,'ad_payment_'||p_decision,
    jsonb_build_object('campaign_id',v_submission.campaign_id,'amount',v_submission.amount,'method',v_submission.method,
      'reference',v_submission.reference,'revenue_transaction_id',v_revenue_transaction_id,'note',nullif(trim(coalesce(p_note,'')),'')));
  return jsonb_build_object('success',true,'status',p_decision,'campaign_id',v_submission.campaign_id,'revenue_transaction_id',v_revenue_transaction_id);
end;
$function$;
revoke all on function public.service_review_ad_payment(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.service_review_ad_payment(uuid,uuid,text,text) to service_role;

