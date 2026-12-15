alter table public.posts drop constraint if exists posts_content_or_media;

alter table public.posts
  add constraint posts_content_or_media
  check (
    length(trim(coalesce(content, ''))) > 0
    or media_url is not null
    or (is_reel = true and reel_media_path is not null)
  );
