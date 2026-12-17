create or replace function private.emit_social_notification(
  p_user_id uuid,
  p_actor_id uuid,
  p_notification_type text,
  p_entity_id uuid,
  p_message text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
  if p_user_id is null or p_actor_id is null or p_user_id = p_actor_id then
    return;
  end if;

  if not coalesce(
    (select s.in_app_enabled
       from public.user_notification_settings s
      where s.user_id = p_user_id),
    true
  ) then
    return;
  end if;

  insert into public.social_notifications
    (user_id, actor_id, notification_type, entity_id, message)
  values
    (p_user_id, p_actor_id, p_notification_type, p_entity_id, p_message);
end;
$$;

create or replace function public.notify_social_friend_request()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform private.emit_social_notification(
      new.recipient_id, new.sender_id, 'friend_request', new.id,
      'sent you a friend request.'
    );
  elsif tg_op = 'UPDATE'
    and old.status = 'pending'
    and new.status = 'accepted' then
    perform private.emit_social_notification(
      new.sender_id, new.recipient_id, 'friend_request_accepted', new.id,
      'accepted your friend request.'
    );
  end if;
  return new;
end;
$$;

create or replace function private.notify_social_like()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_owner uuid;
begin
  select p.user_id into v_owner
    from public.posts p
   where p.id = new.post_id
     and p.trashed_at is null;
  perform private.emit_social_notification(
    v_owner, new.user_id, 'like', new.post_id, 'reacted to your post.'
  );
  return new;
end;
$$;

create or replace function private.notify_social_comment()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_post_owner uuid;
  v_parent_owner uuid;
begin
  select p.user_id into v_post_owner
    from public.posts p
   where p.id = new.post_id
     and p.trashed_at is null;

  perform private.emit_social_notification(
    v_post_owner, new.user_id, 'comment', new.id, 'commented on your post.'
  );

  if new.parent_comment_id is not null then
    select c.user_id into v_parent_owner
      from public.comments c
     where c.id = new.parent_comment_id
       and c.trashed_at is null;

    if v_parent_owner is not null and v_parent_owner is distinct from v_post_owner then
      perform private.emit_social_notification(
        v_parent_owner, new.user_id, 'comment_reply', new.id, 'replied to your comment.'
      );
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.notify_social_follow()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
  perform private.emit_social_notification(
    new.following_id, new.follower_id, 'follow', new.follower_id, 'started following you.'
  );
  return new;
end;
$$;

create or replace function private.notify_social_post_activity()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_original_owner uuid;
  v_tagged_user uuid;
begin
  if new.shared_post_id is not null then
    select p.user_id into v_original_owner
      from public.posts p
     where p.id = new.shared_post_id
       and p.trashed_at is null;
    perform private.emit_social_notification(
      v_original_owner, new.user_id, 'share', new.id, 'shared your post.'
    );
  end if;

  foreach v_tagged_user in array coalesce(new.tagged_user_ids, '{}'::uuid[]) loop
    perform private.emit_social_notification(
      v_tagged_user, new.user_id, 'mention', new.id, 'mentioned you in a post.'
    );
  end loop;
  return new;
end;
$$;

drop trigger if exists social_like_notification on public.likes;
create trigger social_like_notification
after insert on public.likes
for each row execute function private.notify_social_like();

drop trigger if exists social_comment_notification on public.comments;
create trigger social_comment_notification
after insert on public.comments
for each row execute function private.notify_social_comment();

drop trigger if exists social_follow_notification on public.follows;
create trigger social_follow_notification
after insert on public.follows
for each row execute function private.notify_social_follow();

drop trigger if exists social_post_activity_notification on public.posts;
create trigger social_post_activity_notification
after insert on public.posts
for each row execute function private.notify_social_post_activity();

drop trigger if exists friend_request_social_notification on public.friend_requests;
create trigger friend_request_social_notification
after insert or update on public.friend_requests
for each row execute function public.notify_social_friend_request();

revoke all on function private.emit_social_notification(uuid,uuid,text,uuid,text) from public, anon, authenticated;
revoke all on function private.notify_social_like() from public, anon, authenticated;
revoke all on function private.notify_social_comment() from public, anon, authenticated;
revoke all on function private.notify_social_follow() from public, anon, authenticated;
revoke all on function private.notify_social_post_activity() from public, anon, authenticated;
revoke all on function public.notify_social_friend_request() from public, anon, authenticated;

grant select, update on public.social_notifications to authenticated;

do $$
begin
  if not exists (
    select 1
      from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'social_notifications'
  ) then
    alter publication supabase_realtime add table public.social_notifications;
  end if;
end;
$$;
