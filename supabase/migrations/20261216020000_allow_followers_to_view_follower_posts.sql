drop policy if exists "Followers can view follower posts" on public.posts;
create policy "Followers can view follower posts"
on public.posts
for select
to authenticated
using (
  user_id <> (select auth.uid())
  and visibility = 'followers'
  and archived_at is null
  and trashed_at is null
  and moderation_hold = false
  and private.is_profile_visible(user_id)
  and coalesce((select p.profile_locked from public.profiles p where p.id = posts.user_id), false) = false
  and exists (
    select 1 from public.follows f
    where f.follower_id = (select auth.uid())
      and f.following_id = posts.user_id
  )
);
