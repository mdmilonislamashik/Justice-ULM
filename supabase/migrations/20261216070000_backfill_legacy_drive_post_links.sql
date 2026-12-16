-- Link legacy Google Drive-backed post rows to their managed storage objects.
-- This is idempotent and only links records when the owner and exact media ID match.
update public.storage_file_objects s
set related_entity_type = 'post',
    related_entity_id = p.id,
    content_kind = 'media'
from public.posts p
where p.is_reel = false
  and p.user_id = s.owner_user_id
  and s.provider = 'google_drive'
  and s.upload_status = 'complete'
  and s.related_entity_id is null
  and (
    p.media_url = 'drive-file:' || s.id::text
    or s.external_file_id = substring(p.media_url from '[?&]id=([^&]+)')
  )
  and (
    p.media_url like 'drive-file:%'
    or p.media_url like '%drive.google.com%'
  );
