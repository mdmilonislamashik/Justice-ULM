grant select on public.content_enforcement_events to authenticated;
drop policy if exists "Users can read their own enforcement events" on public.content_enforcement_events;
create policy "Users can read their own enforcement events"
on public.content_enforcement_events
for select
to authenticated
using (user_id = (select auth.uid()));