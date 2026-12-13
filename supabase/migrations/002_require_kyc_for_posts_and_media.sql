-- Require approved KYC only for creating posts and uploading post media.
-- Browsing the feed and other account features remain available without KYC.

create or replace function public.is_kyc_approved()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.kyc_submissions
    where user_id = auth.uid()
      and status = 'approved'
  );
$$;

revoke all on function public.is_kyc_approved() from public;
grant execute on function public.is_kyc_approved() to authenticated;

drop policy if exists "Users can create own posts" on public.posts;
create policy "Approved users can create own posts"
on public.posts
for insert
to authenticated
with check (
  auth.uid() = user_id
  and public.is_kyc_approved()
);

drop policy if exists "Users upload to own folder" on storage.objects;
create policy "KYC approved users upload post media"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'post-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.is_kyc_approved()
);
