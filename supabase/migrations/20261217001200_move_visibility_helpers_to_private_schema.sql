-- Move RLS-only SECURITY DEFINER helpers out of the exposed public API schema.
grant usage on schema private to anon, authenticated;

create or replace function private.can_view_profile_content(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_user_id is null then false
    when p_user_id = (select auth.uid()) then true
    when coalesce((select pr.profile_locked from public.profiles pr where pr.id = p_user_id), false) = false then true
    when (select auth.uid()) is null then false
    else exists (
      select 1
      from public.friend_requests fr
      where fr.status = 'accepted'
        and (
          (fr.sender_id = (select auth.uid()) and fr.recipient_id = p_user_id)
          or
          (fr.sender_id = p_user_id and fr.recipient_id = (select auth.uid()))
        )
    )
  end;
$$;
revoke all on function private.can_view_profile_content(uuid) from public, anon, authenticated;
grant execute on function private.can_view_profile_content(uuid) to anon, authenticated;

create or replace function private.can_view_post(p_post_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_post public.posts%rowtype;
  v_viewer uuid := auth.uid();
  v_friend boolean := false;
  v_following boolean := false;
begin
  select * into v_post from public.posts where id = p_post_id;
  if not found then return false; end if;
  if v_viewer is not null and v_post.user_id = v_viewer then return true; end if;
  if v_post.archived_at is not null or v_post.trashed_at is not null or v_post.moderation_hold then return false; end if;
  if not private.is_profile_visible(v_post.user_id) then return false; end if;
  if v_viewer is not null and private.is_blocked_between_users(v_viewer, v_post.user_id) then return false; end if;
  if not private.can_view_profile_content(v_post.user_id) then return false; end if;
  if v_post.visibility = 'public' then return true; end if;
  if v_post.visibility = 'private' or v_viewer is null then return false; end if;
  if v_post.visibility <> 'followers' then return false; end if;

  select exists (
    select 1 from public.friend_requests fr
    where fr.status = 'accepted'
      and (
        (fr.sender_id = v_viewer and fr.recipient_id = v_post.user_id)
        or
        (fr.sender_id = v_post.user_id and fr.recipient_id = v_viewer)
      )
  ) into v_friend;
  if v_friend then return true; end if;

  select exists (
    select 1 from public.follows f
    where f.follower_id = v_viewer and f.following_id = v_post.user_id
  ) into v_following;
  return v_following;
end;
$$;
revoke all on function private.can_view_post(uuid) from public, anon, authenticated;
grant execute on function private.can_view_post(uuid) to anon, authenticated;

create or replace function private.can_view_post_media_object(p_object_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.posts p
    where right(
      split_part(coalesce(p.media_url, ''), '?', 1),
      length('/storage/v1/object/public/post-media/' || p_object_path)
    ) = '/storage/v1/object/public/post-media/' || p_object_path
      and private.can_view_post(p.id)
  );
$$;
revoke all on function private.can_view_post_media_object(text) from public, anon, authenticated;
grant execute on function private.can_view_post_media_object(text) to anon, authenticated;

drop policy if exists "Posts visible by profile and audience" on public.posts;
create policy "Posts visible by profile and audience"
on public.posts
as permissive
for select
to anon, authenticated
using (private.can_view_post(id));

drop policy if exists "profile_lock_visibility_guard" on public.posts;
create policy "profile_lock_visibility_guard"
on public.posts
as restrictive
for select
to anon, authenticated
using (private.can_view_profile_content(user_id));

drop policy if exists "Authorized viewers can read post media" on storage.objects;
create policy "Authorized viewers can read post media"
on storage.objects
for select
to anon, authenticated
using (
  bucket_id = 'post-media'
  and private.can_view_post_media_object(name)
);

drop function if exists public.can_view_post_media_object(text);
drop function if exists public.can_view_post(uuid);
drop function if exists public.can_view_profile_content(uuid);
