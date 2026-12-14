-- Justice ULM: privacy-aware friend lists and locked-profile document audience enforcement.
create or replace function private.can_view_profile_friend_list(p_user_id uuid)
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
      and (
        coalesce(p.profile_locked, false) = false
        or exists (
          select 1
          from public.friend_requests fr
          where fr.status = 'accepted'
            and (
              (fr.sender_id = (select auth.uid()) and fr.recipient_id = p_user_id)
              or (fr.recipient_id = (select auth.uid()) and fr.sender_id = p_user_id)
            )
        )
      )
  );
$function$;
revoke all on function private.can_view_profile_friend_list(uuid) from public;
grant execute on function private.can_view_profile_friend_list(uuid) to authenticated;

drop policy if exists "Friends lists visible by profile privacy" on public.friend_requests;
create policy "Friends lists visible by profile privacy"
  on public.friend_requests for select to authenticated
  using (
    status = 'accepted'
    and (
      private.can_view_profile_friend_list(sender_id)
      or private.can_view_profile_friend_list(recipient_id)
    )
  );

drop policy if exists "Owners and authorized viewers read profile documents" on public.profile_documents;
create policy "Owners and authorized viewers read profile documents" on public.profile_documents
  for select to authenticated
  using (
    owner_id = (select auth.uid())
    or (
      audience = 'public'
      and coalesce((select p.profile_locked from public.profiles p where p.id = profile_documents.owner_id), false) = false
    )
    or (
      (
        audience = 'friends'
        or (
          audience = 'public'
          and coalesce((select p.profile_locked from public.profiles p where p.id = profile_documents.owner_id), false) = true
        )
      )
      and exists (
        select 1 from public.friend_requests fr
        where fr.status = 'accepted'
          and (
            (fr.sender_id = (select auth.uid()) and fr.recipient_id = profile_documents.owner_id)
            or (fr.recipient_id = (select auth.uid()) and fr.sender_id = profile_documents.owner_id)
          )
      )
    )
  );

drop policy if exists "Authorized viewers read profile documents" on storage.objects;
create policy "Authorized viewers read profile documents" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'profile-documents'
    and exists (
      select 1 from public.profile_documents d
      where d.storage_path = storage.objects.name
        and (
          d.owner_id = (select auth.uid())
          or (
            d.audience = 'public'
            and coalesce((select p.profile_locked from public.profiles p where p.id = d.owner_id), false) = false
          )
          or (
            (
              d.audience = 'friends'
              or (
                d.audience = 'public'
                and coalesce((select p.profile_locked from public.profiles p where p.id = d.owner_id), false) = true
              )
            )
            and exists (
              select 1 from public.friend_requests fr
              where fr.status = 'accepted'
                and (
                  (fr.sender_id = (select auth.uid()) and fr.recipient_id = d.owner_id)
                  or (fr.recipient_id = (select auth.uid()) and fr.sender_id = d.owner_id)
                )
            )
          )
        )
    )
  );
