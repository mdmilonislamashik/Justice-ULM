alter table public.social_notifications
  drop constraint if exists social_notifications_notification_type_check;

alter table public.social_notifications
  add constraint social_notifications_notification_type_check
  check (notification_type = any (array[
    'friend_request',
    'friend_request_accepted',
    'like',
    'comment',
    'comment_reply',
    'follow',
    'share',
    'mention'
  ]::text[]));
