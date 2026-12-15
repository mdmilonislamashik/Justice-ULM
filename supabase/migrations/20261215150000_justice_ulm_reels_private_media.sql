-- Secure Reels media and enable audience-specific Reel visibility.
alter table public.posts
  add column if not exists reel_media_path text;

alter table public.posts drop constraint if exists posts_reel_media_valid;
alter table public.posts add constraint posts_reel_media_valid
  check (
    is_reel = false
    or (
      media_type = 'video'
      and (media_url is not null or reel_media_path is not null)
      and reel_duration_seconds between 1 and 180
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reels-private', 'reels-private', false, 26214400, array['video/mp4','video/webm'])
on conflict (id) do update
set public = false, file_size_limit = 26214400, allowed_mime_types = array['video/mp4','video/webm'];

drop policy if exists "Reels owners upload private media" on storage.objects;
create policy "Reels owners upload private media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'reels-private'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and private.is_current_user_active()
);

drop policy if exists "Reels owners delete private media" on storage.objects;
create policy "Reels owners delete private media"
on storage.objects for delete to authenticated
using (
  bucket_id = 'reels-private'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Followers can view follower reels" on public.posts;
create policy "Followers can view follower reels"
on public.posts for select to authenticated
using (
  is_reel = true
  and visibility = 'followers'
  and moderation_hold = false
  and archived_at is null
  and trashed_at is null
  and private.is_profile_visible(user_id)
  and exists (
    select 1 from public.follows f
    where f.follower_id = (select auth.uid())
      and f.following_id = posts.user_id
  )
);

create index if not exists posts_reels_owner_visibility_idx
on public.posts (user_id, visibility, created_at desc)
where is_reel = true and archived_at is null and trashed_at is null;
