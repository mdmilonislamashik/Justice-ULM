alter table public.ad_campaigns
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists paid_amount numeric(12,2),
  add column if not exists payment_reference text,
  add column if not exists payment_verified_at timestamptz,
  add column if not exists payment_verified_by uuid references auth.users(id) on delete set null;

alter table public.ad_campaigns drop constraint if exists ad_campaigns_payment_status_check;
alter table public.ad_campaigns add constraint ad_campaigns_payment_status_check
  check (payment_status in ('unpaid','pending_review','paid','rejected'));

create table if not exists private.ad_campaign_payment_submissions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.ad_campaigns(id) on delete cascade,
  advertiser_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('bank','bkash','nagad','rocket')),
  reference text not null check (char_length(trim(reference)) >= 4),
  proof_url text,
  status text not null default 'pending_review' check (status in ('pending_review','approved','rejected')),
  review_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists ad_payment_reference_unique on private.ad_campaign_payment_submissions (lower(reference));
create index if not exists ad_payment_queue_idx on private.ad_campaign_payment_submissions (status, created_at desc);
create index if not exists ad_payment_campaign_idx on private.ad_campaign_payment_submissions (campaign_id, created_at desc);

create table if not exists private.ad_campaign_events (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.ad_campaigns(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null check (event_type in ('impression','click')),
  event_day date not null default (now() at time zone 'utc')::date,
  created_at timestamptz not null default now(),
  constraint ad_campaign_event_daily_unique unique (campaign_id, viewer_id, event_type, event_day)
);
create index if not exists ad_campaign_events_campaign_day_idx on private.ad_campaign_events (campaign_id, event_day desc);

alter table private.ad_campaign_payment_submissions enable row level security;
alter table private.ad_campaign_events enable row level security;
revoke all on private.ad_campaign_payment_submissions from public, anon, authenticated;
revoke all on private.ad_campaign_events from public, anon, authenticated;
grant all on private.ad_campaign_payment_submissions to service_role;
grant all on private.ad_campaign_events to service_role;

create or replace function public.service_get_live_ads(p_viewer_id uuid, p_placement text default 'feed')
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_ads jsonb;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then raise exception 'Service role required'; end if;
  if p_viewer_id is null or p_placement <> 'feed' then raise exception 'Only authenticated News Feed ad requests are enabled'; end if;
  select coalesce(jsonb_agg(x.ad), '[]'::jsonb) into v_ads
  from (
    select jsonb_build_object('id',c.id,'title',c.title,'description',c.description,'creative_url',c.creative_url,
      'destination_url',c.destination_url,'placement',c.placement,'audience_location',c.audience_location) as ad
    from public.ad_campaigns c
    left join public.profiles p on p.id=p_viewer_id
    where c.status='active' and c.payment_status='paid'
      and c.start_date <= (now() at time zone 'utc')::date and c.end_date >= (now() at time zone 'utc')::date
      and c.placement='feed' and c.advertiser_id <> p_viewer_id
      and (c.audience_location='Global'
        or (c.audience_location='Bangladesh' and coalesce(nullif(p.country,''),'Bangladesh')='Bangladesh')
        or (coalesce(nullif(p.country,''),'Bangladesh')='Bangladesh' and c.audience_location in (p.division,p.district)))
    order by md5(c.id::text || p_viewer_id::text || (now() at time zone 'utc')::date::text)
    limit 1
  ) x;
  return jsonb_build_object('success',true,'ads',v_ads);
end;
$function$;

create or replace function public.service_record_ad_event(p_campaign_id uuid,p_viewer_id uuid,p_event_type text)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_campaign public.ad_campaigns%rowtype; v_inserted uuid;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then raise exception 'Service role required'; end if;
  if p_viewer_id is null or p_event_type not in ('impression','click') then raise exception 'Invalid ad event'; end if;
  select * into v_campaign from public.ad_campaigns c where c.id=p_campaign_id and c.status='active'
    and c.payment_status='paid' and c.start_date <= (now() at time zone 'utc')::date
    and c.end_date >= (now() at time zone 'utc')::date and c.advertiser_id <> p_viewer_id for update;
  if not found then return jsonb_build_object('success',false,'counted',false,'error','Ad is not active'); end if;
  insert into private.ad_campaign_events(campaign_id,viewer_id,event_type)
    values(p_campaign_id,p_viewer_id,p_event_type)
    on conflict (campaign_id,viewer_id,event_type,event_day) do nothing returning id into v_inserted;
  if v_inserted is null then return jsonb_build_object('success',true,'counted',false); end if;
  if p_event_type='impression' then update public.ad_campaigns set impressions=impressions+1 where id=p_campaign_id;
  else update public.ad_campaigns set clicks=clicks+1 where id=p_campaign_id; end if;
  return jsonb_build_object('success',true,'counted',true,
    'destination_url',case when p_event_type='click' then v_campaign.destination_url else null end);
end;
$function$;

create or replace function public.service_submit_ad_payment(
  p_advertiser_id uuid,p_campaign_id uuid,p_amount numeric,p_method text,p_reference text,p_proof_url text default null
) returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_id uuid;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then raise exception 'Service role required'; end if;
  if p_advertiser_id is null or p_amount <= 0 or p_method not in ('bank','bkash','nagad','rocket')
    or length(trim(coalesce(p_reference,''))) < 4 then raise exception 'Invalid payment details'; end if;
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

create or replace function public.service_get_ad_payment_queue(p_actor uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then raise exception 'Service role required'; end if;
  if not exists(select 1 from private.ad_center_admins a where a.user_id=p_actor) then raise exception 'Admin permission required'; end if;
  return jsonb_build_object('success',true,'payments',coalesce((
    select jsonb_agg(jsonb_build_object('id',s.id,'campaign_id',s.campaign_id,'advertiser_id',s.advertiser_id,
      'amount',s.amount,'method',s.method,'reference',s.reference,'proof_url',s.proof_url,'status',s.status,
      'created_at',s.created_at,'title',c.title,'campaign_status',c.status)
    order by s.created_at asc)
    from private.ad_campaign_payment_submissions s join public.ad_campaigns c on c.id=s.campaign_id
    where s.status='pending_review'
  ),'[]'::jsonb));
end;
$function$;

create or replace function public.service_review_ad_payment(p_actor uuid,p_submission_id uuid,p_decision text,p_note text default null)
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
  return jsonb_build_object('success',true,'status',p_decision,'campaign_id',v_submission.campaign_id);
end;
$function$;

revoke all on function public.service_get_live_ads(uuid,text) from public,anon,authenticated;
revoke all on function public.service_record_ad_event(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.service_submit_ad_payment(uuid,uuid,numeric,text,text,text) from public,anon,authenticated;
revoke all on function public.service_get_ad_payment_queue(uuid) from public,anon,authenticated;
revoke all on function public.service_review_ad_payment(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.service_get_live_ads(uuid,text) to service_role;
grant execute on function public.service_record_ad_event(uuid,uuid,text) to service_role;
grant execute on function public.service_submit_ad_payment(uuid,uuid,numeric,text,text,text) to service_role;
grant execute on function public.service_get_ad_payment_queue(uuid) to service_role;
grant execute on function public.service_review_ad_payment(uuid,uuid,text,text) to service_role;
