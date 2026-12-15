alter table public.content_moderation_cases
 add column if not exists file_scan jsonb,
 add column if not exists matched_reference_id uuid references public.copyright_reference_assets(id) on delete set null;
create or replace function private.record_post_moderation_case()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare matched_id uuid; reference_row record;
begin
 if auth.uid() is distinct from new.user_id then raise exception 'post owner verification failed'; end if;
 if new.shared_post_id is not null then return new; end if;
 if new.content_hash is not null then
   select r.id,r.source_platform,r.evidence_url into reference_row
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
  post_id,owner_id,content_hash,content_excerpt,media_type,media_url,declared_source,file_scan,
  match_type,matched_post_id,matched_reference_id,matched_platform,evidence_url,match_confidence,status
 ) values(
  new.id,new.user_id,new.content_hash,left(new.content,500),coalesce(new.media_type,'text'),new.media_url,new.declared_source,new.file_scan,
  case when reference_row.id is not null then 'external_reference_match' when matched_id is not null then 'exact_internal_hash' else 'technical_only' end,
  matched_id,reference_row.id,reference_row.source_platform,reference_row.evidence_url,
  case when reference_row.id is not null or matched_id is not null then 100 else 0 end,
  case when reference_row.id is not null or matched_id is not null then 'pending_review' else 'screened' end
 ) on conflict(post_id) do nothing;
 return new;
end;
$$;
