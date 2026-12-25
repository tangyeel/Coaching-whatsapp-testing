-- Pin search_path on all public functions flagged by Supabase Security Advisor
-- and remove anon/PUBLIC execute permission from RLS helper functions.

ALTER FUNCTION public.advance_billing_month(date, integer) SET search_path = public, pg_temp;
ALTER FUNCTION public.get_auth_institute_id() SET search_path = public, pg_temp;
ALTER FUNCTION public.get_auth_role() SET search_path = public, pg_temp;
ALTER FUNCTION public.get_msg_limit(uuid) SET search_path = public, pg_temp;
ALTER FUNCTION public.release_message_quota(uuid, integer) SET search_path = public, pg_temp;
ALTER FUNCTION public.sync_invoice_balance() SET search_path = public, pg_temp;
ALTER FUNCTION public.update_updated_at_column() SET search_path = public, pg_temp;

REVOKE EXECUTE ON FUNCTION public.get_auth_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_auth_role() TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.get_auth_institute_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_auth_institute_id() TO authenticated, service_role;
