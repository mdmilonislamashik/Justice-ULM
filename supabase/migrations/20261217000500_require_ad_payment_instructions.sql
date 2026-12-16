create or replace function public.service_submit_ad_payment(
  p_advertiser_id uuid,p_campaign_id uuid,p_amount numeric,p_method text,p_reference text,p_proof_url text default null
) returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_id uuid;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then raise exception 'Service role required'; end if;
  if p_advertiser_id is null or p_amount <= 0 or p_method not in ('bank','bkash','nagad','rocket')
    or length(trim(coalesce(p_reference,''))) < 4 then raise exception 'Invalid payment details'; end if;
  if coalesce((select s.instructions from private.ad_payment_settings s where s.id=true),'') = '' then
    raise exception 'Admin has not configured advertiser payment instructions yet';
  end if;
  if not exists(select 1 from public.ad_campaigns c where c.id=p_campaign_id and c.advertiser_id=p_advertiser_id
    and c.status='approved' and c.payment_status in ('unpaid','rejected') and c.total_budget=p_amount) then
    raise exception 'Campaign must be approved and payment must match its total budget';
  end if;
  insert into private.ad_campaign_payment_submissions(campaign_id,advertiser_id,amount,method,reference,proof_url)
    values(p_campaign_id,p_advertiser_id,p_amount,p_method,trim(p_reference),nullif(trim(coalesce(p_proof_url,'')),''))
    returning id into v_id;
  update public.ad_campaigns set payment_status='pending_review' where id=p_campaign_id;
  return jsonb_build_object('success',true,'submission_id',v_id,'status','pending_review');
end;
$function$;
