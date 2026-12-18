-- Scope the custom cover to the one user in the private admin allowlist.
alter table public.admin_profile_cover_code
  add column if not exists owner_id uuid references auth.users(id);
update public.admin_profile_cover_code
set owner_id=(select user_id from private.ad_center_admins order by created_at asc limit 1)
where singleton=true and owner_id is null;
alter table public.admin_profile_cover_code alter column owner_id set not null;
drop function if exists public.get_admin_profile_cover_code();
create or replace function public.get_admin_profile_cover_code(p_profile_id uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog,public
as $$
  select jsonb_build_object('html_code',c.html_code,'css_code',c.css_code,'js_code',c.js_code,'updated_at',c.updated_at)
  from public.admin_profile_cover_code c
  where c.singleton=true and c.owner_id=p_profile_id
$$;
revoke all on function public.get_admin_profile_cover_code(uuid) from public;
grant execute on function public.get_admin_profile_cover_code(uuid) to anon,authenticated;
