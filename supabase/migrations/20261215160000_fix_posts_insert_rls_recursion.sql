-- Prevent infinite recursion in the posts INSERT policy.
-- The prior shared-post check queried public.posts from a policy on public.posts.
-- Move that lookup into a private SECURITY DEFINER helper that is bound to auth.uid().

create or replace function private.can_share_post(p_post_id uuid, p_actor_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select p_actor_id = (select auth.uid())
    and exists (
      select 1
      from public.posts original_post
      where original_post.id = p_post_id
        and original_post.user_id <> p_actor_id
        and original_post.visibility = 'public'
        and original_post.archived_at is null
        and original_post.trashed_at is null
        and private.is_profile_visible(original_post.user_id)
    );
$function$;

revoke all on function private.can_share_post(uuid, uuid) from public, anon;
grant execute on function private.can_share_post(uuid, uuid) to authenticated;

drop policy if exists "Active users with location can create own posts" on public.posts;
create policy "Active users with location can create own posts"
on public.posts
for insert
to authenticated
with check (
  (select auth.uid()) = user_id
  and private.is_current_user_active()
  and (
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and nullif(trim(coalesce(p.country, '')), '') is not null
        and nullif(trim(coalesce(p.division, '')), '') is not null
        and nullif(trim(coalesce(p.district, '')), '') is not null
    )
    or (
      shared_post_id is not null
      and private.can_share_post(shared_post_id, (select auth.uid()))
    )
  )
);
