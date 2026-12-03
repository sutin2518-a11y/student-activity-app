-- Read only: installation presence / privileges, does not simulate writes.
SELECT n.nspname AS schema_name, p.proname AS function_name,
       p.prosecdef AS security_definer,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
       has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute
FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN ('sports_officials_center_multi_v1','sports_ath_checkin_batch_v1')
ORDER BY p.proname;
-- Expected: 2 rows, true/true/false.
