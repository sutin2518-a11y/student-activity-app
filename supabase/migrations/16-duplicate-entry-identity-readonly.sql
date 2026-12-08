-- v33.59.4c.3 / SQL 16: duplicate entry identity and all-round checks.
-- READ ONLY. No student codes, birth dates or photo URLs are exported.
BEGIN TRANSACTION READ ONLY;
WITH targets AS (
 SELECT * FROM jsonb_to_recordset($targets$[{"no":108,"event_code":"GS3-AT-008","event_id":"e6f52f84-db7c-4368-b2d1-1db32e36a933","school_id":"5525ecd2-1ea1-4a71-81d0-7f0c12203460","school_name":"ฟากกว๊านวิทยาคม","heat":1,"lane":1,"hold":false},{"no":109,"event_code":"GS3-AT-009","event_id":"1a877bfe-c16e-4d5a-8e3f-e48b4e4e2116","school_id":"5525ecd2-1ea1-4a71-81d0-7f0c12203460","school_name":"ฟากกว๊านวิทยาคม","heat":1,"lane":7,"hold":false},{"no":201,"event_code":"GS3-AT-026","event_id":"1af17762-81f0-41d1-9199-00106a1ffde1","school_id":"d3478fe9-992f-4fc1-8887-9e9c1c89d731","school_name":"พะเยาพิทยาคม","heat":1,"lane":6,"hold":false},{"no":203,"event_code":"GS3-AT-028","event_id":"011f8c5d-45e2-486b-90bc-103717529445","school_id":"5525ecd2-1ea1-4a71-81d0-7f0c12203460","school_name":"ฟากกว๊านวิทยาคม","heat":2,"lane":3,"hold":false},{"no":205,"event_code":"GS3-AT-030","event_id":"e5b561ad-ea5c-41e7-8323-f07f82f0da1e","school_id":"5525ecd2-1ea1-4a71-81d0-7f0c12203460","school_name":"ฟากกว๊านวิทยาคม","heat":1,"lane":4,"hold":false},{"no":212,"event_code":"GS3-AT-037","event_id":"3e10020a-c38a-4a18-9592-236b0516023c","school_id":"5525ecd2-1ea1-4a71-81d0-7f0c12203460","school_name":"ฟากกว๊านวิทยาคม","heat":2,"lane":5,"hold":false},{"no":214,"event_code":"GS3-AT-039","event_id":"61c73f7d-dcfc-4620-87fa-49d61500f6dd","school_id":"1526207c-0b02-4c6f-9d23-91d528cb423c","school_name":"ปงพัฒนาวิทยาคม","heat":2,"lane":2,"hold":false},{"no":233,"event_code":"GS3-AT-050","event_id":"8d5637b1-27d5-4024-9e73-1c8214fe85f5","school_id":"2c2dfd5c-c87f-4257-9baa-1d01142d9b8d","school_name":"ดงเจนวิทยาคม","heat":2,"lane":5,"hold":false}]$targets$::jsonb)
 AS t(no integer,event_code text,event_id uuid,school_id uuid,school_name text,heat integer,lane integer,hold boolean)
), candidates AS (
 SELECT t.no,t.event_code,t.school_name,e.id AS entry_id,e.event_id,e.competition_id,e.school_id,e.status,
        to_jsonb(e) AS meta
 FROM targets t
 JOIN public.sports_competitions c ON c.slug='phayao-secondary-group-sports-2569'
 JOIN public.sports_events ev ON ev.id=t.event_id AND ev.competition_id=c.id AND ev.event_code=t.event_code
 JOIN public.sports_entries e ON e.competition_id=c.id AND e.event_id=ev.id AND e.school_id=t.school_id AND e.status IN ('approved','submitted')
), players AS (
 SELECT c.*,a.id AS athlete_id,a.full_name,a.roster_position,
 NULLIF(btrim(a.student_code),'') AS student_code,
 to_jsonb(a) AS athlete_meta,
 regexp_replace(regexp_replace(btrim(a.full_name),'^(เด็กชาย|เด็กหญิง|นาย|นางสาว|นาง|ด\.ช\.|ด\.ญ\.|น\.ส\.)[[:space:]]*','','i'),'[[:space:]]+','','g') AS normalized_name
 FROM candidates c JOIN public.sports_athletes a ON a.entry_id=c.entry_id
)
SELECT p.no AS event_no,p.event_code,p.school_name,p.entry_id,p.status,p.athlete_id,p.full_name,p.roster_position,
 p.meta->>'created_at' AS entry_created_at,p.meta->>'updated_at' AS entry_updated_at,
 p.athlete_meta->>'created_at' AS athlete_created_at,
 p.student_code IS NOT NULL AS has_student_code,
 p.athlete_meta->>'grade_level' AS grade_level,
 (NULLIF(btrim(coalesce(p.athlete_meta->>'photo_url',p.athlete_meta->>'photo_path',p.athlete_meta->>'image_url','')),'') IS NOT NULL) AS has_photo_hint,
 (SELECT count(*) FROM public.sports_ath_person_roster_links_v1 l WHERE l.athlete_id=p.athlete_id) AS registry_links,
 (SELECT count(*) FROM players q WHERE q.no=p.no AND q.entry_id<>p.entry_id AND q.normalized_name=p.normalized_name) AS same_normalized_name_other_entry,
 (SELECT count(*) FROM players q WHERE q.no=p.no AND q.entry_id<>p.entry_id AND p.student_code IS NOT NULL AND q.student_code=p.student_code) AS same_student_code_other_entry,
 (SELECT count(*) FROM players q WHERE q.no=p.no AND q.entry_id<>p.entry_id AND p.student_code IS NOT NULL AND q.student_code IS NOT NULL AND q.student_code<>p.student_code) AS different_student_code_other_entry,
 (SELECT count(DISTINCT q.athlete_id) FROM players q JOIN public.sports_ath_person_roster_links_v1 l1 ON l1.athlete_id=p.athlete_id JOIN public.sports_ath_person_roster_links_v1 l2 ON l2.athlete_id=q.athlete_id AND l2.person_id=l1.person_id WHERE q.no=p.no AND q.entry_id<>p.entry_id) AS same_registry_person_other_entry,
 (SELECT coalesce(jsonb_agg(jsonb_build_object('session_no',ss.session_number,'state',r.state,'roster_ready',r.roster_ready) ORDER BY ss.session_number::text),'[]'::jsonb) FROM public.sports_ath_rounds r JOIN public.sports_schedule_sessions ss ON ss.id=r.session_id WHERE r.event_id=p.event_id AND ss.competition_id=p.competition_id) AS all_event_rounds,
 (SELECT count(*) FROM public.sports_ath_people ap WHERE ap.entry_id=p.entry_id) AS all_entry_snapshots,
 (SELECT count(*) FROM public.sports_ath_people ap WHERE ap.entry_id=p.entry_id AND (ap.attendance IS DISTINCT FROM 'pending' OR ap.checked_at IS NOT NULL OR ap.received_at IS NOT NULL OR ap.result_status IS NOT NULL OR ap.mark IS NOT NULL OR ap.qualified IS DISTINCT FROM false OR ap.heat IS NOT NULL OR ap.lane IS NOT NULL)) AS active_entry_snapshots,
 (SELECT count(*) FROM public.sports_event_results er WHERE er.event_id=p.event_id) AS event_result_count
FROM players p
ORDER BY p.no,p.entry_id,p.roster_position,p.athlete_id;
ROLLBACK;
