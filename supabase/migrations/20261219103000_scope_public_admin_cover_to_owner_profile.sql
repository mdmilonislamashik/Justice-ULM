-- Expose the custom cover only when the requested profile is its admin owner.
-- The cover remains publicly readable on that admin profile; editing remains admin-only.
create or replace function public.get_admin_profile_cover_code(p_profile_id uuid)
returns jsonb
language sql
stable
security definer
set search_path=pg_catalog,public
as $$
  select jsonb_build_object(
    'html_code', c.html_code,
    'css_code', c.css_code,
    'js_code', c.js_code,
    'updated_at', c.updated_at
  )
  from public.admin_profile_cover_code c
  where c.singleton = true
    and c.owner_id = p_profile_id
$$;

revoke all on function public.get_admin_profile_cover_code(uuid) from public;
grant execute on function public.get_admin_profile_cover_code(uuid) to anon, authenticated;
