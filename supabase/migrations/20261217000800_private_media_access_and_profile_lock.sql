-- Tighten profile-lock visibility and prepare post-media for private-bucket access.
drop policy if exists "Public can view post media" on storage.objects;
drop policy if exists "Legacy avatar uploads only in post-media" on storage.objects;

create policy "Authorized viewers can read post media"
on storage.objects
for select
to anon, authenticated
using (
  bucket_id = 'post-media'
  and exists (
    select 1
    from public.posts p
    where p.media_url like '%' || objects.name
  )
);

drop policy if exists "profile_lock_visibility_guard" on public.posts;
create policy "profile_lock_visibility_guard"
on public.posts
as restrictive
for select
to anon, authenticated
using (
  user_id = (select auth.uid())
  or coalesce(
    (select pr.profile_locked from public.profiles pr where pr.id = posts.user_id),
    false
  ) = false
  or (
    (select auth.uid()) is not null
    and exists (
      select 1
      from public.friend_requests fr
      where fr.status = 'accepted'
        and (
          (fr.sender_id = (select auth.uid()) and fr.recipient_id = posts.user_id)
          or
          (fr.sender_id = posts.user_id and fr.recipient_id = (select auth.uid()))
        )
    )
  )
);
