-- Emergency stop: disable only the NEW shared-roster relay registration RPC.
-- Does not delete data or affect older registration/score functions.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.sports_ath_register_relay_shared_v1(uuid,uuid,jsonb,jsonb) FROM authenticated;
COMMIT;
-- To re-enable AFTER inspection:
-- GRANT EXECUTE ON FUNCTION public.sports_ath_register_relay_shared_v1(uuid,uuid,jsonb,jsonb) TO authenticated;
