-- Emergency stop only: disables further append calls without deleting any athlete or audit row.
-- Run only after inspecting the deployed function and consulting the database owner.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.sports_school_append_roster_v1(uuid,jsonb) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.sports_school_append_info_v1(uuid) FROM authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
