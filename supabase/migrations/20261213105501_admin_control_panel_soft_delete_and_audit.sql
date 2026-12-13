alter table public.profiles
  add column if not exists admin_deleted_at timestamptz,
  add column if not exists admin_banned_until timestamptz,
  add column if not exists admin_ban_reason text;

alter table public.comments add column if not exists trashed_at timestamptz;

create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null,
  target_user_id uuid,
  entity_type text not null,
  entity_id text,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_logs_created_at_idx on public.admin_audit_logs(created_at desc);
alter table public.admin_audit_logs enable row level security;
revoke all on public.admin_audit_logs from anon, authenticated;
grant select on public.admin_audit_logs to authenticated;
drop policy if exists "Platform admins read admin audit logs" on public.admin_audit_logs;
create policy "Platform admins read admin audit logs"
on public.admin_audit_logs for select to authenticated
using (private.is_ad_center_admin());

create or replace function private.is_current_user_active()
returns boolean language sql stable security definer set search_path = ''
as $function$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.admin_deleted_at is null
      and (p.admin_banned_until is null or p.admin_banned_until <= now())
  );
$function$;
revoke all on function private.is_current_user_active() from public, anon;
grant execute on function private.is_current_user_active() to authenticated;

create or replace function private.is_kyc_verified()
returns boolean language sql stable security definer
set search_path = 'public', 'auth', 'private'
as $function$
  select private.is_ad_center_admin() or (
    private.is_current_user_active()
    and exists (select 1 from public.kyc_submissions where user_id = (select auth.uid()) and status = 'approved')
  );
$function$;

revoke update on public.profiles from anon, authenticated;
grant update (username, display_name, avatar_url, bio, updated_at, is_active) on public.profiles to authenticated;

drop policy if exists "Public posts are viewable" on public.posts;
create policy "Public posts are viewable" on public.posts for select
using (
  auth.uid() = user_id or (
    visibility = 'public' and trashed_at is null and exists (
      select 1 from public.profiles p where p.id = posts.user_id and p.is_active = true
        and p.admin_deleted_at is null and (p.admin_banned_until is null or p.admin_banned_until <= now())
    )
  )
);

drop policy if exists "Follower posts are viewable by followers" on public.posts;
create policy "Follower posts are viewable by followers" on public.posts for select to authenticated
using (
  visibility = 'followers' and trashed_at is null and exists (
    select 1 from public.profiles p where p.id = posts.user_id and p.is_active = true
      and p.admin_deleted_at is null and (p.admin_banned_until is null or p.admin_banned_until <= now())
  ) and exists (
    select 1 from public.follows f where f.follower_id = (select auth.uid()) and f.following_id = posts.user_id
  )
);

drop policy if exists "Comments are viewable" on public.comments;
create policy "Comments are viewable" on public.comments for select
using (
  trashed_at is null and exists (
    select 1 from public.profiles p where p.id = comments.user_id and p.is_active = true
      and p.admin_deleted_at is null and (p.admin_banned_until is null or p.admin_banned_until <= now())
  )
);

drop policy if exists "Users can create own posts" on public.posts;
create policy "Users can create own posts" on public.posts for insert to authenticated
with check (auth.uid() = user_id and private.is_current_user_active() and private.is_kyc_verified());

drop policy if exists "Users can comment as themselves" on public.comments;
create policy "Users can comment as themselves" on public.comments for insert to authenticated
with check (auth.uid() = user_id and private.is_current_user_active());

drop policy if exists "Users can edit own comments" on public.comments;
create policy "Users can edit own comments" on public.comments for update to authenticated
using (auth.uid() = user_id and private.is_current_user_active())
with check (auth.uid() = user_id and private.is_current_user_active());

drop policy if exists "Users can like as themselves" on public.likes;
create policy "Users can like as themselves" on public.likes for insert to authenticated
with check (auth.uid() = user_id and private.is_current_user_active());

drop policy if exists "Users can change their own reaction" on public.likes;
create policy "Users can change their own reaction" on public.likes for update to authenticated
using (auth.uid() = user_id and private.is_current_user_active())
with check (auth.uid() = user_id and private.is_current_user_active());

drop policy if exists "Users can follow as themselves" on public.follows;
create policy "Users can follow as themselves" on public.follows for insert to authenticated
with check (auth.uid() = follower_id and private.is_current_user_active());

drop policy if exists "Members publish group posts" on public.group_posts;
create policy "Members publish group posts" on public.group_posts for insert to authenticated
with check (auth.uid() = user_id and is_group_member(group_id) and private.is_kyc_verified() and private.is_current_user_active());

drop policy if exists "Users list own marketplace products" on public.marketplace_products;
create policy "Users list own marketplace products" on public.marketplace_products for insert to authenticated
with check (seller_id = auth.uid() and private.is_kyc_verified() and private.is_current_user_active());

drop policy if exists "Members send own messages" on public.messages;
create policy "Members send own messages" on public.messages for insert to authenticated
with check (auth.uid() = sender_id and is_conversation_member(conversation_id) and private.is_current_user_active());

drop policy if exists "Users send own friend requests" on public.friend_requests;
create policy "Users send own friend requests" on public.friend_requests for insert to authenticated
with check (auth.uid() = sender_id and status = 'pending' and private.is_current_user_active());

alter table public.marketplace_orders
  drop constraint if exists marketplace_orders_buyer_id_fkey,
  drop constraint if exists marketplace_orders_seller_id_fkey,
  drop constraint if exists marketplace_orders_product_id_fkey;
alter table public.marketplace_orders
  add constraint marketplace_orders_buyer_id_fkey foreign key (buyer_id) references public.profiles(id) on delete cascade,
  add constraint marketplace_orders_seller_id_fkey foreign key (seller_id) references public.profiles(id) on delete cascade,
  add constraint marketplace_orders_product_id_fkey foreign key (product_id) references public.marketplace_products(id) on delete cascade;
