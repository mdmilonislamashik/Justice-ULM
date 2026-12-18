alter table public.registration_claims
  drop constraint if exists registration_claims_ip_hash_key,
  drop constraint if exists registration_claims_device_hash_key;

create index if not exists registration_claims_ip_hash_idx
  on public.registration_claims (ip_hash);

create index if not exists registration_claims_device_hash_idx
  on public.registration_claims (device_hash);
