create or replace function public.service_get_live_ads(
  p_viewer_id uuid,
  p_placement text default 'feed'
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_ads jsonb;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Service role required';
  end if;

  if p_viewer_id is null then
    raise exception 'Authenticated viewer required';
  end if;

  if p_placement is null or p_placement not in ('feed', 'stories', 'sidebar') then
    raise exception 'Unsupported ad placement';
  end if;

  select coalesce(jsonb_agg(x.ad), '[]'::jsonb)
    into v_ads
  from (
    select jsonb_build_object(
      'id', c.id,
      'title', c.title,
      'description', c.description,
      'creative_url', c.creative_url,
      'destination_url', c.destination_url,
      'placement', c.placement,
      'audience_location', c.audience_location
    ) as ad
    from public.ad_campaigns c
    left join public.profiles p on p.id = p_viewer_id
    where c.status = 'active'
      and c.payment_status = 'paid'
      and c.start_date <= (now() at time zone 'utc')::date
      and c.end_date >= (now() at time zone 'utc')::date
      and c.placement = p_placement
      and c.destination_url ~* '^https?://'
      and c.advertiser_id <> p_viewer_id
      and (
        c.audience_location = 'Global'
        or (
          c.audience_location = 'Bangladesh'
          and coalesce(nullif(p.country, ''), 'Bangladesh') = 'Bangladesh'
        )
        or (
          coalesce(nullif(p.country, ''), 'Bangladesh') = 'Bangladesh'
          and c.audience_location in (p.division, p.district)
        )
      )
    order by md5(c.id::text || p_viewer_id::text || (now() at time zone 'utc')::date::text)
    limit 1
  ) x;

  return jsonb_build_object('success', true, 'ads', v_ads);
end;
$function$;

revoke all on function public.service_get_live_ads(uuid, text) from public, anon, authenticated;
grant execute on function public.service_get_live_ads(uuid, text) to service_role;
