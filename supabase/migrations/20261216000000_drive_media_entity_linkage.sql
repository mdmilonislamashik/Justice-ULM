-- Link Drive objects to their owning post or Reel without storing private Drive URLs in public fields.
alter table public.storage_file_objects
  add column if not exists related_entity_type text,
  add column if not exists related_entity_id uuid,
  add column if not exists content_kind text;

alter table public.storage_file_objects
  drop constraint if exists storage_file_objects_upload_status_check;

alter table public.storage_file_objects
  add constraint storage_file_objects_upload_status_check
  check (upload_status = any (array['pending'::text, 'active'::text, 'failed'::text, 'deleted'::text]));

create index if not exists storage_file_objects_related_entity_idx
  on public.storage_file_objects (related_entity_type, related_entity_id)
  where upload_status = 'active';

create index if not exists storage_file_objects_owner_created_idx
  on public.storage_file_objects (owner_user_id, created_at desc)
  where upload_status = 'active';
