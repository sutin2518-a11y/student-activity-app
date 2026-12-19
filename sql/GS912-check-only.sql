-- Read only. Check function signatures and authenticated role privileges.
WITH f AS (
 SELECT to_regprocedure('public.sports_official_add_910(uuid,uuid,uuid,integer,text[])') AS oldadd,
 to_regprocedure('public.sports_official_add_911(uuid,uuid,uuid,integer,jsonb)') AS newadd,
 to_regprocedure('public.sports_official_roster_911(uuid)') AS roster,
 to_regprocedure('public.sports_late_photo_911(text)') AS photo
)
SELECT CASE
 WHEN has_function_privilege('authenticated',oldadd::oid,'EXECUTE')
 AND newadd IS NULL AND roster IS NULL AND photo IS NULL THEN 'GS10_ONLY'
 WHEN NOT has_function_privilege('authenticated',oldadd::oid,'EXECUTE')
 AND has_function_privilege('authenticated',newadd::oid,'EXECUTE')
 AND has_function_privilege('authenticated',roster::oid,'EXECUTE')
 AND has_function_privilege('authenticated',photo::oid,'EXECUTE') THEN 'READY_911'
 ELSE 'REVIEW' END AS status FROM f;
