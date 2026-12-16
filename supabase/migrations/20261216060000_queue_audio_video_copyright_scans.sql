create or replace function public.enqueue_copyright_audio_scan()
returns trigger
language plpgsql
security definer
set search_path to public
as $function$
begin
  if coalesce(new.media_type, '') in ('audio', 'video') or coalesce(new.is_reel, false) then
    if not exists (
      select 1
      from public.copyright_audio_scans s
      where s.post_id = new.id
        and s.status in ('queued', 'scanning', 'completed')
    ) then
      insert into public.copyright_audio_scans(post_id, user_id, status, result_type)
      values (new.id, new.user_id, 'queued', 'pending');
    end if;
  end if;
  return new;
end;
$function$;

-- Trigger execution does not require public RPC access. Restrict direct invocation.
revoke all on function public.enqueue_copyright_audio_scan() from public, anon, authenticated;
grant execute on function public.enqueue_copyright_audio_scan() to service_role;
