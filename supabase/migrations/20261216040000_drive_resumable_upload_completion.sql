-- Retain the completed file reference briefly so clients can recover from a lost final response.
alter table public.storage_drive_upload_sessions
  add column if not exists completed_file_object_id uuid
  references public.storage_file_objects(id) on delete set null;
