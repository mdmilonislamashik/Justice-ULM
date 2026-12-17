-- Restrict advertiser campaign table privileges to the minimum used by the client.
-- RLS policies continue to enforce per-advertiser ownership and admin review access.
revoke all privileges on table public.ad_campaigns from anon, authenticated;
grant select, insert, delete on table public.ad_campaigns to authenticated;
