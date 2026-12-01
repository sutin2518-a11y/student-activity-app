-- v33.57.8.1 Read-only inspection: program item 109 is officially FINAL, not qualifying.
-- Run this independently in Supabase SQL Editor. It performs no writes.
SELECT
 c.slug AS competition,
 ss.session_number AS item_no,
 e.event_code,
 e.sport_name,
 r.kind,
 r.phase,
 ss.round_name,
 ss.session_date,
 ss.report_time,
 ss.start_time,
 r.state,
 ss.status AS publication_status,
 (SELECT count(*) FROM public.sports_entries x WHERE x.event_id=e.id AND x.status IN ('submitted','approved')) AS submitted_entries,
 (SELECT count(*) FROM public.sports_ath_people p WHERE p.session_id=ss.id) AS assigned_people,
 (SELECT count(*) FROM public.sports_ath_people p WHERE p.session_id=ss.id AND (p.checked_at IS NOT NULL OR p.received_at IS NOT NULL OR p.result_status IS NOT NULL)) AS started_processing,
 CASE WHEN r.kind='field' AND r.phase='final' AND ss.round_name='ชิงชนะเลิศ' THEN 'OK: รอบชิงชนะเลิศ'
      ELSE 'STOP: phase/round does not match the confirmed program' END AS verdict
FROM public.sports_schedule_sessions ss
JOIN public.sports_competitions c ON c.id=ss.competition_id
JOIN public.sports_events e ON e.id=ss.event_id
JOIN public.sports_ath_rounds r ON r.session_id=ss.id
WHERE c.slug='phayao-secondary-group-sports-2569'
  AND ss.session_number='109' AND e.event_code='GS3-AT-009';

-- This should return zero rows when every field-event session is FINAL.
SELECT ss.session_number, e.sport_name, r.phase, ss.round_name, r.state
FROM public.sports_ath_rounds r
JOIN public.sports_schedule_sessions ss ON ss.id=r.session_id
JOIN public.sports_competitions c ON c.id=ss.competition_id
JOIN public.sports_events e ON e.id=ss.event_id
WHERE c.slug='phayao-secondary-group-sports-2569' AND r.kind='field'
 AND (r.phase<>'final' OR ss.round_name<>'ชิงชนะเลิศ')
ORDER BY ss.session_number;
