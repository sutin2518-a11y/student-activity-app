-- Read-only installation check; does NOT prove actual user permissions or write behavior.
SELECT x.signature, to_regprocedure(x.signature) IS NOT NULL AS installed,
 CASE WHEN to_regprocedure(x.signature) IS NULL THEN NULL ELSE has_function_privilege('authenticated',to_regprocedure(x.signature),'EXECUTE') END AS authenticated_execute,
 CASE WHEN to_regprocedure(x.signature) IS NULL THEN NULL ELSE has_function_privilege('anon',to_regprocedure(x.signature),'EXECUTE') END AS anon_execute
FROM (VALUES
 ('public.sports_officials_center_assign_v2(uuid[],text,text,text,boolean)'),
 ('public.sports_rov_referee_can_score_v1(uuid)'),
 ('public.sports_rov_referee_board_v1(uuid)'),
 ('public.sports_rov_referee_score_v1(uuid,uuid,timestamp with time zone,integer,integer)')
) x(signature);
-- Expected: all installed=true, anon_execute=false; authenticated_execute=true
-- except sports_rov_referee_can_score_v1 (internal helper, false).
