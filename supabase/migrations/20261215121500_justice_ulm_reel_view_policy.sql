drop policy if exists "Users update own reel view progress" on public.reel_views;
create policy "Users update own reel view progress" on public.reel_views
for update to authenticated
using (
  viewer_id = (select auth.uid())
  and exists (select 1 from public.posts p where p.id = post_id and p.is_reel = true and p.archived_at is null and p.trashed_at is null)
)
with check (
  viewer_id = (select auth.uid())
  and exists (select 1 from public.posts p where p.id = post_id and p.is_reel = true and p.archived_at is null and p.trashed_at is null)
);