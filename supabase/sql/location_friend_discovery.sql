-- Justice ULM: location-based member discovery and friend removal permissions
-- Run this once in Supabase SQL Editor for project ebrdatestjseullzqyuu.

alter table public.profiles
  add column if not exists country text,
  add column if not exists division text,
  add column if not exists district text,
  add column if not exists upazila text,
  add column if not exists union_name text,
  add column if not exists village text;

create index if not exists profiles_location_lookup_idx
  on public.profiles (country, division, district, upazila, union_name, village);

-- Allow either participant to cancel a pending request or remove an accepted friendship.
-- Existing SELECT/INSERT/UPDATE policies remain unchanged.
drop policy if exists "friend_requests_participants_can_delete" on public.friend_requests;
create policy "friend_requests_participants_can_delete"
  on public.friend_requests
  for delete
  to authenticated
  using (
    (select auth.uid()) = sender_id
    or (select auth.uid()) = recipient_id
  );
