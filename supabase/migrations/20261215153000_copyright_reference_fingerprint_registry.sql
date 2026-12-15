create table if not exists public.copyright_reference_assets (
 id uuid primary key default gen_random_uuid(),
 title text not null check (char_length(title) between 3 and 180),
 rights_holder text not null check (char_length(rights_holder) between 2 and 180),
 source_platform text not null check (char_length(source_platform) between 2 and 60),
 source_url text not null check (source_url like 'https://%'),
 evidence_url text not null check (evidence_url like 'https://%'),
 content_hash text not null check (content_hash ~ '^[0-9a-fA-F]{64}$'),
 media_type text not null default 'video' check (media_type in ('video','audio','image','file')),
 status text not null default 'active' check (status in ('active','revoked')),
 created_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now(),
 unique(content_hash)
);
create index if not exists copyright_reference_status_idx on public.copyright_reference_assets(status,created_at desc);
alter table public.copyright_reference_assets enable row level security;
revoke all on public.copyright_reference_assets from anon,authenticated;
grant all on public.copyright_reference_assets to service_role;

create or replace function private.record_post_moderation_case()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare matched_id uuid; reference_row record;
begin
 if auth.uid() is distinct from new.user_id then raise exception 'post owner verification failed'; end if;
 if new.shared_post_id is not null then return new; end if;
 if new.content_hash is not null then
   select r.id,r.source_platform into reference_row
   from public.copyright_reference_assets r
   where r.content_hash=lower(new.content_hash) and r.status='active'
   limit 1;
   if reference_row.id is null then
     select p.id into matched_id from public.posts p
     where p.content_hash=new.content_hash and p.id<>new.id and p.media_url is not null
     order by p.created_at asc limit 1;
   end if;
 end if;
 insert into public.content_moderation_cases(
  post_id,owner_id,content_hash,content_excerpt,media_type,media_url,declared_source,
  match_type,matched_post_id,matched_platform,match_confidence,status
 ) values(
  new.id,new.user_id,new.content_hash,left(new.content,500),coalesce(new.media_type,'text'),new.media_url,new.declared_source,
  case when reference_row.id is not null then 'external_reference_match' when matched_id is not null then 'exact_internal_hash' else 'technical_only' end,
  matched_id,reference_row.source_platform,
  case when reference_row.id is not null or matched_id is not null then 100 else 0 end,
  case when reference_row.id is not null or matched_id is not null then 'pending_review' else 'screened' end
 ) on conflict(post_id) do nothing;
 return new;
end;
$$;