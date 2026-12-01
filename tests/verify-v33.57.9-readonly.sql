-- Run in SQL Editor after migration 083. Read-only: no inserts, updates, or deletes.
BEGIN READ ONLY;
DO $$
DECLARE main jsonb:='{"id":"main","name":"Main","position":1}'::jsonb;
 reserve jsonb:='{"id":"reserve","name":"Reserve","position":2}'::jsonb;
BEGIN
 IF public.sports_ath_primary_v1(jsonb_build_array(main))<>jsonb_build_array(main)
 OR public.sports_ath_primary_v1(jsonb_build_array(main,reserve))<>jsonb_build_array(main)
 OR public.sports_ath_primary_v1(jsonb_build_array(main,main))<>'[]'::jsonb
 OR public.sports_ath_primary_v1(jsonb_build_array(reserve))<>'[]'::jsonb
 OR public.sports_ath_primary_v1(jsonb_build_array(main,reserve,main))<>'[]'::jsonb
 OR public.sports_ath_primary_v1('[]'::jsonb)<>'[]'::jsonb
 THEN RAISE EXCEPTION 'FAIL: individual reserve selection'; END IF;
END $$;
-- Event 101: confirm each school's registered and active roster (expected 4 entries,
-- 4 primaries, 2 reserves, 4 active entries after authorized sync, if unchanged).
WITH target AS (
 SELECT r.session_id,r.event_id,r.state,r.kind,r.phase FROM public.sports_ath_rounds r
 JOIN public.sports_schedule_sessions ss ON ss.id=r.session_id
 JOIN public.sports_competitions c ON c.id=ss.competition_id
 WHERE c.slug='phayao-secondary-group-sports-2569' AND ss.session_number::text='101'
), rows AS (
 SELECT t.*,e.id entry_id,sc.name school,e.status,
 public.sports_ath_roster(e.id) raw,
 public.sports_ath_primary_v1(public.sports_ath_roster(e.id)) primary_roster,
 p.id person_id,p.roster active,p.attendance,p.heat,p.lane,
 public.sports_ath_session_roster_v1(t.session_id,e.id) expected
 FROM target t JOIN public.sports_entries e ON e.event_id=t.event_id
 JOIN public.sports_schools sc ON sc.id=e.school_id
 LEFT JOIN public.sports_ath_people p ON p.session_id=t.session_id AND p.entry_id=e.id
 WHERE e.status IN ('submitted','approved')
)
SELECT school,entry_id,state,status,raw->0->>'name' main_name,raw->1->>'name' reserve_name,
 active->0->>'name' active_name,person_id,attendance,heat,lane,
 CASE WHEN jsonb_array_length(primary_roster)<>1 THEN 'CHECK roster positions'
 WHEN person_id IS NULL THEN 'Not synced yet'
 WHEN active IS DISTINCT FROM expected THEN 'CHECK snapshot'
 ELSE 'OK' END diagnosis FROM rows ORDER BY school;
-- Existing active award certificates for individual athletics that do not match
-- an actual final competitor. Review manually; this query does not revoke them.
SELECT i.id,i.event_id,i.entry_id,i.recipient_name,i.recipient_key
FROM public.sports_certificates_issued i
WHERE i.recipient_type='athlete' AND i.certificate_kind='award'
 AND i.is_active AND i.revoked_at IS NULL AND public.sports_ath_individual_v1(i.event_id)
 AND NOT EXISTS(SELECT 1 FROM public.sports_athletes a WHERE a.entry_id=i.entry_id
 AND a.full_name=i.recipient_name AND public.sports_ath_certificate_athlete_v1(i.event_id,i.entry_id,a.id,'award'));
COMMIT;
