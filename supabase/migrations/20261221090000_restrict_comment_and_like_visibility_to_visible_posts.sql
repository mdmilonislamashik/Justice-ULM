-- Prevent comments and reactions from being read when their parent post is not visible.
-- Existing permissive SELECT policies remain in place; these restrictive policies
-- add a mandatory parent-post audience check for both anonymous and signed-in users.

create policy comments_parent_post_visibility_guard
  on public.comments
  as restrictive
  for select
  to anon, authenticated
  using (private.can_view_post(post_id));

create policy likes_parent_post_visibility_guard
  on public.likes
  as restrictive
  for select
  to anon, authenticated
  using (private.can_view_post(post_id));
