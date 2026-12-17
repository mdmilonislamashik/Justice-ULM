-- SECURITY DEFINER helper returns only a boolean, avoiding direct profile/friend table grants to anon.
create or replace function public.can_view_profile_content(p_user_id uuid)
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
revoke all on function public.can_view_profile_content(uuid) from public, anon, authenticated;
grant execute on function public.can_view_profile_content(uuid) to anon, authenticated;

drop policy if exists "profile_lock_visibility_guard" on public.posts;
create policy "profile_lock_visibility_guard"
on public.posts
as restrictive
for select
to anon, authenticated
using (public.can_view_profile_content(user_id));
