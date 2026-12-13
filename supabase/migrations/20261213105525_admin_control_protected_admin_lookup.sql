create or replace function public.admin_control_is_admin(p_user_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $function$
  select exists (select 1 from private.ad_center_admins a where a.user_id = p_user_id);
$function$;
revoke all on function public.admin_control_is_admin(uuid) from public, anon, authenticated;
grant execute on function public.admin_control_is_admin(uuid) to service_role;
