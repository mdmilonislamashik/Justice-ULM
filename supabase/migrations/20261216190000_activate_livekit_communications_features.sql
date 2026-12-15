-- Enable the LiveKit-backed communications features after credentials are configured.
update public.platform_features
set enabled = true,
    status = 'active',
    rollout_percent = 100,
    settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object(
      'release_state','livekit_enabled',
      'provider','livekit',
      'server_token_issuance', true
    ),
    updated_at = now()
where feature_key in (
  'voice_calling',
  'video_calling',
  'live_video_streaming',
  'live_chat_streaming',
  'live_session_platform'
);

-- Calls and sessions remain server-managed. Client access is mediated by authenticated Edge Functions.
