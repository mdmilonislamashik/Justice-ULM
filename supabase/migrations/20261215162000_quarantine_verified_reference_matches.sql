alter table public.posts
 add column if not exists moderation_hold boolean not null default false,
 add column if not exists moderation_original_visibility text;

create or replace function private.hold_reference_matched_post()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
 if auth.uid() is distinct from new.user_id then
   raise exception 'post owner verification failed';
 end if;
 if new.shared_post_id is not null or new.content_hash is null then
   return new;
 end if;
 if exists (
   select 1 from public.copyright_reference_assets r
   where r.content_hash=lower(new.content_hash) and r.status='active'
 ) then
   new.moderation_hold := true;
   new.moderation_original_visibility := coalesce(new.visibility,'public');
   new.visibility := 'private';
   new.detection_status := 'copyright_review';
 end if;
 return new;
end;
$$;
drop trigger if exists posts_hold_reference_match on public.posts;
create trigger posts_hold_reference_match
before insert on public.posts
for each row execute function private.hold_reference_matched_post();
