drop policy if exists "Authenticated users create groups" on public.community_groups;
create policy "Authenticated users create groups" on public.community_groups for insert to authenticated
with check (auth.uid() = created_by and private.is_current_user_active());

drop policy if exists "Owners update groups" on public.community_groups;
create policy "Owners update groups" on public.community_groups for update to authenticated
using (auth.uid() = created_by and private.is_current_user_active())
with check (auth.uid() = created_by and private.is_current_user_active());

drop policy if exists "Users join public groups" on public.group_members;
create policy "Users join public groups" on public.group_members for insert to authenticated
with check (
  auth.uid() = user_id and private.is_current_user_active()
  and exists (select 1 from public.community_groups g where g.id = group_members.group_id and g.privacy = 'public')
);

drop policy if exists "Sellers update own marketplace products" on public.marketplace_products;
create policy "Sellers update own marketplace products" on public.marketplace_products for update to authenticated
using (seller_id = auth.uid() and private.is_current_user_active())
with check (seller_id = auth.uid() and private.is_current_user_active());

drop policy if exists "Buyers create own marketplace orders" on public.marketplace_orders;
create policy "Buyers create own marketplace orders" on public.marketplace_orders for insert to authenticated
with check (
  buyer_id = auth.uid() and private.is_current_user_active()
  and buyer_id <> seller_id and status = 'pending' and payment_status = 'unpaid'
);

drop policy if exists "Recipients respond to friend requests" on public.friend_requests;
create policy "Recipients respond to friend requests" on public.friend_requests for update to authenticated
using (auth.uid() = recipient_id and status = 'pending' and private.is_current_user_active())
with check (auth.uid() = recipient_id and status in ('accepted','declined') and private.is_current_user_active());
