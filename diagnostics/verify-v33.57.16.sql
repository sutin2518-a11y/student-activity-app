-- Read-only verification after SQL 088. No changes to real registration data.
SELECT to_regprocedure('public.sports_ath_relay_append_v1(uuid,integer,jsonb)') IS NOT NULL AS append_ready,
       to_regprocedure('public.sports_ath_relay_primary_v1(jsonb)') IS NOT NULL AS lineup_ready,
       strpos(pg_get_functiondef('public.sports_ath_action(uuid,text,jsonb,timestamptz)'::regprocedure),'previous_relay')>0 AS callroom_ready,
       strpos(pg_get_functiondef('public.sports_ath_bulk_register_v1(uuid,jsonb,boolean,text)'::regprocedure),'n NOT BETWEEN 4 AND 6')>0 AS bulk_ready;
SELECT e.event_code,e.sport_name,e.max_athletes_per_entry AS quota
FROM public.sports_events e JOIN public.sports_competitions c ON c.id=e.competition_id
WHERE c.slug='phayao-secondary-group-sports-2569' AND e.event_type='athletics' AND EXISTS(SELECT 1 FROM public.sports_ath_rounds r WHERE r.event_id=e.id AND r.kind='relay')
ORDER BY e.event_code;
-- Report only exceptional registration counts or non-contiguous positions. Do not repair automatically.
SELECT e.event_code,en.id AS entry_id,count(a.id) AS roster_count,min(a.roster_position) AS first_position,max(a.roster_position) AS last_position
FROM public.sports_entries en JOIN public.sports_events e ON e.id=en.event_id JOIN public.sports_competitions c ON c.id=e.competition_id
LEFT JOIN public.sports_athletes a ON a.entry_id=en.id
WHERE c.slug='phayao-secondary-group-sports-2569' AND en.status IN ('approved','submitted') AND EXISTS(SELECT 1 FROM public.sports_ath_rounds r WHERE r.event_id=e.id AND r.kind='relay')
GROUP BY e.event_code,en.id HAVING count(a.id) NOT BETWEEN 4 AND 6 OR count(DISTINCT a.roster_position)<>count(a.id) OR min(a.roster_position)<>1 OR max(a.roster_position)<>count(a.id);
