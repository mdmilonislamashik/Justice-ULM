alter table public.posts
  add column if not exists is_reel boolean not null default false,
  add column if not exists reel_duration_seconds integer,
  add column if not exists reel_cover_url text,
  add column if not exists reel_audio_title text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'posts_reel_media_valid') then
    alter table public.posts add constraint posts_reel_media_valid
      check ((is_reel = false) or (media_type = 'video' and media_url is not null and reel_duration_seconds between 1 and 180));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'posts_reel_audio_title_length') then
    alter table public.posts add constraint posts_reel_audio_title_length
      check (reel_audio_title is null or char_length(reel_audio_title) <= 120);
  end if;
end $$;

create index if not exists posts_reels_public_created_idx
  on public.posts (created_at desc)
  where is_reel = true and visibility = 'public' and archived_at is null and trashed_at is null;

create table if not exists public.reel_views (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  watched_ms integer not null default 0 check (watched_ms between 0 and 180000),
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (post_id, viewer_id)
);

create table if not exists public.reel_stats (
  post_id uuid primary key references public.posts(id) on delete cascade,
  view_count bigint not null default 0 check (view_count >= 0),
  updated_at timestamptz not null default now()
);

create index if not exists reel_views_viewer_created_idx on public.reel_views (viewer_id, created_at desc);
alter table public.reel_views enable row level security;
alter table public.reel_stats enable row level security;

drop policy if exists "Users can view own reel view history" on public.reel_views;
create policy "Users can view own reel view history" on public.reel_views
  for select to authenticated using (viewer_id = (select auth.uid()));

drop policy if exists "Active users record visible reel views" on public.reel_views;
create policy "Active users record visible reel views" on public.reel_views
  for insert to authenticated with check (
    viewer_id = (select auth.uid())
    and private.is_current_user_active()
    and exists (select 1 from public.posts p where p.id = post_id and p.is_reel = true and p.archived_at is null and p.trashed_at is null)
  );

drop policy if exists "Users update own reel view progress" on public.reel_views;
create policy "Users update own reel view progress" on public.reel_views
  for update to authenticated using (viewer_id = (select auth.uid()))
  with check (viewer_id = (select auth.uid()));

drop policy if exists "Viewers can read visible reel statistics" on public.reel_stats;
create policy "Viewers can read visible reel statistics" on public.reel_stats
  for select to authenticated using (
    exists (select 1 from public.posts p where p.id = post_id and p.is_reel = true and p.archived_at is null and p.trashed_at is null)
  );

revoke all on public.reel_views from anon, authenticated;
grant select, insert, update on public.reel_views to authenticated;
revoke all on public.reel_stats from anon, authenticated;
grant select on public.reel_stats to authenticated;

create or replace function private.increment_reel_stats_on_view()
returns trigger language plpgsql security definer
set search_path = public, private, pg_temp
as $$
begin
  if auth.uid() is null or auth.uid() <> new.viewer_id then raise exception 'reel view actor mismatch'; end if;
  insert into public.reel_stats (post_id, view_count, updated_at) values (new.post_id, 1, now())
  on conflict (post_id) do update set view_count = public.reel_stats.view_count + 1, updated_at = now();
  return new;
end;
$$;
revoke all on function private.increment_reel_stats_on_view() from public, anon, authenticated;

create or replace function private.touch_reel_views_updated_at()
returns trigger language plpgsql set search_path = public, pg_temp
as $$ begin new.updated_at = now(); return new; end; $$;
revoke all on function private.touch_reel_views_updated_at() from public, anon, authenticated;

drop trigger if exists reel_views_increment_stats on public.reel_views;
create trigger reel_views_increment_stats after insert on public.reel_views
  for each row execute function private.increment_reel_stats_on_view();

drop trigger if exists reel_views_touch_updated_at on public.reel_views;
create trigger reel_views_touch_updated_at before update on public.reel_views
  for each row execute function private.touch_reel_views_updated_at();
