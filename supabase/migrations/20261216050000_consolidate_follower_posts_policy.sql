-- Consolidate follower visibility into the existing posts SELECT policy to avoid duplicate permissive policies.
drop policy if exists "Followers can view follower posts" on public.posts;
drop policy if exists "Posts visible by profile and audience" on public.posts;

create policy "Posts visible by profile and audience"
on public.posts
for select
to authenticated
using (
  user_id = (select auth.uid())
  or (
    archived_at is null
    and trashed_at is null
    and moderation_hold = false
    and private.is_profile_visible(user_id)
    and (
      (
        visibility = 'public'
        and (
          coalesce((select p.profile_locked from public.profiles p where p.id = posts.user_id), false) = false
          or exists (
            select 1 from public.friend_requests fr
            where fr.status = 'accepted'
              and (
                (fr.sender_id = (select auth.uid()) and fr.recipient_id = posts.user_id)
                or (fr.recipient_id = (select auth.uid()) and fr.sender_id = posts.user_id)
              )
          )
        )
      )
      or (
        visibility = 'followers'
        and (
          exists (
            select 1 from public.friend_requests fr
            where fr.status = 'accepted'
              and (
                (fr.sender_id = (select auth.uid()) and fr.recipient_id = posts.user_id)
                or (fr.recipient_id = (select auth.uid()) and fr.sender_id = posts.user_id)
              )
          )
          or (
            coalesce((select p.profile_locked from public.profiles p where p.id = posts.user_id), false) = false
            and exists (
              select 1 from public.follows f
              where f.follower_id = (select auth.uid())
                and f.following_id = posts.user_id
            )
          )
          or (
            is_reel = true
            and exists (
              select 1 from public.follows f
              where f.follower_id = (select auth.uid())
                and f.following_id = posts.user_id
            )
          )
        )
      )
    )
  )
);

create index if not exists storage_drive_upload_sessions_drive_account_idx
  on public.storage_drive_upload_sessions (drive_account_id);
create index if not exists storage_drive_upload_sessions_completed_file_idx
  on public.storage_drive_upload_sessions (completed_file_object_id)
  where completed_file_object_id is not null;
