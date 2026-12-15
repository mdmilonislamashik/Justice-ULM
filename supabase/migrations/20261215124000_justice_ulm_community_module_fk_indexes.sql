-- Index foreign keys used by module lookups and cascade operations.
create index if not exists pages_owner_user_idx on public.pages(owner_user_id);
create index if not exists events_organizer_user_idx on public.events(organizer_user_id);
create index if not exists saved_posts_post_id_idx on public.saved_posts(post_id);
