create or replace function public.service_review_ad_payment(
  p_actor uuid,p_submission_id uuid,p_decision text,p_note text default null
)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_submission private.ad_campaign_payment_submissions%rowtype;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then raise exception 'Service role required'; end if;
  if not exists(select 1 from private.ad_center_admins a where a.user_id=p_actor) then raise exception 'Admin permission required'; end if;
  if p_decision not in ('approved','rejected') then raise exception 'Invalid decision'; end if;
  select * into v_submission from private.ad_campaign_payment_submissions where id=p_submission_id for update;
  if not found or v_submission.status <> 'pending_review' then raise exception 'Payment submission is not pending'; end if;
  update private.ad_campaign_payment_submissions set status=p_decision,
    review_note=nullif(trim(coalesce(p_note,'')),''),reviewed_by=p_actor,reviewed_at=now() where id=p_submission_id;
  if p_decision='approved' then
    update public.ad_campaigns set payment_status='paid',paid_amount=v_submission.amount,
      payment_reference=v_submission.reference,payment_verified_at=now(),payment_verified_by=p_actor
      where id=v_submission.campaign_id and advertiser_id=v_submission.advertiser_id;
  else
    update public.ad_campaigns set payment_status='rejected'
      where id=v_submission.campaign_id and advertiser_id=v_submission.advertiser_id;
  end if;
  insert into public.admin_audit_logs(actor_id,target_user_id,entity_type,entity_id,action,details)
  values(p_actor,v_submission.advertiser_id,'ad_payment',p_submission_id::text,
    'ad_payment_'||p_decision,
    jsonb_build_object('campaign_id',v_submission.campaign_id,'amount',v_submission.amount,
      'method',v_submission.method,'reference',v_submission.reference,'note',nullif(trim(coalesce(p_note,'')),'')));
  return jsonb_build_object('success',true,'status',p_decision,'campaign_id',v_submission.campaign_id);
end;
$function$;

create or replace function public.service_review_ad_campaign(
  p_actor uuid,p_campaign_id uuid,p_decision text,p_note text default null
)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_campaign public.ad_campaigns%rowtype;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then raise exception 'Service role required'; end if;
  if not exists(select 1 from private.ad_center_admins a where a.user_id=p_actor) then raise exception 'Admin permission required'; end if;
  if p_decision not in ('approved','rejected','active','paused') then raise exception 'Invalid campaign decision'; end if;
  select * into v_campaign from public.ad_campaigns where id=p_campaign_id for update;
  if not found then raise exception 'Campaign not found'; end if;
  if p_decision in ('approved','rejected') and v_campaign.status <> 'pending_review' then raise exception 'Only pending campaigns can be approved or rejected'; end if;
  if p_decision='active' then
    if v_campaign.status not in ('approved','paused') then raise exception 'Campaign is not ready to activate'; end if;
    if v_campaign.payment_status <> 'paid' or coalesce(v_campaign.paid_amount,0) < v_campaign.total_budget then raise exception 'Verified full payment is required before activation'; end if;
  end if;
  if p_decision='paused' and v_campaign.status <> 'active' then raise exception 'Only active campaigns can be paused'; end if;
  update public.ad_campaigns set status=p_decision,
    review_note=case when p_decision='rejected' then nullif(trim(coalesce(p_note,'')),'') else review_note end,
    reviewed_by=p_actor,reviewed_at=now() where id=p_campaign_id;
  insert into public.admin_audit_logs(actor_id,target_user_id,entity_type,entity_id,action,details)
  values(p_actor,v_campaign.advertiser_id,'ad_campaign',p_campaign_id::text,
    'ad_campaign_'||p_decision,
    jsonb_build_object('previous_status',v_campaign.status,'new_status',p_decision,
      'payment_status',v_campaign.payment_status,'payment_reference',v_campaign.payment_reference,
      'review_note',nullif(trim(coalesce(p_note,'')),'')));
  return jsonb_build_object('success',true,'campaign_id',p_campaign_id,'status',p_decision);
end;
$function$;

revoke all on function public.service_review_ad_campaign(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.service_review_ad_campaign(uuid,uuid,text,text) to service_role;
