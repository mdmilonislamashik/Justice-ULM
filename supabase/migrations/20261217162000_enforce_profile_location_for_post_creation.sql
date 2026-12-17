-- Enforce complete profile location at the database boundary.
-- The client already checks this before publishing; this policy prevents API-level bypasses.
alter policy "Active users can create own posts and reels"
on public.posts
with check (
  user_id = (select auth.uid())
  and private.is_current_user_active()
  and exists (
    select 1
    from public.profiles profile
    where profile.id = (select auth.uid())
      and nullif(btrim(profile.country), '') is not null
      and nullif(btrim(profile.division), '') is not null
      and nullif(btrim(profile.district), '') is not null
  )
  and (
    (
      coalesce(is_reel, false) = false
      and (
        shared_post_id is null
        or private.can_share_post(shared_post_id, (select auth.uid()))
      )
    )
    or (
      is_reel = true
      and media_type = 'video'
      and visibility = any (array['public', 'followers', 'private'])
      and reel_duration_seconds >= 1
      and reel_duration_seconds <= 180
      and reel_media_path is not null
      and split_part(reel_media_path, '/', 1) = (select auth.uid())::text
    )
  )
);
