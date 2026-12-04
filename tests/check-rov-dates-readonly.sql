-- Preview before, verify after. NULL means not scheduled. Cancelled rows are historical.
WITH e AS (SELECT e.id,e.competition_id,e.event_code,e.status,e.notes FROM public.sports_events e JOIN public.sports_competitions c ON c.id=e.competition_id WHERE c.slug='phayao-secondary-group-sports-2569' AND e.event_code IN ('GS3-ES-SM','GS3-ES-SF')),
r AS (
 SELECT e.event_code,'match' AS source,m.stage AS round_name,m.match_status AS status,m.scheduled_date AS day,count(*) AS total FROM e JOIN public.sports_esports_matches m ON m.event_id=e.id AND m.competition_id=e.competition_id GROUP BY 1,2,3,4,5
 UNION ALL
 SELECT e.event_code,'session',s.round_name,s.status,s.session_date,count(*) FROM e JOIN public.sports_schedule_sessions s ON s.event_id=e.id AND s.competition_id=e.competition_id GROUP BY 1,2,3,4,5
 UNION ALL
 SELECT e.event_code,'event',CASE WHEN strpos(coalesce(e.notes,''),'[RoV-108]')>0 THEN 'SQL108 applied' ELSE 'SQL108 not marked' END,e.status,NULL::date,1::bigint FROM e
)
SELECT *, CASE WHEN day IS NULL THEN NULL WHEN status='cancelled' THEN day WHEN EXISTS(SELECT 1 FROM e WHERE e.event_code=r.event_code AND strpos(coalesce(e.notes,''),'[RoV-108]')>0) THEN day WHEN day=DATE '2026-12-05' THEN DATE '2026-12-06' WHEN day=DATE '2026-12-06' THEN DATE '2026-12-07' WHEN day=DATE '2026-12-07' THEN DATE '2026-12-09' ELSE NULL END AS proposed_day FROM r ORDER BY event_code,source,day,round_name,status;
