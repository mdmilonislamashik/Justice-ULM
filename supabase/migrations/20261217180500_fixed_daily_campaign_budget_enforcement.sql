-- Fixed daily-charge campaign budget enforcement.
-- A campaign reserves one daily charge (capped by remaining total budget) on its first eligible ad serve each Asia/Dhaka day.
-- That reservation keeps the day's sponsored delivery active; the next day requires a new charge.
alter table public.ad_campaigns
  add column if not exists total_spent numeric(12,2) not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'ad_campaigns_total_spent_bounds'
      and conrelid = 'public.ad_campaigns'::regclass
  ) then
    alter table public.ad_campaigns
      add constraint ad_campaigns_total_spent_bounds
      check (total_spent >= 0 and total_spent <= total_budget);
  end if;
end;
$$;

create table if not exists private.ad_campaign_daily_charges (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.ad_campaigns(id) on delete cascade,
  charge_day date not null,
  amount numeric(12,2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  constraint ad_campaign_daily_charges_campaign_day_key unique (campaign_id, charge_day)
);

alter table private.ad_campaign_daily_charges enable row level security;
revoke all on table private.ad_campaign_daily_charges from public, anon, authenticated;
grant all on table private.ad_campaign_daily_charges to service_role;

create index if not exists ad_campaign_daily_charges_day_idx
  on private.ad_campaign_daily_charges (charge_day, campaign_id);

create or replace function public.service_get_live_ads(p_viewer_id uuid, p_placement text default 'feed')
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_campaign public.ad_campaigns%rowtype;
  v_ads jsonb;
  v_day date := (now() at time zone 'Asia/Dhaka')::date;
  v_charge numeric(12,2);
  v_remaining numeric(12,2);
  v_charged_today boolean := false;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Service role required';
  end if;
  if p_viewer_id is null then raise exception 'Authenticated viewer required'; end if;
  if p_placement is null or p_placement not in ('feed', 'stories', 'sidebar') then
    raise exception 'Unsupported ad placement';
  end if;

  update public.ad_campaigns c
  set status = 'completed'
  where c.status = 'active'
    and c.payment_status = 'paid'
    and c.total_spent >= c.total_budget
    and not exists (
      select 1 from private.ad_campaign_daily_charges d
      where d.campaign_id = c.id and d.charge_day = v_day
    );

  select c.* into v_campaign
  from public.ad_campaigns c
  left join public.profiles p on p.id = p_viewer_id
  where c.status = 'active'
    and c.payment_status = 'paid'
    and c.start_date <= v_day
    and c.end_date >= v_day
    and c.placement = p_placement
    and c.destination_url ~* '^https?://'
    and c.advertiser_id <> p_viewer_id
    and (
      c.audience_location = 'Global'
      or (c.audience_location = 'Bangladesh' and coalesce(nullif(p.country, ''), 'Bangladesh') = 'Bangladesh')
      or (coalesce(nullif(p.country, ''), 'Bangladesh') = 'Bangladesh' and c.audience_location in (p.division, p.district))
    )
  order by md5(c.id::text || p_viewer_id::text || v_day::text)
  limit 1
  for update of c;

  if not found then
    return jsonb_build_object('success', true, 'ads', '[]'::jsonb);
  end if;

  select exists (
    select 1 from private.ad_campaign_daily_charges d
    where d.campaign_id = v_campaign.id and d.charge_day = v_day
  ) into v_charged_today;

  if not v_charged_today then
    v_remaining := greatest(v_campaign.total_budget - v_campaign.total_spent, 0);
    if v_remaining <= 0 then
      update public.ad_campaigns set status = 'completed' where id = v_campaign.id;
      return jsonb_build_object('success', true, 'ads', '[]'::jsonb);
    end if;

    v_charge := least(v_campaign.daily_budget, v_remaining);
    insert into private.ad_campaign_daily_charges(campaign_id, charge_day, amount)
    values (v_campaign.id, v_day, v_charge)
    on conflict (campaign_id, charge_day) do nothing;

    if not found then
      select exists (
        select 1 from private.ad_campaign_daily_charges d
        where d.campaign_id = v_campaign.id and d.charge_day = v_day
      ) into v_charged_today;
    else
      update public.ad_campaigns
      set total_spent = total_spent + v_charge
      where id = v_campaign.id;
      v_charged_today := true;
    end if;
  end if;

  if not v_charged_today then
    return jsonb_build_object('success', true, 'ads', '[]'::jsonb);
  end if;

  select jsonb_build_object(
    'id', c.id, 'title', c.title, 'description', c.description,
    'creative_url', c.creative_url, 'destination_url', c.destination_url,
    'placement', c.placement, 'audience_location', c.audience_location
  ) into v_ads
  from public.ad_campaigns c
  where c.id = v_campaign.id;

  return jsonb_build_object('success', true, 'ads', jsonb_build_array(v_ads));
end;
$function$;

create or replace function public.service_record_ad_event(p_campaign_id uuid, p_viewer_id uuid, p_event_type text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_campaign public.ad_campaigns%rowtype;
  v_inserted uuid;
  v_day date := (now() at time zone 'Asia/Dhaka')::date;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then
    raise exception 'Service role required';
  end if;
  if p_viewer_id is null or p_event_type not in ('impression','click') then
    raise exception 'Invalid ad event';
  end if;

  select * into v_campaign
  from public.ad_campaigns c
  where c.id = p_campaign_id
    and c.status = 'active'
    and c.payment_status = 'paid'
    and c.start_date <= v_day
    and c.end_date >= v_day
    and c.advertiser_id <> p_viewer_id
  for update;

  if not found then
    return jsonb_build_object('success', false, 'counted', false, 'error', 'Ad is not active');
  end if;

  if not exists (
    select 1 from private.ad_campaign_daily_charges d
    where d.campaign_id = p_campaign_id and d.charge_day = v_day
  ) then
    return jsonb_build_object('success', false, 'counted', false, 'error', 'Daily campaign budget is not reserved');
  end if;

  if p_event_type = 'click' and not exists (
    select 1 from private.ad_campaign_events e
    where e.campaign_id = p_campaign_id and e.viewer_id = p_viewer_id
      and e.event_type = 'impression' and e.event_day = v_day
  ) then
    return jsonb_build_object('success', false, 'counted', false, 'error', 'Click requires a valid impression');
  end if;

  insert into private.ad_campaign_events(campaign_id,viewer_id,event_type,event_day)
  values(p_campaign_id,p_viewer_id,p_event_type,v_day)
  on conflict (campaign_id,viewer_id,event_type,event_day) do nothing
  returning id into v_inserted;

  if v_inserted is null then
    return jsonb_build_object('success', true, 'counted', false);
  end if;

  if p_event_type = 'impression' then
    update public.ad_campaigns set impressions = impressions + 1 where id = p_campaign_id;
  else
    update public.ad_campaigns set clicks = clicks + 1 where id = p_campaign_id;
  end if;

  return jsonb_build_object(
    'success', true, 'counted', true,
    'destination_url', case when p_event_type='click' then v_campaign.destination_url else null end
  );
end;
$function$;

revoke all on function public.service_get_live_ads(uuid,text) from public, anon, authenticated;
revoke all on function public.service_record_ad_event(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.service_get_live_ads(uuid,text) to service_role;
grant execute on function public.service_record_ad_event(uuid,uuid,text) to service_role;
