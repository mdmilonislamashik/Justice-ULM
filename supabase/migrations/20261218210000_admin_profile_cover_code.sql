-- Admin-only editable profile cover, rendered publicly in a sandboxed iframe.
create table if not exists public.admin_profile_cover_code (
  singleton boolean primary key default true check (singleton),
  html_code text not null default '<main class="hero"><h1>Justice ULM</h1><p>ন্যায়ের পথে, প্রযুক্তির শক্তিতে</p></main>',
  css_code text not null default 'html,body{margin:0;height:100%;background:#07152d;color:white;font-family:system-ui}body{display:grid;place-items:center}.hero{text-align:center}',
  js_code text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
insert into public.admin_profile_cover_code(singleton) values(true) on conflict(singleton) do nothing;
alter table public.admin_profile_cover_code enable row level security;
create policy "Public can read the active profile cover code" on public.admin_profile_cover_code
  for select to anon, authenticated using (singleton = true);
revoke all on public.admin_profile_cover_code from public, anon, authenticated;
grant select on public.admin_profile_cover_code to anon, authenticated;
create or replace function public.get_admin_profile_cover_code()
returns jsonb language sql stable security invoker set search_path=pg_catalog,public
as $$
  select jsonb_build_object('html_code',c.html_code,'css_code',c.css_code,'js_code',c.js_code,'updated_at',c.updated_at)
  from public.admin_profile_cover_code c where c.singleton=true
$$;
revoke all on function public.get_admin_profile_cover_code() from public;
grant execute on function public.get_admin_profile_cover_code() to anon,authenticated;
create or replace function public.admin_save_profile_cover_code(p_html_code text,p_css_code text,p_js_code text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,private
as $$
begin
  if auth.uid() is null or not private.is_ad_center_admin() then
    return jsonb_build_object('success',false,'error','অ্যাডমিন অনুমতি প্রয়োজন।');
  end if;
  if length(coalesce(p_html_code,''))>30000 or length(coalesce(p_css_code,''))>30000 or length(coalesce(p_js_code,''))>20000 then
    return jsonb_build_object('success',false,'error','কোডের আকার সীমা অতিক্রম করেছে।');
  end if;
  update public.admin_profile_cover_code
  set html_code=coalesce(p_html_code,''),css_code=coalesce(p_css_code,''),js_code=coalesce(p_js_code,''),updated_at=now(),updated_by=auth.uid()
  where singleton=true;
  return jsonb_build_object('success',true);
end;
$$;
revoke all on function public.admin_save_profile_cover_code(text,text,text) from public,anon;
grant execute on function public.admin_save_profile_cover_code(text,text,text) to authenticated;
