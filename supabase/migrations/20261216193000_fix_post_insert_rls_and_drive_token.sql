-- Fix post creation RLS: ordinary posts do not require optional location fields.
-- Keep account-active checks and stricter Reels metadata checks.
drop policy if exists "Active users can create own posts and reels" on public.posts;
create policy "Active users can create own posts and reels"
on public.posts
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and private.is_current_user_active()
  and (
    (
      coalesce(is_reel, false) = false
      and (
        shared_post_id is null
        or private.can_share_post(shared_post_id, (select auth.uid()))
      )
    )
    or
    (
      is_reel = true
      and media_type = 'video'
      and visibility = any (array['public','followers','private'])
      and reel_duration_seconds between 1 and 180
      and reel_media_path is not null
      and split_part(reel_media_path, '/', 1) = (select auth.uid())::text
    )
  )
);
