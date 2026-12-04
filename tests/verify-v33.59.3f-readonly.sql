-- Read-only installation check. Does not read names, weights, or results.
WITH functions(signature) AS (VALUES
 ('public.sports_boxing_import_context_v1()'),
 ('public.sports_boxing_import_roster_v1(jsonb,text,boolean,boolean)'),
 ('public.sports_boxing_import_bouts_v1(uuid,uuid[],jsonb,text,boolean,boolean)')
), ids AS (SELECT signature,to_regprocedure(signature) AS oid FROM functions)
SELECT signature,oid IS NOT NULL AS installed,
 CASE WHEN oid IS NULL THEN false ELSE has_function_privilege('authenticated',oid,'EXECUTE') END AS authenticated_can_call,
 CASE WHEN oid IS NULL THEN false ELSE NOT has_function_privilege('anon',oid,'EXECUTE') END AS anon_blocked
FROM ids;
