-- Public profile rendering reads the shared admin-authored cover, while writes remain admin-only.
alter table public.profiles
  add column if not exists display_name_style text not null default 'default';

do $$
begin
  alter table public.profiles
    add constraint profiles_display_name_style_check
    check (display_name_style in ('default','elegant','modern','mono','rounded','italic','compact','spaced','serif','script'));
exception when duplicate_object then null;
end $$;

drop function if exists public.get_admin_profile_cover_code(uuid);
create or replace function public.get_admin_profile_cover_code(p_profile_id uuid)
returns jsonb
language sql
stable
security invoker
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
$$;

revoke all on function public.get_admin_profile_cover_code(uuid) from public;
grant execute on function public.get_admin_profile_cover_code(uuid) to anon, authenticated;
