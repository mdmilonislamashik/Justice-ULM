-- Justice ULM Premium package catalogue and member self-service status.
create table if not exists public.premium_plan_catalog (
  code text primary key,
  title text not null,
  price_bdt integer not null check (price_bdt >= 0),
  duration_days integer not null check (duration_days > 0),
  storage_quota_bytes bigint not null default 1073741824,
  features jsonb not null default '{}'::jsonb,
  is_visible boolean not null default true,
  checkout_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.premium_plan_catalog(code,title,price_bdt,duration_days,storage_quota_bytes,features,is_visible,checkout_enabled)
values
('premium_monthly','Premium Monthly',99,30,10737418240,
 '{"premium_badge":true,"ad_free":true,"creator_analytics":true,"profile_customization":true,"priority_support":true,"live_enhancements":true,"premium_community":true}'::jsonb,true,false),
('premium_yearly','Premium Yearly',999,365,10737418240,
 '{"premium_badge":true,"ad_free":true,"creator_analytics":true,"profile_customization":true,"priority_support":true,"live_enhancements":true,"premium_community":true}'::jsonb,true,false)
on conflict(code) do update set title=excluded.title,price_bdt=excluded.price_bdt,duration_days=excluded.duration_days,
 storage_quota_bytes=excluded.storage_quota_bytes,features=excluded.features,is_visible=true,updated_at=now();

alter table public.premium_plan_catalog enable row level security;
revoke all on public.premium_plan_catalog from public, anon, authenticated;
grant select on public.premium_plan_catalog to service_role;

create or replace function public.get_my_premium_membership()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_membership public.premium_memberships%rowtype;
  v_plan public.premium_plan_catalog%rowtype;
begin
  if v_user is null then
    return jsonb_build_object('is_premium',false,'membership',null,'plan',null);
  end if;
  select * into v_membership
  from public.premium_memberships
  where user_id=v_user and status='active' and starts_at <= now() and expires_at > now()
  order by expires_at desc limit 1;
  if not found then
    return jsonb_build_object('is_premium',false,'membership',null,'plan',null);
  end if;
  select * into v_plan from public.premium_plan_catalog where code='premium_monthly';
  return jsonb_build_object(
    'is_premium',true,
    'membership',jsonb_build_object('id',v_membership.id,'tier',v_membership.tier,'starts_at',v_membership.starts_at,'expires_at',v_membership.expires_at,'status',v_membership.status),
    'plan',jsonb_build_object('code',v_plan.code,'title',v_plan.title,'storage_quota_bytes',v_plan.storage_quota_bytes,'features',v_plan.features)
  );
end;
$$;
revoke all on function public.get_my_premium_membership() from public, anon;
grant execute on function public.get_my_premium_membership() to authenticated, service_role;
notify pgrst, 'reload schema';