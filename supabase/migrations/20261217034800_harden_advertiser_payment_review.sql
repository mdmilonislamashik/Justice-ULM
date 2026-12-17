-- Harden advertiser payment submission and admin verification against concurrent requests.
create or replace function public.service_submit_ad_payment(
  p_advertiser_id uuid,
  p_campaign_id uuid,
  p_amount numeric,
  p_method text,
  p_reference text,
  p_proof_url text default null
)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_id uuid;
  v_campaign public.ad_campaigns%rowtype;
  v_reference text := trim(coalesce(p_reference,''));
  v_proof text := nullif(trim(coalesce(p_proof_url,'')),'');
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then raise exception 'Service role required'; end if;
  if p_advertiser_id is null or p_campaign_id is null or p_amount is null or p_amount <= 0
    or p_amount <> round(p_amount,2) or p_method not in ('bank','bkash','nagad','rocket')
    or length(v_reference) < 4 or length(v_reference) > 120 then raise exception 'Invalid payment details'; end if;
  if v_proof is not null and v_proof !~* '^https://[^[:space:]]+$' then raise exception 'Payment proof URL must use HTTPS'; end if;
  if coalesce((select s.instructions from private.ad_payment_settings s where s.id=true),'') = '' then
    raise exception 'Admin has not configured advertiser payment instructions yet';
  end if;
  select * into v_campaign from public.ad_campaigns c
  where c.id=p_campaign_id and c.advertiser_id=p_advertiser_id for update;
  if not found or v_campaign.status <> 'approved' or v_campaign.payment_status not in ('unpaid','rejected')
    or v_campaign.total_budget <> p_amount then
    raise exception 'Campaign must be approved, unpaid, and payment must match its total budget';
  end if;
  if exists(select 1 from private.ad_campaign_payment_submissions s
    where s.campaign_id=p_campaign_id and s.status='pending_review') then
    raise exception 'A payment submission is already awaiting review for this campaign';
  end if;
  insert into private.ad_campaign_payment_submissions(campaign_id,advertiser_id,amount,method,reference,proof_url)
  values(p_campaign_id,p_advertiser_id,p_amount,p_method,v_reference,v_proof) returning id into v_id;
  update public.ad_campaigns set payment_status='pending_review'
  where id=p_campaign_id and advertiser_id=p_advertiser_id;
  return jsonb_build_object('success',true,'submission_id',v_id,'status','pending_review');
end;
$function$;

create or replace function public.service_review_ad_payment(
  p_actor uuid,p_submission_id uuid,p_decision text,p_note text default null
)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_submission private.ad_campaign_payment_submissions%rowtype;
  v_campaign public.ad_campaigns%rowtype;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then raise exception 'Service role required'; end if;
  if p_actor is null or not exists(select 1 from private.ad_center_admins a where a.user_id=p_actor) then raise exception 'Admin permission required'; end if;
  if p_decision not in ('approved','rejected') then raise exception 'Invalid decision'; end if;
  select * into v_submission from private.ad_campaign_payment_submissions where id=p_submission_id for update;
  if not found or v_submission.status <> 'pending_review' then raise exception 'Payment submission is not pending'; end if;
  select * into v_campaign from public.ad_campaigns
  where id=v_submission.campaign_id and advertiser_id=v_submission.advertiser_id for update;
  if not found or v_campaign.status <> 'approved' or v_campaign.payment_status <> 'pending_review'
    or v_campaign.total_budget <> v_submission.amount then
    raise exception 'Campaign payment state does not match this submission';
  end if;
  update private.ad_campaign_payment_submissions set status=p_decision,
    review_note=nullif(trim(coalesce(p_note,'')),''),reviewed_by=p_actor,reviewed_at=now()
  where id=p_submission_id and status='pending_review';
  if p_decision='approved' then
    update public.ad_campaigns set payment_status='paid',paid_amount=v_submission.amount,
      payment_reference=v_submission.reference,payment_verified_at=now(),payment_verified_by=p_actor
    where id=v_campaign.id and advertiser_id=v_submission.advertiser_id;
  else
    update public.ad_campaigns set payment_status='rejected'
    where id=v_campaign.id and advertiser_id=v_submission.advertiser_id;
  end if;
  insert into public.admin_audit_logs(actor_id,target_user_id,entity_type,entity_id,action,details)
  values(p_actor,v_submission.advertiser_id,'ad_payment',p_submission_id::text,'ad_payment_'||p_decision,
    jsonb_build_object('campaign_id',v_submission.campaign_id,'amount',v_submission.amount,
      'method',v_submission.method,'reference',v_submission.reference,
      'note',nullif(trim(coalesce(p_note,'')),'')));
  return jsonb_build_object('success',true,'status',p_decision,'campaign_id',v_submission.campaign_id);
end;
$function$;

revoke all on function public.service_submit_ad_payment(uuid,uuid,numeric,text,text,text) from public,anon,authenticated;
grant execute on function public.service_submit_ad_payment(uuid,uuid,numeric,text,text,text) to service_role;
revoke all on function public.service_review_ad_payment(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.service_review_ad_payment(uuid,uuid,text,text) to service_role;

drop index if exists private.ad_payment_reference_unique;
create unique index ad_payment_reference_unique on private.ad_campaign_payment_submissions(lower(trim(reference)));
