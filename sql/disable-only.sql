-- Emergency stop. No rows removed. Reapply 77 to restore RPC access.
BEGIN;
REVOKE ALL ON FUNCTION public.sports_official_add_910(uuid,uuid,uuid,integer,text[]),public.sports_official_roster_910(uuid) FROM PUBLIC,anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
