-- READ-ONLY verification for the example session no. 121.
-- Counts are per session, not the total 142 athletics forms.
SELECT
 ss.session_number AS session_no,
 e.sport_name,
 rr.phase,
 rr.state,
 (SELECT count(*) FROM public.sports_entries en
  WHERE en.event_id=e.id AND en.status IN ('approved','submitted')) AS registered_for_event,
 (SELECT count(*) FROM public.sports_ath_people p
  WHERE p.session_id=ss.id) AS in_call_room,
 (SELECT count(*) FROM public.sports_ath_people p
  WHERE p.session_id=ss.id AND p.attendance='present') AS checked_in
FROM public.sports_schedule_sessions ss
JOIN public.sports_ath_rounds rr ON rr.session_id=ss.id AND rr.event_id=ss.event_id
JOIN public.sports_events e ON e.id=ss.event_id
JOIN public.sports_competitions c ON c.id=ss.competition_id
WHERE c.slug='phayao-secondary-group-sports-2569'
  AND ss.session_number='121';
