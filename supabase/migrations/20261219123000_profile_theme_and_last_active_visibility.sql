alter table public.profiles
  add column if not exists profile_theme text not null default 'default',
  add column if not exists show_last_active boolean not null default true;

alter table public.profiles
  drop constraint if exists profiles_profile_theme_check;

alter table public.profiles
  add constraint profiles_profile_theme_check
  check (profile_theme in ('default','ocean','forest','sunset','midnight','rose'));
