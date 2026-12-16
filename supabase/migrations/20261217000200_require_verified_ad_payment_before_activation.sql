drop policy if exists "Admins can review campaigns" on public.ad_campaigns;
create policy "Admins can review campaigns"
on public.ad_campaigns for update to authenticated
using ((select private.is_ad_center_admin()))
with check (
  (select private.is_ad_center_admin())
  and (status <> 'active' or (payment_status='paid' and paid_amount >= total_budget))
);
