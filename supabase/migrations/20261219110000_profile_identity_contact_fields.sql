alter table public.profiles
  add column if not exists status_message text,
  add column if not exists website_url text,
  add column if not exists social_links jsonb not null default '{}'::jsonb;

alter table public.profiles
  drop constraint if exists profiles_status_message_length_check,
  add constraint profiles_status_message_length_check
    check (status_message is null or char_length(status_message) <= 160),
  drop constraint if exists profiles_website_url_length_check,
  add constraint profiles_website_url_length_check
    check (website_url is null or char_length(website_url) <= 500),
  drop constraint if exists profiles_social_links_object_check,
  add constraint profiles_social_links_object_check
    check (jsonb_typeof(social_links) = 'object');

comment on column public.profiles.status_message is 'Short public profile status message (max 160 chars).';
comment on column public.profiles.website_url is 'Public website URL shown on the profile.';
comment on column public.profiles.social_links is 'Public social profile URLs keyed by platform.';
