alter table public.content_moderation_cases add column if not exists content_excerpt text;
create or replace function private.record_post_moderation_case()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare matched_id uuid;
begin
  if auth.uid() is distinct from new.user_id then
    raise exception 'post owner verification failed';
  end if;
  if new.shared_post_id is not null then
    return new;
  end if;
  if new.content_hash is not null then
    select p.id into matched_id
    from public.posts p
    where p.content_hash = new.content_hash and p.id <> new.id and p.media_url is not null
    order by p.created_at asc limit 1;
  end if;
  insert into public.content_moderation_cases (
    post_id,owner_id,content_hash,content_excerpt,media_type,media_url,declared_source,
    match_type,matched_post_id,match_confidence,status
  ) values (
    new.id,new.user_id,new.content_hash,left(new.content,500),coalesce(new.media_type,'text'),new.media_url,new.declared_source,
    case when matched_id is not null then 'exact_internal_hash' else 'technical_only' end,
    matched_id,case when matched_id is not null then 100 else 0 end,
    case when matched_id is not null then 'pending_review' else 'screened' end
  ) on conflict(post_id) do nothing;
  return new;
end;
$$;
insert into public.content_moderation_cases (
  post_id,owner_id,content_hash,content_excerpt,media_type,media_url,declared_source,
  match_type,matched_post_id,match_confidence,status,created_at
)
select p.id,p.user_id,p.content_hash,left(p.content,500),coalesce(p.media_type,'text'),p.media_url,p.declared_source,
  case when match.id is not null then 'exact_internal_hash' else 'technical_only' end,
  match.id,case when match.id is not null then 100 else 0 end,
  case when match.id is not null then 'pending_review' else 'screened' end,p.created_at
from public.posts p
left join lateral (
  select other.id from public.posts other
  where p.content_hash is not null and other.content_hash=p.content_hash and other.id<>p.id and other.media_url is not null
  order by other.created_at asc limit 1
) match on true
where p.shared_post_id is null
on conflict(post_id) do nothing;