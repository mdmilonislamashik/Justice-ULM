-- Live Video Streaming foundation. LiveKit credentials remain server-side secrets.
create table if not exists public.live_stream_sessions (
  id uuid primary key default gen_random_uuid(),
  host_user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  room_name text not null unique,
  status text not null default 'scheduled' check (status in ('scheduled','live','ended','cancelled')),
  visibility text not null default 'public' check (visibility in ('public','followers','private')),
  viewer_count integer not null default 0 check (viewer_count >= 0),
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status <> 'ended') or ended_at is not null)
);
create index if not exists live_stream_sessions_status_created_idx on public.live_stream_sessions(status, created_at desc);
create index if not exists live_stream_sessions_host_created_idx on public.live_stream_sessions(host_user_id, created_at desc);
alter table public.live_stream_sessions enable row level security;
revoke all on public.live_stream_sessions from public, anon, authenticated;
grant select, insert, update, delete on public.live_stream_sessions to service_role;

create table if not exists public.live_stream_participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.live_stream_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  participant_role text not null default 'viewer' check (participant_role in ('host','moderator','viewer')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  unique(session_id,user_id)
);
create index if not exists live_stream_participants_session_idx on public.live_stream_participants(session_id, joined_at desc);
alter table public.live_stream_participants enable row level security;
revoke all on public.live_stream_participants from public, anon, authenticated;
grant select, insert, update, delete on public.live_stream_participants to service_role;

insert into public.platform_features(feature_key,title,category,description,status,enabled,rollout_percent,requires_external_integration,dependencies,settings)
values ('live_video_streaming','Live Video Streaming','live_communication','Real-time video broadcast with moderation and replay controls.','partial',false,0,true,array['profiles','notifications'],'{"provider":"livekit","integration_verified":false,"implementation_stage":"database_and_api_foundation"}'::jsonb)
on conflict(feature_key) do update set status='partial',enabled=false,rollout_percent=0,settings=coalesce(public.platform_features.settings,'{}'::jsonb) || excluded.settings;
