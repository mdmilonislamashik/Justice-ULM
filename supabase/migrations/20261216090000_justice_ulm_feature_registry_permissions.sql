-- Justice ULM: centralized feature registry and permission foundation.
create table if not exists public.platform_features (
  id uuid primary key default gen_random_uuid(),
  feature_key text not null unique,
  title text not null,
  category text not null,
  description text not null default '',
  status text not null default 'planned'
    check (status in ('planned','partial','active','disabled','blocked')),
  enabled boolean not null default false,
  rollout_percent integer not null default 0 check (rollout_percent between 0 and 100),
  requires_external_integration boolean not null default false,
  dependencies text[] not null default '{}',
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create table if not exists public.platform_feature_permissions (
  id uuid primary key default gen_random_uuid(),
  feature_key text not null references public.platform_features(feature_key) on delete cascade,
  role_key text not null check (role_key in ('member','creator','guest')),
  can_view boolean not null default false,
  can_use boolean not null default false,
  can_manage_own boolean not null default false,
  can_moderate boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  unique(feature_key, role_key),
  check (not can_manage_own or can_use),
  check (not can_moderate or can_view)
);

create table if not exists public.platform_feature_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  feature_key text references public.platform_features(feature_key) on delete set null,
  action text not null,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create index if not exists platform_features_category_idx on public.platform_features(category);
create index if not exists platform_features_enabled_idx on public.platform_features(enabled, status);
create index if not exists platform_feature_audit_created_idx on public.platform_feature_audit_logs(created_at desc);

create or replace function public.set_platform_feature_updated_at()
returns trigger language plpgsql set search_path = pg_catalog
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists platform_features_updated_at on public.platform_features;
create trigger platform_features_updated_at before update on public.platform_features
for each row execute function public.set_platform_feature_updated_at();

drop trigger if exists platform_feature_permissions_updated_at on public.platform_feature_permissions;
create trigger platform_feature_permissions_updated_at before update on public.platform_feature_permissions
for each row execute function public.set_platform_feature_updated_at();

alter table public.platform_features enable row level security;
alter table public.platform_feature_permissions enable row level security;
alter table public.platform_feature_audit_logs enable row level security;

revoke all on public.platform_features, public.platform_feature_permissions, public.platform_feature_audit_logs from public, anon, authenticated;
grant select, insert, update, delete on public.platform_features, public.platform_feature_permissions, public.platform_feature_audit_logs to service_role;

insert into public.platform_features
(feature_key,title,category,description,status,enabled,rollout_percent,requires_external_integration,dependencies)
values
('reels_platform','Reels Platform','social','Short-form vertical video publishing, feed, reactions and moderation.','planned',false,0,false,array['posts','profiles']),
('pages','Pages','social','Public creator, organization and business pages with roles and publishing.','planned',false,0,false,array['profiles','posts']),
('saved_posts','Saved Posts','social','Private collections of saved posts for each account.','planned',false,0,false,array['posts','profiles']),
('birthdays','Birthdays','social','Birthday visibility, reminders and privacy controls.','planned',false,0,false,array['profiles','notifications']),
('events','Events','social','Create events, RSVP, attendee lists and event updates.','planned',false,0,false,array['profiles','notifications']),
('live_video_streaming','Live Video Streaming','live_communication','Real-time video broadcast with moderation and replay controls.','planned',false,0,true,array['profiles','notifications']),
('voice_calling','Voice Calling','live_communication','One-to-one and group audio calls.','planned',false,0,true,array['messages']),
('video_calling','Video Calling','live_communication','One-to-one and group video calls.','planned',false,0,true,array['messages','voice_calling']),
('live_chat_streaming','Live Chat Streaming','live_communication','Moderated real-time chat attached to live broadcasts.','planned',false,0,false,array['messages','live_video_streaming']),
('live_session_platform','Live Session Platform','live_communication','Scheduled live rooms, hosts, guests and session controls.','planned',false,0,true,array['live_video_streaming','events']),
('automatic_ad_serving','Automatic Ad Serving','business_payments','Campaign eligibility, placements, pacing and delivery.','planned',false,0,true,array['ad_center']),
('google_ad_manager','Google Ad Manager Integration','business_payments','Publisher integration with Google Ad Manager APIs.','planned',false,0,true,array['automatic_ad_serving']),
('automatic_creator_payout','Automatic Creator Payout','business_payments','Automated earnings settlement and payout reconciliation.','partial',false,0,true,array['creator_wallet']),
('marketplace_online_payment','Marketplace Online Payment','business_payments','Secure online checkout, payment intents, refunds and webhooks.','planned',false,0,true,array['marketplace']),
('automatic_product_delivery','Automatic Product Delivery','business_payments','Order fulfilment, courier tracking and delivery webhooks.','planned',false,0,true,array['marketplace_online_payment']),
('global_copyright_scanning','Global Copyright Scanning','security_intelligence','External media fingerprinting and rights-review integrations.','partial',false,0,true,array['content_moderation']),
('ai_face_recognition','AI Face Recognition','security_intelligence','Consent-based face verification and identity-risk review.','planned',false,0,true,array['kyc']),
('automatic_content_translation','Automatic Content Translation','security_intelligence','On-demand translation with original-text preservation.','planned',false,0,true,array['posts']),
('advanced_recommendation_engine','Advanced Recommendation Engine','security_intelligence','Personalized recommendations with privacy and feedback controls.','planned',false,0,true,array['posts','profiles']),
('full_offline_mode','Full Offline Mode','infrastructure','Offline read/write queue with conflict-aware synchronization.','planned',false,0,false,array['cloud_sync']),
('cloud_sync','Cloud Sync','infrastructure','Cross-device synchronization and recovery.','planned',false,0,true,array['profiles']),
('automated_post_scheduling','Automated Post Scheduling','infrastructure','Schedule, queue, retry and publish posts at selected times.','planned',false,0,false,array['posts']),
('full_push_notification','Full Push Notification','infrastructure','Web and mobile push subscriptions and delivery.','planned',false,0,true,array['notifications']),
('full_email_notification','Full Email Notification','infrastructure','Transactional email templates, preferences and delivery logs.','planned',false,0,true,array['notifications'])
on conflict (feature_key) do update set
 title=excluded.title, category=excluded.category, description=excluded.description,
 requires_external_integration=excluded.requires_external_integration, dependencies=excluded.dependencies;

insert into public.platform_feature_permissions
(feature_key,role_key,can_view,can_use,can_manage_own,can_moderate)
select f.feature_key, r.role_key,
  case when r.role_key='guest' then f.category='social' and f.feature_key in ('reels_platform','pages','events')
       else true end,
  case when r.role_key='guest' then false
       when r.role_key='creator' then f.category in ('social','live_communication','infrastructure') or f.feature_key in ('automatic_content_translation','advanced_recommendation_engine')
       else f.category in ('social','live_communication') or f.feature_key in ('saved_posts','birthdays','events','automatic_content_translation','advanced_recommendation_engine','full_offline_mode') end,
  case when r.role_key='guest' then false
       when r.role_key='creator' then f.category in ('social','live_communication','infrastructure') or f.feature_key in ('automatic_content_translation','advanced_recommendation_engine')
       else f.feature_key in ('saved_posts','birthdays','events','voice_calling','video_calling','live_chat_streaming','automatic_content_translation','advanced_recommendation_engine','full_offline_mode') end,
  false
from public.platform_features f
cross join (values ('member'),('creator'),('guest')) as r(role_key)
on conflict (feature_key,role_key) do nothing;

comment on table public.platform_features is 'Central registry for the 24 planned Justice ULM modules. Feature availability is controlled server-side.';
comment on table public.platform_feature_permissions is 'Role capability matrix. Admin authorization is enforced separately by the trusted admin Edge Function.';
comment on table public.platform_feature_audit_logs is 'Audit history for feature configuration and role permission changes.';
