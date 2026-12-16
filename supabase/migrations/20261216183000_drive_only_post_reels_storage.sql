-- Enforce Google Drive as the only client-writable destination for posts and Reels.
-- Keep legacy Supabase objects readable, but block new client writes.
drop policy if exists "Active users upload to own post media" on storage.objects;
drop policy if exists "Users update own media" on storage.objects;
drop policy if exists "Reels owners upload private media" on storage.objects;

-- Profile photos are not post media and use a separate bucket.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('profile-avatars','profile-avatars',true,5242880,array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public=true,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Public can view profile avatars" on storage.objects;
create policy "Public can view profile avatars"
on storage.objects for select to anon,authenticated
using (bucket_id='profile-avatars');

drop policy if exists "Users upload own profile avatars" on storage.objects;
create policy "Users upload own profile avatars"
on storage.objects for insert to authenticated
with check (bucket_id='profile-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);

drop policy if exists "Users update own profile avatars" on storage.objects;
create policy "Users update own profile avatars"
on storage.objects for update to authenticated
using (bucket_id='profile-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check (bucket_id='profile-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);

drop policy if exists "Users delete own profile avatars" on storage.objects;
create policy "Users delete own profile avatars"
on storage.objects for delete to authenticated
using (bucket_id='profile-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);

-- Public posts are visible worldwide regardless of profile lock, while inactive,
-- banned, deleted, archived, trashed and moderated content remains hidden.
drop policy if exists "Posts visible by profile and audience" on public.posts;
create policy "Posts visible by profile and audience"
on public.posts for select to anon,authenticated
using (
  user_id = (select auth.uid())
  or (
    archived_at is null and trashed_at is null and moderation_hold = false
    and private.is_profile_visible(user_id)
    and (
      visibility = 'public'
      or (
        visibility = 'followers'
        and (
          exists (select 1 from public.friend_requests fr
            where fr.status='accepted'
              and ((fr.sender_id=(select auth.uid()) and fr.recipient_id=posts.user_id)
                or (fr.recipient_id=(select auth.uid()) and fr.sender_id=posts.user_id)))
          or (
            coalesce((select p.profile_locked from public.profiles p where p.id=posts.user_id),false)=false
            and exists (select 1 from public.follows f
              where f.follower_id=(select auth.uid()) and f.following_id=posts.user_id)
          )
          or (
            is_reel=true and exists (select 1 from public.follows f
              where f.follower_id=(select auth.uid()) and f.following_id=posts.user_id)
          )
        )
      )
    )
  )
);

-- Compatibility for clients still on the previous avatar uploader: only avatar-* files
-- may be inserted into the legacy post-media bucket. Ordinary post/video paths are denied.
drop policy if exists "Legacy avatar uploads only in post-media" on storage.objects;
create policy "Legacy avatar uploads only in post-media"
on storage.objects for insert to authenticated
with check (
  bucket_id='post-media'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and storage.filename(name) like 'avatar-%'
);
