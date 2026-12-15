-- Allow active authenticated users to publish their own Reels without the
-- location fields required by the regular post composer.
drop policy if exists "Active users can publish own reels" on public.posts;
create policy "Active users can publish own reels"
on public.posts
for insert
to authenticated
with check (
  is_reel = true
  and user_id = (select auth.uid())
  and media_type = 'video'
  and visibility in ('public','followers','private')
  and reel_duration_seconds between 1 and 180
  and reel_media_path is not null
  and private.is_current_user_active()
);

-- Enable the implemented Reels workflow for all active accounts.
update public.platform_features
set enabled = true, status = 'active', rollout_percent = 100, updated_at = now()
where feature_key = 'reels_platform';
