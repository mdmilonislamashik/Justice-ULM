
create unique index if not exists revenue_transactions_direct_ad_prepayment_unique
  on private.revenue_transactions ((provider_payload->>'payment_submission_id'))
  where source = 'direct_ad_campaign_prepayment';
create unique index if not exists revenue_transactions_direct_ad_daily_charge_unique
  on private.revenue_transactions ((provider_payload->>'daily_charge_id'))
  where source = 'direct_ad_campaign_daily_charge';

create or replace function public.service_review_ad_payment(
  p_actor uuid,p_submission_id uuid,p_decision text,p_note text default null
) returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_submission private.ad_campaign_payment_submissions%rowtype;
  v_campaign public.ad_campaigns%rowtype;
  v_revenue_transaction_id uuid;
  v_payer_name text;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then raise exception 'Service role required'; end if;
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

drop function if exists public.service_get_live_ads(uuid,text,uuid);
create function public.service_get_live_ads(p_viewer_id uuid,p_placement text,p_creator_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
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
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then raise exception 'Service role required'; end if;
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

revoke all on function public.service_review_ad_payment(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.service_review_ad_payment(uuid,uuid,text,text) to service_role;
revoke all on function public.service_get_live_ads(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.service_get_live_ads(uuid,text,uuid) to service_role;
