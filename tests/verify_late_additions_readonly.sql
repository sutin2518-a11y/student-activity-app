-- Read only: replace <entry_uuid> with an entry UUID, not an athlete's personal identifier.
SELECT en.id AS entry_id, ev.sport_name, en.status,
       count(a.id) AS athlete_count, ev.max_athletes_per_entry AS event_capacity
FROM public.sports_entries en
JOIN public.sports_events ev ON ev.id=en.event_id
LEFT JOIN public.sports_athletes a ON a.entry_id=en.id
WHERE en.id = '<entry_uuid>'::uuid
GROUP BY en.id, ev.id, ev.sport_name, en.status, ev.max_athletes_per_entry;
-- To confirm the append audit after testing:
-- SELECT entry_id, count(*) AS players_added, min(added_at), max(added_at)
-- FROM public.sports_school_roster_addition_audit_v1
-- WHERE entry_id='<entry_uuid>'::uuid GROUP BY entry_id;
