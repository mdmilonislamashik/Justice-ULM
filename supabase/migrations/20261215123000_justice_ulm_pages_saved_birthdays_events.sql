-- Justice ULM community modules: Pages, Saved Posts, Birthdays and Events
create table if not exists public.pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null check (char_length(trim(name)) between 2 and 80),
  category text not null default 'Community',
  description text not null default '' check (char_length(description) <= 2000),
  avatar_url text,
  cover_url text,
  website_url text,
  owner_user_id uuid not null references public.profiles(id) on delete cascade,
  visibility text not null default 'public' check (visibility in ('public','unpublished')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pages_public_created_idx on public.pages (created_at desc) where visibility = 'public';
create table if not exists public.page_members (
  page_id uuid not null references public.pages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'editor' check (role in ('admin','editor','moderator')),
  created_at timestamptz not null default now(),
  primary key (page_id,user_id)
);
create index if not exists page_members_user_idx on public.page_members(user_id,page_id);
create table if not exists public.page_followers (
  page_id uuid not null references public.pages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (page_id,user_id)
);
create index if not exists page_followers_user_idx on public.page_followers(user_id,page_id);
alter table public.posts add column if not exists page_id uuid references public.pages(id) on delete set null;
create index if not exists posts_page_created_idx on public.posts(page_id,created_at desc) where page_id is not null;
create or replace function private.enforce_page_post_membership()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.page_id is not null and not exists (
    select 1 from public.page_members pm where pm.page_id = new.page_id and pm.user_id = new.user_id and pm.role in ('admin','editor')
  ) then raise exception 'You are not allowed to publish to this Page'; end if;
  return new;
end; $$;
drop trigger if exists enforce_page_post_membership on public.posts;
create trigger enforce_page_post_membership before insert or update of page_id,user_id on public.posts
for each row execute function private.enforce_page_post_membership();
create table if not exists public.saved_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  collection_name text not null default 'All saved' check (char_length(collection_name) <= 80),
  created_at timestamptz not null default now(),
  unique(user_id,post_id)
);
create index if not exists saved_posts_user_created_idx on public.saved_posts(user_id,created_at desc);
alter table public.profiles add column if not exists birthday_date date;
alter table public.profiles add column if not exists birthday_visibility text not null default 'friends' check (birthday_visibility in ('private','friends','public'));
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  organizer_user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 3 and 120),
  description text not null default '' check (char_length(description) <= 5000),
  location text not null default '' check (char_length(location) <= 300),
  starts_at timestamptz not null,
  ends_at timestamptz,
  visibility text not null default 'public' check (visibility in ('public','private')),
  cover_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
create index if not exists events_public_starts_idx on public.events(starts_at) where visibility = 'public';
create table if not exists public.event_rsvps (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  response text not null default 'going' check (response in ('going','interested','not_going')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id,user_id)
);
create index if not exists event_rsvps_user_idx on public.event_rsvps(user_id,event_id);
alter table public.pages enable row level security;
alter table public.page_members enable row level security;
alter table public.page_followers enable row level security;
alter table public.saved_posts enable row level security;
alter table public.events enable row level security;
alter table public.event_rsvps enable row level security;
revoke all on public.pages, public.page_members, public.page_followers, public.saved_posts, public.events, public.event_rsvps from public, anon, authenticated;
grant all on public.pages, public.page_members, public.page_followers, public.saved_posts, public.events, public.event_rsvps to service_role;
