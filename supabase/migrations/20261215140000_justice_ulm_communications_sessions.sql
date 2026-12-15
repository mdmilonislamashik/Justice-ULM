-- Justice ULM communications and scheduled live-session foundation
create table if not exists public.call_sessions (
  id uuid primary key default gen_random_uuid(),
  room_name text not null unique,
  created_by uuid not null references auth.users(id) on delete cascade,
  call_type text not null check (call_type in ('voice','video')),
  status text not null default 'ringing' check (status in ('ringing','live','ended','missed','cancelled')),
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists call_sessions_creator_created_idx on public.call_sessions(created_by, created_at desc);
create table if not exists public.call_participants (
  call_id uuid not null references public.call_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  participant_role text not null default 'callee' check (participant_role in ('host','callee')),
  joined_at timestamptz,
  left_at timestamptz,
  primary key(call_id,user_id)
);
create index if not exists call_participants_user_idx on public.call_participants(user_id,call_id);
create table if not exists public.live_chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.live_stream_sessions(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists live_chat_messages_session_created_idx on public.live_chat_messages(session_id,created_at desc) where deleted_at is null;
alter table public.live_stream_sessions add column if not exists scheduled_at timestamptz;
alter table public.live_stream_sessions add column if not exists scheduled_end_at timestamptz;
alter table public.live_stream_sessions add column if not exists session_type text not null default 'instant' check (session_type in ('instant','scheduled'));
create table if not exists public.live_session_registrations (
  session_id uuid not null references public.live_stream_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(session_id,user_id)
);
create index if not exists live_sessions_scheduled_idx on public.live_stream_sessions(scheduled_at) where session_type='scheduled';
alter table public.call_sessions enable row level security;
alter table public.call_participants enable row level security;
alter table public.live_chat_messages enable row level security;
alter table public.live_session_registrations enable row level security;
revoke all on public.call_sessions,public.call_participants,public.live_chat_messages,public.live_session_registrations from anon,authenticated;
grant all on public.call_sessions,public.call_participants,public.live_chat_messages,public.live_session_registrations to service_role;
insert into public.platform_features(feature_key,title,category,description,status,enabled,rollout_percent,requires_external_integration,dependencies,settings)
values
 ('voice_calling','Voice Calling','Live & Communication','ব্যবহারকারীদের মধ্যে নিরাপদ অডিও কল।','partial',false,0,true,array['livekit'],jsonb_build_object('provider','livekit','integration_verified',false)),
 ('video_calling','Video Calling','Live & Communication','ব্যবহারকারীদের মধ্যে ভিডিও কল।','partial',false,0,true,array['livekit'],jsonb_build_object('provider','livekit','integration_verified',false)),
 ('live_chat_streaming','Live Chat Streaming','Live & Communication','লাইভ সেশনে সংরক্ষিত রিয়েল-টাইম চ্যাট।','partial',false,0,false,array['supabase_realtime'],jsonb_build_object('storage','database','integration_verified',false)),
 ('live_session_platform','Live Session Platform','Live & Communication','নির্ধারিত লাইভ সেশন, নিবন্ধন ও অংশগ্রহণ।','partial',false,0,true,array['livekit'],jsonb_build_object('provider','livekit','integration_verified',false))
on conflict(feature_key) do update set
 status='partial', enabled=false, rollout_percent=0,
 requires_external_integration=excluded.requires_external_integration,
 dependencies=excluded.dependencies, settings=excluded.settings, updated_at=now();
insert into public.platform_feature_permissions(feature_key,role_key,can_view,can_use,can_manage_own,can_moderate)
select f.feature_key,p.role_key,p.can_view,p.can_use,p.can_manage_own,p.can_moderate
from (values ('voice_calling'),('video_calling'),('live_chat_streaming'),('live_session_platform')) as f(feature_key)
cross join (select distinct on(role_key) role_key,can_view,can_use,can_manage_own,can_moderate from public.platform_feature_permissions where feature_key='live_video_streaming' order by role_key) p
on conflict(feature_key,role_key) do nothing;
