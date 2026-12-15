create table if not exists public.content_reports (
 id uuid primary key default gen_random_uuid(),
 post_id uuid references public.posts(id) on delete set null,
 reporter_id uuid not null references auth.users(id) on delete cascade,
 reported_user_id uuid references auth.users(id) on delete set null,
 reason text not null check (reason in ('spam','harassment','hate','violence','nudity','copyright','misinformation','other')),
 details text check (details is null or char_length(details) <= 3000),
 status text not null default 'pending' check (status in ('pending','reviewing','action_taken','dismissed')),
 admin_note text,
 reviewer_id uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 reviewed_at timestamptz,
 unique(post_id,reporter_id)
);
create index if not exists content_reports_status_created_idx on public.content_reports(status,created_at desc);
create index if not exists content_reports_post_idx on public.content_reports(post_id);
alter table public.content_reports enable row level security;
revoke all on public.content_reports from anon,authenticated;
grant all on public.content_reports to service_role;
