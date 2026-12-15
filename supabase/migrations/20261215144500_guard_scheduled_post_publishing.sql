create or replace function private.publish_due_scheduled_posts()
returns integer
language plpgsql
security definer
set search_path = public, private
as $$
declare item record; new_post_id uuid; published_count integer := 0;
begin
 if not exists (
  select 1 from public.platform_features
  where feature_key='automated_post_scheduling'
    and enabled=true and status='active' and rollout_percent>0
 ) then
  return 0;
 end if;
 for item in
  select id,user_id,content,media_url,media_type,visibility
  from public.scheduled_posts
  where status='pending' and scheduled_at <= now()
  order by scheduled_at
  for update skip locked
  limit 50
 loop
  begin
   insert into public.posts(user_id,content,media_url,visibility,media_type)
   values(item.user_id,item.content,item.media_url,item.visibility,item.media_type)
   returning id into new_post_id;
   update public.scheduled_posts set status='published',published_post_id=new_post_id,last_error=null,updated_at=now() where id=item.id;
   published_count := published_count + 1;
  exception when others then
   update public.scheduled_posts set status='failed',last_error=left(SQLERRM,500),updated_at=now() where id=item.id;
  end;
 end loop;
 return published_count;
end;
$$;
revoke all on function private.publish_due_scheduled_posts() from public,anon,authenticated;
grant execute on function private.publish_due_scheduled_posts() to postgres,service_role;
