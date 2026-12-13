create or replace function private.is_profile_visible(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_user_id
      and p.is_active = true
      and p.admin_deleted_at is null
      and (p.admin_banned_until is null or p.admin_banned_until <= now())
  );
$function$;

revoke all on function private.is_profile_visible(uuid) from public;
grant execute on function private.is_profile_visible(uuid) to anon, authenticated;

drop policy if exists "Public posts are viewable" on public.posts;
create policy "Public posts are viewable" on public.posts
for select
using (
  auth.uid() = user_id
  or (
    visibility = 'public'
    and trashed_at is null
    and private.is_profile_visible(posts.user_id)
  )
);

drop policy if exists "Follower posts are viewable by followers" on public.posts;
create policy "Follower posts are viewable by followers" on public.posts
for select to authenticated
using (
  visibility = 'followers'
  and trashed_at is null
  and private.is_profile_visible(posts.user_id)
  and exists (
    select 1 from public.follows f
    where f.follower_id = (select auth.uid())
      and f.following_id = posts.user_id
  )
);

drop policy if exists "Comments are viewable" on public.comments;
create policy "Comments are viewable" on public.comments
for select
using (
  trashed_at is null
  and private.is_profile_visible(comments.user_id)
);

notify pgrst, 'reload schema';