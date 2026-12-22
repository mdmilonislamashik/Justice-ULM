-- Enforce user-block relationships on comments and reactions.
create policy block_comments_visibility_guard
on public.comments as restrictive
for select
using (not private.is_blocked_between_users((select auth.uid()), user_id));

create policy block_comments_insert_guard
on public.comments as restrictive
for insert
with check (
  not exists (
    select 1
    from public.posts p
    where p.id = comments.post_id
      and private.is_blocked_between_users((select auth.uid()), p.user_id)
  )
);

create policy block_comments_update_guard
on public.comments as restrictive
for update
using (not private.is_blocked_between_users((select auth.uid()), user_id))
with check (not private.is_blocked_between_users((select auth.uid()), user_id));

create policy block_likes_visibility_guard
on public.likes as restrictive
for select
using (not private.is_blocked_between_users((select auth.uid()), user_id));

create policy block_likes_insert_guard
on public.likes as restrictive
for insert
with check (
  not exists (
    select 1
    from public.posts p
    where p.id = likes.post_id
      and private.is_blocked_between_users((select auth.uid()), p.user_id)
  )
);

create policy block_likes_update_guard
on public.likes as restrictive
for update
using (not private.is_blocked_between_users((select auth.uid()), user_id))
with check (
  not exists (
    select 1
    from public.posts p
    where p.id = likes.post_id
      and private.is_blocked_between_users((select auth.uid()), p.user_id)
  )
);
