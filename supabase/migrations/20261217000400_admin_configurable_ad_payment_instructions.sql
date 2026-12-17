create table if not exists private.ad_payment_settings (
  id boolean primary key default true check (id = true),
  instructions text not null default '',
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table private.ad_payment_settings enable row level security;
revoke all on private.ad_payment_settings from public,anon,authenticated;
grant all on private.ad_payment_settings to service_role;
insert into private.ad_payment_settings(id,instructions) values(true,'') on conflict (id) do nothing;

create or replace function public.service_get_ad_payment_instructions()
returns jsonb language plpgsql security definer set search_path = ''
as $function$
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then raise exception 'Service role required'; end if;
  return jsonb_build_object('success',true,'instructions',coalesce((select s.instructions from private.ad_payment_settings s where s.id=true),''));
end;
$function$;

create or replace function public.service_save_ad_payment_instructions(p_actor uuid,p_instructions text)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_text text := trim(coalesce(p_instructions,''));
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then raise exception 'Service role required'; end if;
  if not exists(select 1 from private.ad_center_admins a where a.user_id=p_actor) then raise exception 'Admin permission required'; end if;
  if length(v_text)>1500 then raise exception 'Payment instructions must be 1500 characters or less'; end if;
  insert into private.ad_payment_settings(id,instructions,updated_by,updated_at)
  values(true,v_text,p_actor,now())
  on conflict(id) do update set instructions=excluded.instructions,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
  insert into public.admin_audit_logs(actor_id,entity_type,entity_id,action,details)
  values(p_actor,'ad_payment_settings','default','update_payment_instructions',jsonb_build_object('instructions_length',length(v_text)));
  return jsonb_build_object('success',true,'updated_at',now());
end;
$function$;

revoke all on function public.service_get_ad_payment_instructions() from public,anon,authenticated;
revoke all on function public.service_save_ad_payment_instructions(uuid,text) from public,anon,authenticated;
grant execute on function public.service_get_ad_payment_instructions() to service_role;
grant execute on function public.service_save_ad_payment_instructions(uuid,text) to service_role;
