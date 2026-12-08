-- v33.59.4e.2 / SQL 19D2: event 103 only. READ ONLY.
-- No changes to entries, athletes, snapshots, lanes or results.
BEGIN TRANSACTION READ ONLY;
WITH target AS (
 SELECT c.id AS competition_id, ev.id AS event_id, s.id AS school_id, ss.id AS session_id
 FROM public.sports_competitions c
 JOIN public.sports_events ev ON ev.competition_id=c.id
 JOIN public.sports_schedule_sessions ss ON ss.competition_id=c.id AND ss.event_id=ev.id
 JOIN public.sports_schools s ON s.id='485955cc-b542-4912-bdbe-57896c569f39'::uuid
 WHERE c.slug='phayao-secondary-group-sports-2569'
 AND ev.id='c85b45ad-bf30-48fc-9c0a-e24fcf3cdca4'::uuid
 AND ev.event_code='GS3-AT-003' AND ss.session_number::text='103'
), entries AS (
 SELECT t.*, e.id AS entry_id, e.status AS entry_status, e.created_at, e.updated_at
 FROM target t JOIN public.sports_entries e
 ON e.competition_id=t.competition_id AND e.event_id=t.event_id AND e.school_id=t.school_id
 WHERE e.status IN ('approved','submitted','withdrawn')
)
SELECT 103 AS event_no, 'พญาลอวิทยาคม' AS school_name,
 e.session_id,e.entry_id,e.entry_status,e.created_at AS entry_created_at,e.updated_at AS entry_updated_at,
 a.id AS athlete_id,a.full_name,a.roster_position,a.status AS athlete_status,
 NULLIF(btrim(a.student_code),'') IS NOT NULL AS has_student_code,
 (SELECT count(*) FROM public.sports_ath_person_roster_links_v1 l WHERE l.athlete_id=a.id) AS registry_links,
 jsonb_array_length(public.sports_ath_session_roster_v1(e.session_id,e.entry_id)) AS active_roster_size,
 r.phase,r.state,r.roster_ready,
 (SELECT count(*) FROM public.sports_ath_people ap WHERE ap.entry_id=e.entry_id) AS all_entry_snapshots,
 (SELECT coalesce(jsonb_agg(jsonb_build_object('id',ap.id,'session_id',ap.session_id,'attendance',ap.attendance,'heat',ap.heat,'lane',ap.lane,'checked_at',ap.checked_at,'checked_by_present',ap.checked_by IS NOT NULL,'received_at',ap.received_at,'received_by_present',ap.received_by IS NOT NULL,'result_status',ap.result_status,'mark',ap.mark,'qualified',ap.qualified,'roster_matches',ap.roster IS NOT DISTINCT FROM public.sports_ath_session_roster_v1(ap.session_id,ap.entry_id)) ORDER BY ap.session_id,ap.id),'[]'::jsonb) FROM public.sports_ath_people ap WHERE ap.entry_id=e.entry_id) AS snapshots,
 (SELECT count(*) FROM public.sports_event_results er WHERE er.event_id=e.event_id) AS event_results,
 (SELECT count(*) FROM public.sports_certificate_placements cp WHERE cp.event_id=e.event_id) AS certificate_placements,
 (SELECT count(*) FROM public.sports_certificates_issued ci WHERE ci.entry_id=e.entry_id AND ci.revoked_at IS NULL) AS active_certificates
FROM entries e
LEFT JOIN public.sports_athletes a ON a.entry_id=e.entry_id
LEFT JOIN public.sports_ath_rounds r ON r.session_id=e.session_id
ORDER BY e.entry_status,e.created_at,e.entry_id,a.roster_position,a.id;
ROLLBACK;
