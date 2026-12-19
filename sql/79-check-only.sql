-- Read only, no personal data.
WITH fn AS (
 SELECT to_regprocedure('public.sports_official_add_911(uuid,uuid,uuid,integer,jsonb)') AS f,
 to_regprocedure('public.sports_ath_lock_roster()') AS guard_fn,
 to_regclass('sports_ath_594e_private.permit') AS permit,
 to_regprocedure('public.sports_official_roster_911(uuid)') AS roster
), cfg AS (
 SELECT f, md5(btrim(replace(pr.prosrc,chr(13),''),E'\n\t ')) AS sig,
 coalesce(pr.prosecdef AND has_function_privilege('authenticated',f,'EXECUTE') AND
 NOT has_function_privilege('anon',f,'EXECUTE') AND has_function_privilege('authenticated',roster,'EXECUTE'), false) AS rpc_ok,
 coalesce(permit IS NOT NULL AND NOT has_table_privilege('authenticated',permit,'INSERT')
 AND NOT has_table_privilege('anon',permit,'INSERT')
 AND strpos(g.prosrc,'sports_ath_594e_private.permit')>0
 AND strpos(g.prosrc,'k.kind=''reserve''')>0
 AND EXISTS (SELECT FROM pg_trigger t WHERE t.tgfoid=guard_fn AND t.tgrelid=to_regclass('public.sports_athletes') AND t.tgenabled IN ('O','A')),false) AS guard_ok
 FROM fn LEFT JOIN pg_proc pr ON pr.oid=f LEFT JOIN pg_proc g ON g.oid=guard_fn
)
SELECT CASE WHEN NOT rpc_ok THEN 'CHECK_SQL_78'
 WHEN NOT guard_ok THEN 'REVIEW_ATH_LOCK'
 WHEN sig='91f514d366b3103d5c382219a3a69529' THEN 'READY_913'
 WHEN sig='d350a4b1ae96657648d3b5bd0f4ee94e' THEN 'CAN_APPLY_79'
 ELSE 'REVIEW_FUNCTION' END AS status, rpc_ok, guard_ok,
 (SELECT count(*) FROM public.sports_events e JOIN public.sports_competitions c ON c.id=e.competition_id
 WHERE c.slug='phayao-secondary-group-sports-2569' AND e.status IN ('registration','scheduled','closed')
 AND e.event_code ~ '^GS3-(FB|FS|BB|VB|ST|PT|TT|BX|AT|ES)-') AS event_count
 FROM cfg;
