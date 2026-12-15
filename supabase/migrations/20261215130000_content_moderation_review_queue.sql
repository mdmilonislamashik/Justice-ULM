create table if not exists public.content_moderation_cases (
  id uuid primary key default gen_random_uuid(),
  post_id uuid unique references public.posts(id) on delete set null,
  owner_id uuid references auth.users(id) on delete set null,
  content_hash text,
  media_type text,
  media_url text,
  declared_source text,
  match_type text not null default 'technical_only' check (match_type in ('technical_only','exact_internal_hash','external_reference_match')),
  matched_post_id uuid references public.posts(id) on delete set null,
  matched_platform text,
  match_confidence numeric(5,2) not null default 0 check (match_confidence >= 0 and match_confidence <= 100),
  status text not null default 'screened' check (status in ('screened','pending_review','cleared','action_taken','appealed')),
  decision text check (decision in ('clear','remove','warning','copyright_strike')),
  decision_note text,
  evidence_url text,
  strike_issued boolean not null default false,
  reviewer_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create table if not exists public.content_enforcement_events (
  id uuid primary key default gen_random_uuid(),
  case_id uuid references public.content_moderation_cases(id) on delete set null,
  post_id uuid references public.posts(id) on delete set null,
  user_id uuid references auth.users(id) on delete cascade not null,
  event_type text not null check (event_type in ('warning','copyright_strike')),
  reason text not null,
  evidence_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists content_moderation_status_created_idx on public.content_moderation_cases(status, created_at desc);
create index if not exists content_moderation_owner_idx on public.content_moderation_cases(owner_id, created_at desc);
create index if not exists content_enforcement_user_idx on public.content_enforcement_events(user_id, created_at desc);
alter table public.content_moderation_cases enable row level security;
alter table public.content_enforcement_events enable row level security;
revoke all on public.content_moderation_cases from anon, authenticated;
revoke all on public.content_enforcement_events from anon, authenticated;
grant all on public.content_moderation_cases to service_role;
grant all on public.content_enforcement_events to service_role;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create or replace function private.record_post_moderation_case()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare matched_id uuid;
begin
  if auth.uid() is distinct from new.user_id then raise exception 'post owner verification failed'; end if;
  if new.media_url is null or new.media_type is null then return new; end if;
  if new.content_hash is not null then
    select p.id into matched_id from public.posts p
    where p.content_hash = new.content_hash and p.id <> new.id and p.media_url is not null
    order by p.created_at asc limit 1;
  end if;
  insert into public.content_moderation_cases(post_id,owner_id,content_hash,media_type,media_url,declared_source,match_type,matched_post_id,match_confidence,status)
  values(new.id,new.user_id,new.content_hash,new.media_type,new.media_url,new.declared_source,
    case when matched_id is not null then 'exact_internal_hash' else 'technical_only' end,
    matched_id,case when matched_id is not null then 100 else 0 end,
    case when matched_id is not null then 'pending_review' else 'screened' end)
  on conflict(post_id) do nothing;
  return new;
end;
$$;
drop trigger if exists posts_record_moderation_case on public.posts;
create trigger posts_record_moderation_case after insert on public.posts
for each row execute function private.record_post_moderation_case();
