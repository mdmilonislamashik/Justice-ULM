-- Admin-managed Premium Membership assignments for Justice ULM.
create table if not exists public.premium_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  tier text not null default 'premium' check (tier in ('premium')),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status text not null default 'active' check (status in ('active','expired','revoked')),
  granted_by uuid not null references auth.users(id),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id),
  constraint premium_membership_valid_period check (expires_at > starts_at)
);
create index if not exists premium_memberships_status_expiry_idx
  on public.premium_memberships(status, expires_at desc);
create index if not exists premium_memberships_granted_by_idx
  on public.premium_memberships(granted_by, created_at desc);

create table if not exists public.premium_membership_events (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.premium_memberships(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid not null references auth.users(id),
  event_type text not null check (event_type in ('granted','extended','revoked')),
  duration_days integer,
  previous_expires_at timestamptz,
  new_expires_at timestamptz,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists premium_membership_events_user_idx
  on public.premium_membership_events(user_id, created_at desc);

alter table public.premium_memberships enable row level security;
alter table public.premium_membership_events enable row level security;
revoke all on public.premium_memberships, public.premium_membership_events from public, anon, authenticated;
grant all on public.premium_memberships, public.premium_membership_events to service_role;

create or replace function public.admin_grant_premium_membership(
  p_actor uuid, p_user_id uuid, p_duration_days integer, p_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current public.premium_memberships%rowtype;
  v_membership public.premium_memberships%rowtype;
  v_start timestamptz;
  v_base timestamptz;
  v_event text;
begin
  if not exists (select 1 from private.ad_center_admins a where a.user_id = p_actor) then
    raise exception 'Admin permission required';
  end if;
  if p_user_id is null or p_duration_days is null or p_duration_days < 1 or p_duration_days > 3650 then
    raise exception 'Membership duration must be between 1 and 3650 days';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception 'Target user was not found';
  end if;

  select * into v_current
  from public.premium_memberships
  where user_id = p_user_id
  for update;

  if found and v_current.status = 'active' and v_current.expires_at > now() then
    v_start := v_current.starts_at;
    v_base := v_current.expires_at;
    v_event := 'extended';
  else
    v_start := now();
    v_base := now();
    v_event := 'granted';
  end if;

  insert into public.premium_memberships(
    user_id, tier, starts_at, expires_at, status, granted_by, note,
    updated_at, revoked_at, revoked_by
  ) values (
    p_user_id, 'premium', v_start, v_base + make_interval(days => p_duration_days),
    'active', p_actor, nullif(left(trim(coalesce(p_note, '')), 1000), ''),
    now(), null, null
  )
  on conflict (user_id) do update set
    tier = excluded.tier,
    starts_at = excluded.starts_at,
    expires_at = excluded.expires_at,
    status = 'active',
    granted_by = p_actor,
    note = excluded.note,
    updated_at = now(),
    revoked_at = null,
    revoked_by = null
  returning * into v_membership;

  insert into public.premium_membership_events(
    membership_id, user_id, actor_id, event_type, duration_days,
    previous_expires_at, new_expires_at, note
  ) values (
    v_membership.id, p_user_id, p_actor, v_event, p_duration_days,
    case when v_event = 'extended' then v_current.expires_at else null end,
    v_membership.expires_at, v_membership.note
  );

  return jsonb_build_object(
    'success', true, 'membership_id', v_membership.id,
    'user_id', p_user_id, 'starts_at', v_membership.starts_at,
    'expires_at', v_membership.expires_at, 'event_type', v_event
  );
end;
$$;
revoke all on function public.admin_grant_premium_membership(uuid, uuid, integer, text) from public, anon, authenticated;
grant execute on function public.admin_grant_premium_membership(uuid, uuid, integer, text) to service_role;

create or replace function public.admin_revoke_premium_membership(
  p_actor uuid, p_membership_id uuid, p_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.premium_memberships%rowtype;
begin
  if not exists (select 1 from private.ad_center_admins a where a.user_id = p_actor) then
    raise exception 'Admin permission required';
  end if;
  select * into v_membership
  from public.premium_memberships
  where id = p_membership_id
  for update;
  if not found then raise exception 'Membership not found'; end if;
  if v_membership.status <> 'active' then raise exception 'This membership is not active'; end if;

  update public.premium_memberships
  set status = 'revoked', revoked_at = now(), revoked_by = p_actor,
      note = coalesce(nullif(left(trim(coalesce(p_note, '')), 1000), ''), note),
      updated_at = now()
  where id = p_membership_id
  returning * into v_membership;

  insert into public.premium_membership_events(
    membership_id, user_id, actor_id, event_type, previous_expires_at,
    new_expires_at, note
  ) values (
    v_membership.id, v_membership.user_id, p_actor, 'revoked',
    v_membership.expires_at, v_membership.expires_at, v_membership.note
  );

  return jsonb_build_object('success', true, 'membership_id', v_membership.id,
    'user_id', v_membership.user_id, 'status', 'revoked');
end;
$$;
revoke all on function public.admin_revoke_premium_membership(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_revoke_premium_membership(uuid, uuid, text) to service_role;

notify pgrst, 'reload schema';
