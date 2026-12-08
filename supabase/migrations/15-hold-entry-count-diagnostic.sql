-- v33.59.4c.3 diagnostic only: 8 HOLD_ENTRY_COUNT slots from SQL 10 receipt.
-- No INSERT/UPDATE/DELETE; no assumption about which athlete is the reserve.
WITH targets AS (
 SELECT * FROM jsonb_to_recordset($targets$[{"no":108,"event_code":"GS3-AT-008","event_id":"e6f52f84-db7c-4368-b2d1-1db32e36a933","school_id":"5525ecd2-1ea1-4a71-81d0-7f0c12203460","school_name":"ฟากกว๊านวิทยาคม","heat":1,"lane":1,"hold":false},{"no":109,"event_code":"GS3-AT-009","event_id":"1a877bfe-c16e-4d5a-8e3f-e48b4e4e2116","school_id":"5525ecd2-1ea1-4a71-81d0-7f0c12203460","school_name":"ฟากกว๊านวิทยาคม","heat":1,"lane":7,"hold":false},{"no":201,"event_code":"GS3-AT-026","event_id":"1af17762-81f0-41d1-9199-00106a1ffde1","school_id":"d3478fe9-992f-4fc1-8887-9e9c1c89d731","school_name":"พะเยาพิทยาคม","heat":1,"lane":6,"hold":false},{"no":203,"event_code":"GS3-AT-028","event_id":"011f8c5d-45e2-486b-90bc-103717529445","school_id":"5525ecd2-1ea1-4a71-81d0-7f0c12203460","school_name":"ฟากกว๊านวิทยาคม","heat":2,"lane":3,"hold":false},{"no":205,"event_code":"GS3-AT-030","event_id":"e5b561ad-ea5c-41e7-8323-f07f82f0da1e","school_id":"5525ecd2-1ea1-4a71-81d0-7f0c12203460","school_name":"ฟากกว๊านวิทยาคม","heat":1,"lane":4,"hold":false},{"no":212,"event_code":"GS3-AT-037","event_id":"3e10020a-c38a-4a18-9592-236b0516023c","school_id":"5525ecd2-1ea1-4a71-81d0-7f0c12203460","school_name":"ฟากกว๊านวิทยาคม","heat":2,"lane":5,"hold":false},{"no":214,"event_code":"GS3-AT-039","event_id":"61c73f7d-dcfc-4620-87fa-49d61500f6dd","school_id":"1526207c-0b02-4c6f-9d23-91d528cb423c","school_name":"ปงพัฒนาวิทยาคม","heat":2,"lane":2,"hold":false},{"no":233,"event_code":"GS3-AT-050","event_id":"8d5637b1-27d5-4024-9e73-1c8214fe85f5","school_id":"2c2dfd5c-c87f-4257-9baa-1d01142d9b8d","school_name":"ดงเจนวิทยาคม","heat":2,"lane":5,"hold":false}]$targets$::jsonb)
 AS t(no integer,event_code text,event_id uuid,school_id uuid,school_name text,heat integer,lane integer,hold boolean)
)
SELECT t.no AS event_no,t.event_code,t.school_name,t.heat AS planned_heat,t.lane AS planned_slot,
       r.kind AS round_kind,r.phase,r.state AS round_state,
       e.id AS entry_id,e.status AS entry_status,
       (SELECT count(*) FROM public.sports_athletes a WHERE a.entry_id=e.id) AS athlete_count,
       (SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',a.full_name,'roster_position',a.roster_position) ORDER BY a.roster_position,a.id),'[]'::jsonb)
        FROM public.sports_athletes a WHERE a.entry_id=e.id) AS athletes,
       p.id AS snapshot_id,p.heat AS current_heat,p.lane AS current_lane,p.attendance,p.result_status,
       p.checked_at,p.received_at,p.mark,p.qualified
FROM targets t
JOIN public.sports_competitions c ON c.slug='phayao-secondary-group-sports-2569'
JOIN public.sports_events ev ON ev.id=t.event_id AND ev.competition_id=c.id AND ev.event_code=t.event_code
LEFT JOIN public.sports_schedule_sessions ss ON ss.competition_id=c.id AND ss.event_id=ev.id AND ss.session_number::text=t.no::text
LEFT JOIN public.sports_ath_rounds r ON r.session_id=ss.id
LEFT JOIN public.sports_entries e ON e.competition_id=c.id AND e.event_id=ev.id AND e.school_id=t.school_id AND e.status IN ('approved','submitted')
LEFT JOIN public.sports_ath_people p ON p.session_id=ss.id AND p.entry_id=e.id
ORDER BY t.no,e.id;
