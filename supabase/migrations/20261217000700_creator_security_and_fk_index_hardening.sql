-- Justice ULM: tighten public creator application grants and cover hot-path FK indexes.
revoke all on table public.creator_monetization_applications from anon;
revoke all on table public.creator_monetization_applications from authenticated;
grant select on table public.creator_monetization_applications to authenticated;
grant all on table public.creator_monetization_applications to service_role;

create index if not exists ad_campaign_events_viewer_id_idx on private.ad_campaign_events(viewer_id);
create index if not exists ad_campaign_payment_advertiser_id_idx on private.ad_campaign_payment_submissions(advertiser_id);
create index if not exists ad_campaign_payment_reviewed_by_idx on private.ad_campaign_payment_submissions(reviewed_by);
create index if not exists creator_revenue_batches_created_by_idx on private.creator_ad_revenue_batches(created_by);
create index if not exists creator_withdrawals_payment_method_idx on private.creator_withdrawal_requests(payment_method_id);
create index if not exists creator_withdrawals_reviewed_by_idx on private.creator_withdrawal_requests(reviewed_by);
create index if not exists ad_campaigns_payment_verified_by_idx on public.ad_campaigns(payment_verified_by);
create index if not exists storage_drive_accounts_created_by_idx on public.storage_drive_accounts(created_by);
create index if not exists storage_drive_oauth_states_initiated_by_idx on public.storage_drive_oauth_states(initiated_by);
notify pgrst,'reload schema';