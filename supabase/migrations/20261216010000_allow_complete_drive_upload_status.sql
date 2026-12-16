alter table public.storage_file_objects
  drop constraint if exists storage_file_objects_upload_status_check;

alter table public.storage_file_objects
  add constraint storage_file_objects_upload_status_check
  check (upload_status = any (array[
    'pending'::text,
    'active'::text,
    'complete'::text,
    'failed'::text,
    'deleted'::text
  ]));
