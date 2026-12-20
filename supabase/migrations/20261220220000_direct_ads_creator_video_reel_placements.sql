
alter table public.ad_campaigns
  drop constraint if exists ad_campaigns_placement_check;
alter table public.ad_campaigns
  add constraint ad_campaigns_placement_check
  check (placement = any (array['feed','sidebar','stories','reels','video']));

create or replace function public.service_get_live_ads(
  p_viewer_id uuid,
  p_placement text default 'feed',
  p_creator_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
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
  if p_placement is null or p_placement not in ('feed','stories','sidebar','reels','video') then
    raise exception 'Unsupported ad placement';
  end if;

  if p_placement in ('reels','video') then
    if p_creator_id is null or p_creator_id = p_viewer_id or not exists (
      select 1 from public.creator_monetization_applications a
      where a.user_id = p_creator_id and a.status = 'approved'
    ) then
      return jsonb_build_object('success', true, 'ads', '[]'::jsonb, 'creator_eligible', false);
    end if;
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
      update public.ad_campaigns set total_spent = total_spent + v_charge where id = v_campaign.id;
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

  return jsonb_build_object('success', true, 'ads', jsonb_build_array(v_ads), 'creator_eligible', true);
end;
$function$;

create or replace function public.service_get_live_ads(p_viewer_id uuid, p_placement text default 'feed')
returns jsonb
language sql
security definer
set search_path = ''
as $function$
  select public.service_get_live_ads(p_viewer_id, p_placement, null::uuid);
$function$;

revoke all on function public.service_get_live_ads(uuid,text) from public, anon, authenticated;
revoke all on function public.service_get_live_ads(uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.service_get_live_ads(uuid,text) to service_role;
grant execute on function public.service_get_live_ads(uuid,text,uuid) to service_role;
