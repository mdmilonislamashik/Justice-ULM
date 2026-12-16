create table if not exists public.copyright_audio_scans (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.posts(id) on delete cascade,
 user_id uuid references auth.users(id) on delete set null,
 provider text not null default 'acrcloud',
 status text not null default 'queued' check (status in ('queued','scanning','completed','failed','skipped')),
 result_type text not null default 'pending' check (result_type in ('pending','identified','no_match','error','not_scannable')),
 recording_title text, artists jsonb not null default '[]'::jsonb, album text, label text, release_date text,
 acrcloud_music_id text, confidence_score numeric(6,2), external_ids jsonb not null default '{}'::jsonb,
 provider_status_code integer, provider_message text, error_code text, error_message text,
 raw_result jsonb not null default '{}'::jsonb,
 requested_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(), completed_at timestamptz
);
create index if not exists copyright_audio_scans_post_created_idx on public.copyright_audio_scans(post_id, created_at desc);
create index if not exists copyright_audio_scans_status_created_idx on public.copyright_audio_scans(status, created_at desc);
alter table public.copyright_audio_scans enable row level security;
revoke all on public.copyright_audio_scans from anon, authenticated;
grant all on public.copyright_audio_scans to service_role;
comment on table public.copyright_audio_scans is 'ACRCloud audio recognition results. An identification is a review signal, not proof of infringement or ownership.';
