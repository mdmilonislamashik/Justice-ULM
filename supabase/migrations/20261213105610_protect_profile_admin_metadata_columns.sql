revoke select, insert, update on public.profiles from public, anon, authenticated;
grant select (id, username, display_name, avatar_url, bio, created_at, updated_at, is_active)
  on public.profiles to anon, authenticated;
grant insert (id, username, display_name, avatar_url, bio, created_at, updated_at, is_active)
  on public.profiles to authenticated;
grant update (username, display_name, avatar_url, bio, updated_at, is_active)
  on public.profiles to authenticated;
