-- Ensure an authenticated owner can see their own newly inserted row in INSERT ... RETURNING.
-- private.can_view_post(id) queries public.posts, so during the INSERT statement's
-- RETURNING phase it cannot find the uncommitted row yet. The explicit owner branch
-- preserves the helper's intended owner access while keeping all other visibility checks.
drop policy if exists "Posts visible by profile and audience" on public.posts;
create policy "Posts visible by profile and audience"
on public.posts
for select
to anon, authenticated
using (
  user_id = (select auth.uid())
  or private.can_view_post(id)
);
