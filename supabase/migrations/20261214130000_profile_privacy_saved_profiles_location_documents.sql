-- Justice ULM: profile privacy, saved profiles, location-required publishing, private documents.
-- Idempotent migration. Review before applying to production.

alter table public.profiles
  add column if not exists country text,
  add column if not exists division text,
  add column if not exists district text,
  add column if not exists upazila text,
  add column if not exists union_name text,
  add column if not exists village text,
  add column if not exists profile_locked boolean not null default false;

create index if not exists profiles_location_lookup_idx
  on public.profiles (country, division, district, upazila, union_name, village);

create table if not exists public.saved_profiles (
  user_id uuid not null references auth.users(id) on delete cascade,
  saved_profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, saved_profile_id),
  constraint saved_profiles_not_self check (user_id <> saved_profile_id)
);
alter table public.saved_profiles enable row level security;
drop policy if exists "Users view their saved profiles" on public.saved_profiles;
create policy "Users view their saved profiles" on public.saved_profiles
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users save profiles" on public.saved_profiles;
create policy "Users save profiles" on public.saved_profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users unsave profiles" on public.saved_profiles;
create policy "Users unsave profiles" on public.saved_profiles
  for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, delete on public.saved_profiles to authenticated;

-- A locked profile is discoverable only by its owner and accepted friends.
drop policy if exists "Profiles are viewable by everyone" on public.profiles;
drop policy if exists "Profiles visible by privacy" on public.profiles;
create policy "Profiles visible by privacy" on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or (private.is_profile_visible(id) and coalesce(profile_locked, false) = false)
    or exists (
      select 1 from public.friend_requests fr
      where fr.status = 'accepted'
        and (
          (fr.sender_id = (select auth.uid()) and fr.recipient_id = profiles.id)
          or (fr.recipient_id = (select auth.uid()) and fr.sender_id = profiles.id)
        )
    )
  );

-- Keep existing profile owner insert/update policies; ensure row-level access is owner-only.
drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Posts follow both per-post audience and profile lock.
drop policy if exists "Public posts are viewable" on public.posts;
drop policy if exists "Follower posts are viewable by followers" on public.posts;
drop policy if exists "Posts visible by profile and audience" on public.posts;
create policy "Posts visible by profile and audience" on public.posts
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      trashed_at is null
      and private.is_profile_visible(user_id)
      and (
        (
          coalesce((select p.profile_locked from public.profiles p where p.id = posts.user_id), false) = false
          and visibility = 'public'
        )
        or (
          visibility = 'followers'
          and exists (
            select 1 from public.friend_requests fr
            where fr.status = 'accepted'
              and (
                (fr.sender_id = (select auth.uid()) and fr.recipient_id = posts.user_id)
                or (fr.recipient_id = (select auth.uid()) and fr.sender_id = posts.user_id)
              )
          )
        )
        or (
          coalesce((select p.profile_locked from public.profiles p where p.id = posts.user_id), false) = true
          and visibility = 'public'
          and exists (
            select 1 from public.friend_requests fr
            where fr.status = 'accepted'
              and (
                (fr.sender_id = (select auth.uid()) and fr.recipient_id = posts.user_id)
                or (fr.recipient_id = (select auth.uid()) and fr.sender_id = posts.user_id)
              )
          )
        )
      )
    )
  );

-- Location is enforced in the database as well as the UI while preserving active-account controls.
drop policy if exists "Active users can create own posts" on public.posts;
drop policy if exists "Users can create own posts" on public.posts;
create policy "Active users with location can create own posts"
  on public.posts for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and private.is_current_user_active()
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and nullif(trim(coalesce(p.country, '')), '') is not null
        and nullif(trim(coalesce(p.division, '')), '') is not null
        and nullif(trim(coalesce(p.district, '')), '') is not null
    )
  );

-- Private profile documents. No public bucket or public object URLs.
create table if not exists public.profile_documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  file_name text not null,
  storage_path text not null unique,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 26214400),
  audience text not null default 'private' check (audience in ('public','friends','private')),
  created_at timestamptz not null default now()
);
alter table public.profile_documents enable row level security;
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
      audience = 'friends'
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
drop policy if exists "Owners manage profile documents" on public.profile_documents;
create policy "Owners manage profile documents" on public.profile_documents
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and (storage_path like owner_id::text || '/%'));
grant select, insert, update, delete on public.profile_documents to authenticated;

insert into storage.buckets (id, name, public, file_size_limit)
values ('profile-documents', 'profile-documents', false, 26214400)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

drop policy if exists "Owners upload profile documents" on storage.objects;
create policy "Owners upload profile documents" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'profile-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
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
            d.audience = 'friends'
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
drop policy if exists "Owners delete profile documents" on storage.objects;
create policy "Owners delete profile documents" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'profile-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
