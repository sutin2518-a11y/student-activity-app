-- Read-only verification after successful replacement 098. Run the original full schedule diagnostic too.
SELECT
 (SELECT count(*) FROM public.sports_events e JOIN public.sports_competitions c ON c.id=e.competition_id WHERE c.slug='phayao-secondary-group-sports-2569') AS all_events,
 (SELECT count(*) FROM public.sports_events e JOIN public.sports_competitions c ON c.id=e.competition_id WHERE c.slug='phayao-secondary-group-sports-2569' AND e.event_type='athletics') AS athletics_events,
 (SELECT count(*) FROM public.sports_schedule_sessions s JOIN public.sports_events e ON e.id=s.event_id JOIN public.sports_competitions c ON c.id=e.competition_id WHERE c.slug='phayao-secondary-group-sports-2569' AND e.event_type='athletics' AND s.status<>'cancelled') AS active_sessions,
 (SELECT count(*) FROM public.sports_events e JOIN public.sports_competitions c ON c.id=e.competition_id WHERE c.slug='phayao-secondary-group-sports-2569' AND e.event_code IN ('GS3-AT-010','GS3-AT-014')) AS obsolete_events,
 (SELECT count(*) FROM sports_archive_098.referee_audit) AS archived_audit_rows,
 (SELECT count(*) FROM sports_archive_098.referee_assignments) AS archived_assignment_rows;
SELECT event_code,count(*) AS archived_assignments FROM sports_archive_098.referee_assignments GROUP BY event_code ORDER BY event_code;
SELECT event_code,count(*) AS archived_rows FROM sports_archive_098.referee_audit GROUP BY event_code ORDER BY event_code;
