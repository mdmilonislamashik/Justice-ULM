-- Automated post scheduling with database-native publishing worker
create table if not exists public.scheduled_posts (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 content text not null check (char_length(content) between 1 and 10000),
 media_url text,
 media_type text,
 visibility text not null default 'public' check (visibility in ('public','followers','private')),
 scheduled_at timestamptz not null,
 status text not null default 'pending' check (status in ('pending','published','cancelled','failed')),
 published_post_id uuid references public.posts(id) on delete set null,
 last_error text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint scheduled_posts_future_window check (scheduled_at <= created_at + interval '365 days')
);
create index if not exists scheduled_posts_due_idx on public.scheduled_posts(scheduled_at) where status='pending';
create index if not exists scheduled_posts_owner_idx on public.scheduled_posts(user_id,created_at desc);
alter table public.scheduled_posts enable row level security;
revoke all on public.scheduled_posts from anon,authenticated;
grant all on public.scheduled_posts to service_role;
create schema if not exists private;
revoke all on schema private from public,anon,authenticated;
grant usage on schema private to postgres,service_role;
create or replace function private.publish_due_scheduled_posts()
returns integer
language plpgsql
security definer
set search_path = public, private
as $$
declare item record; new_post_id uuid; published_count integer := 0;
begin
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
   update public.scheduled_posts
   set status='published',published_post_id=new_post_id,last_error=null,updated_at=now()
   where id=item.id;
   published_count := published_count + 1;
  exception when others then
   update public.scheduled_posts
   set status='failed',last_error=left(SQLERRM,500),updated_at=now()
   where id=item.id;
  end;
 end loop;
 return published_count;
end;
$$;
revoke all on function private.publish_due_scheduled_posts() from public,anon,authenticated;
grant execute on function private.publish_due_scheduled_posts() to postgres,service_role;
insert into public.platform_features(feature_key,title,category,description,status,enabled,rollout_percent,requires_external_integration,dependencies,settings)
values('automated_post_scheduling','Automated Post Scheduling','Infrastructure','নির্ধারিত সময়ে পোস্ট স্বয়ংক্রিয়ভাবে প্রকাশ।','partial',false,0,false,array['pg_cron'],jsonb_build_object('scheduler','pg_cron','worker_interval','1 minute'))
on conflict(feature_key) do update set status='partial',enabled=false,rollout_percent=0,requires_external_integration=false,dependencies=excluded.dependencies,settings=excluded.settings,updated_at=now();
insert into public.platform_feature_permissions(feature_key,role_key,can_view,can_use,can_manage_own,can_moderate)
select 'automated_post_scheduling',role_key,can_view,can_use,can_manage_own,can_moderate
from public.platform_feature_permissions where feature_key='reels_platform'
on conflict(feature_key,role_key) do nothing;
do $$
begin
 if not exists(select 1 from cron.job where jobname='justice-ulm-publish-scheduled-posts') then
  perform cron.schedule('justice-ulm-publish-scheduled-posts','* * * * *','select private.publish_due_scheduled_posts();');
 end if;
end $$;
