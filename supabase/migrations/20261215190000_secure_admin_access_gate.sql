-- Keep the admin gate callable by authenticated users without exposing the private schema.
-- The private helper checks auth.uid() against the single-row allowlist.
CREATE OR REPLACE FUNCTION public.is_ad_center_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog'
AS $function$
  SELECT (SELECT auth.uid()) IS NOT NULL
     AND private.is_ad_center_admin();
$function$;

REVOKE ALL ON FUNCTION public.is_ad_center_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_ad_center_admin() TO authenticated;
