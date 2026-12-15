-- Activate the implemented community modules and database-native scheduler.
create or replace function private.record_post_moderation_case()
returns trigger language plpgsql security definer set search_path to ''
as $function$
declare matched_id uuid; reference_id uuid; reference_platform text; reference_evidence_url text;
begin
 if auth.uid() is not null and auth.uid() is distinct from new.user_id then raise exception 'post owner verification failed'; end if;
 if new.shared_post_id is not null then return new; end if;
 if new.content_hash is not null then
  select r.id,r.source_platform,r.evidence_url into reference_id,reference_platform,reference_evidence_url
  from public.copyright_reference_assets r where r.content_hash=lower(new.content_hash) and r.status='active' limit 1;
  if reference_id is null then
   select p.id into matched_id from public.posts p where p.content_hash=new.content_hash and p.id<>new.id and p.media_url is not null order by p.created_at asc limit 1;
  end if;
 end if;
 insert into public.content_moderation_cases(post_id,owner_id,content_hash,content_excerpt,media_type,media_url,declared_source,file_scan,match_type,matched_post_id,matched_reference_id,matched_platform,evidence_url,match_confidence,status)
 values(new.id,new.user_id,new.content_hash,left(new.content,500),coalesce(new.media_type,'text'),new.media_url,new.declared_source,new.file_scan,
 case when reference_id is not null then 'external_reference_match' when matched_id is not null then 'exact_internal_hash' else 'technical_only' end,
 matched_id,reference_id,reference_platform,reference_evidence_url,
 case when reference_id is not null or matched_id is not null then 100 else 0 end,
 case when reference_id is not null or matched_id is not null then 'pending_review' else 'screened' end)
 on conflict(post_id) do nothing;
 return new;
end;
$function$;
update public.platform_features set status='active',enabled=true,rollout_percent=100,
 settings=coalesce(settings,'{}'::jsonb)||jsonb_build_object('release_state','core_enabled','activated_at',now()),updated_at=now()
where feature_key in ('automated_post_scheduling','pages','saved_posts','birthdays','events');
notify pgrst,'reload schema';
