-- KYC is required for publishing posts and uploading user-supplied media only.
-- Browsing, reactions, comments, follows, text messages, and ordering remain available.

-- Main feed: KYC for new posts; owners may still edit or delete their existing posts.
drop policy if exists "Users can create own posts" on public.posts;
create policy "Users can create own posts"
on public.posts for insert to authenticated
with check (auth.uid() = user_id and private.is_kyc_verified());

drop policy if exists "Users can update own posts" on public.posts;
create policy "Users can update own posts"
on public.posts for update to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete own posts" on public.posts;
create policy "Users can delete own posts"
on public.posts for delete to authenticated
using (auth.uid() = user_id);

-- Group posts are posts too, but creating groups and joining public groups do not require KYC.
drop policy if exists "Members publish group posts" on public.group_posts;
create policy "Members publish group posts"
on public.group_posts for insert to authenticated
with check (auth.uid() = user_id and is_group_member(group_id) and private.is_kyc_verified());

drop policy if exists "Authenticated users create groups" on public.community_groups;
create policy "Authenticated users create groups"
on public.community_groups for insert to authenticated
with check (auth.uid() = created_by);

drop policy if exists "Owners update groups" on public.community_groups;
create policy "Owners update groups"
on public.community_groups for update to authenticated
using (auth.uid() = created_by)
with check (auth.uid() = created_by);

drop policy if exists "Users join public groups" on public.group_members;
create policy "Users join public groups"
on public.group_members for insert to authenticated
with check (
  auth.uid() = user_id
  and exists (
    select 1 from public.community_groups g
    where g.id = group_members.group_id and g.privacy = 'public'
  )
);

-- Text-only social interactions do not require KYC.
drop policy if exists "Users can comment as themselves" on public.comments;
create policy "Users can comment as themselves"
on public.comments for insert to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users can edit own comments" on public.comments;
create policy "Users can edit own comments"
on public.comments for update to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete own comments" on public.comments;
create policy "Users can delete own comments"
on public.comments for delete to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can follow as themselves" on public.follows;
create policy "Users can follow as themselves"
on public.follows for insert to authenticated
with check (auth.uid() = follower_id);

drop policy if exists "Users can unfollow as themselves" on public.follows;
create policy "Users can unfollow as themselves"
on public.follows for delete to authenticated
using (auth.uid() = follower_id);

drop policy if exists "Users can like as themselves" on public.likes;
create policy "Users can like as themselves"
on public.likes for insert to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users can change their own reaction" on public.likes;
create policy "Users can change their own reaction"
on public.likes for update to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can unlike as themselves" on public.likes;
create policy "Users can unlike as themselves"
on public.likes for delete to authenticated
using (auth.uid() = user_id);

drop policy if exists "Members send own messages" on public.messages;
create policy "Members send own messages"
on public.messages for insert to authenticated
with check (auth.uid() = sender_id and is_conversation_member(conversation_id));

drop policy if exists "Members edit own messages" on public.messages;
create policy "Members edit own messages"
on public.messages for update to authenticated
using (auth.uid() = sender_id and is_conversation_member(conversation_id))
with check (auth.uid() = sender_id and is_conversation_member(conversation_id));

drop policy if exists "Members delete own messages" on public.messages;
create policy "Members delete own messages"
on public.messages for delete to authenticated
using (auth.uid() = sender_id and is_conversation_member(conversation_id));

-- Marketplace listings are publishing; orders and existing listing maintenance are not.
drop policy if exists "Users list own marketplace products" on public.marketplace_products;
create policy "Users list own marketplace products"
on public.marketplace_products for insert to authenticated
with check (seller_id = auth.uid() and private.is_kyc_verified());

drop policy if exists "Sellers update own marketplace products" on public.marketplace_products;
create policy "Sellers update own marketplace products"
on public.marketplace_products for update to authenticated
using (seller_id = auth.uid())
with check (seller_id = auth.uid());

drop policy if exists "Sellers delete own marketplace products" on public.marketplace_products;
create policy "Sellers delete own marketplace products"
on public.marketplace_products for delete to authenticated
using (seller_id = auth.uid());

drop policy if exists "Buyers create own marketplace orders" on public.marketplace_orders;
create policy "Buyers create own marketplace orders"
on public.marketplace_orders for insert to authenticated
with check (
  buyer_id = auth.uid()
  and buyer_id <> seller_id
  and status = 'pending'
  and payment_status = 'unpaid'
);

drop policy if exists "Buyers cancel or sellers process orders" on public.marketplace_orders;
create policy "Buyers cancel or sellers process orders"
on public.marketplace_orders for update to authenticated
using (buyer_id = auth.uid() or seller_id = auth.uid())
with check (
  (buyer_id = auth.uid() and status in ('pending','cancelled'))
  or
  (seller_id = auth.uid() and status in ('pending','confirmed','shipped','delivered','cancelled'))
);

-- File uploads require KYC, including feed media, chat attachments, and Marketplace images.
drop policy if exists "Users upload to own folder" on storage.objects;
create policy "Users upload to own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'post-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and private.is_kyc_verified()
);

drop policy if exists "Users upload own chat attachments" on storage.objects;
create policy "Users upload own chat attachments"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'chat-attachments'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and is_conversation_member(((storage.foldername(name))[1])::uuid)
  and private.is_kyc_verified()
);

drop policy if exists "Authenticated sellers upload marketplace images" on storage.objects;
create policy "Authenticated sellers upload marketplace images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'marketplace-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and private.is_kyc_verified()
);
