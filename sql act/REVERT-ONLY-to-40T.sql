-- Only when reverting the app to SA-40T. Keeps all requests and memberships.
BEGIN;
DROP FUNCTION public.sa40c_manage(uuid,text,text);
DROP FUNCTION public.sa40c_accounts(uuid);
DROP FUNCTION public.sa40e4a_link(uuid);
DROP FUNCTION public.sa39g_club_action(text,uuid,text,jsonb);
ALTER FUNCTION public.sa40e4_previous(text,uuid,text,jsonb) RENAME TO sa39g_club_action;
GRANT EXECUTE ON FUNCTION public.sa39g_club_action(text,uuid,text,jsonb) TO service_role;
DROP FUNCTION public.sa40e4_catalog(uuid,text,text,boolean);
DROP FUNCTION public.sa40e4_match(text,text,text,boolean);
COMMIT;
