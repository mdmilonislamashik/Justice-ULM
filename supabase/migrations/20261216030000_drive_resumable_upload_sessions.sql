-- Server-only resumable Google Drive upload sessions. Session URLs are encrypted at rest.
create table if not exists public.storage_drive_upload_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  drive_account_id uuid not null references public.storage_drive_accounts(id) on delete cascade,
  encrypted_session_url text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 1073741824),
  checksum_sha256 text,
  visibility text not null check (visibility in ('public', 'followers', 'private')),
  next_offset bigint not null default 0 check (next_offset >= 0),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.storage_drive_upload_sessions enable row level security;
revoke all on public.storage_drive_upload_sessions from anon, authenticated;
grant all on public.storage_drive_upload_sessions to service_role;

create index if not exists storage_drive_upload_sessions_owner_idx
  on public.storage_drive_upload_sessions (owner_user_id, created_at desc);
create index if not exists storage_drive_upload_sessions_expiry_idx
  on public.storage_drive_upload_sessions (expires_at);
