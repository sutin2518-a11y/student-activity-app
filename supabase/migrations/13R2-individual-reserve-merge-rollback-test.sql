-- v33.59.4c.2 — Restore the 8 booklet-confirmed individual actual/reserve pairs.
-- Source: official 93-page athletics booklet. PDF order = primary competitor, then reserve.
-- This does NOT alter the unresolved cases 201, 214, or relay 233.
-- No athlete or entry rows deleted. Only unused duplicate call-room snapshots are archived and removed.
-- Reserve athlete rows move into the primary entry;
-- the old reserve entry is retained with status='withdrawn' and full before-images in audit.
-- Run SQL 13R2 (ROLLBACK test) first. Only then run SQL 14R2 (COMMIT apply).
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';

CREATE TEMP TABLE v33594c_map ON COMMIT DROP AS
SELECT *
FROM jsonb_to_recordset($map$[{"event_no":101,"event_code":"GS3-AT-001","school_id":"d3478fe9-992f-4fc1-8887-9e9c1c89d731","primary_entry_id":"0cdff427-9d87-4825-8e78-b3db921e29af","reserve_entry_id":"dc482bc1-ae0d-42e2-aee6-4e5d1c9d2e49","primary_athlete_id":"d4883b0a-25ff-4a9e-adfc-eed667ae6186","reserve_athlete_id":"f4933b2f-a515-4b57-a55b-fa9e3061fc68","primary_name":"เด็กชายสวนัฐกร ตันกุล","reserve_name":"นายณัฏฐ์ ขอกลาง"},{"event_no":103,"event_code":"GS3-AT-003","school_id":"d3478fe9-992f-4fc1-8887-9e9c1c89d731","primary_entry_id":"fa9a975a-2dcc-4005-83b1-ad7666a72955","reserve_entry_id":"70faedcc-b65d-4e4d-9ee4-f3475066c4af","primary_athlete_id":"345ac877-4357-4814-8c48-39227f5b1c5b","reserve_athlete_id":"5b9b19e2-3612-4fcc-a97a-cc46285a9e30","primary_name":"เด็กหญิงวิภารัตน์ บุญมา","reserve_name":"นางสาวณภัทรฆรินทร์ วุฒิ"},{"event_no":104,"event_code":"GS3-AT-004","school_id":"d3478fe9-992f-4fc1-8887-9e9c1c89d731","primary_entry_id":"1b169a6f-8732-4e9d-b6db-7e0d5b6008ea","reserve_entry_id":"87870106-c9a2-491b-ac70-adb7ea4eec54","primary_athlete_id":"dc0412a4-3edd-48f0-8cfc-44b36684c6e4","reserve_athlete_id":"2853a87c-acce-40f5-9ddb-d7e0da68b845","primary_name":"เด็กชายนภมณฑล ใจยะสุข","reserve_name":"เด็กชายธนวัฒน์ อ้อยบำรุง"},{"event_no":106,"event_code":"GS3-AT-006","school_id":"d3478fe9-992f-4fc1-8887-9e9c1c89d731","primary_entry_id":"796676d4-b770-403a-beae-37daeef41c88","reserve_entry_id":"bdad833d-957c-4af6-a4f1-e75ba66a1d4b","primary_athlete_id":"60993632-13a3-4bbc-9794-5d3918bcdf61","reserve_athlete_id":"557896f7-3a25-40d5-bb9d-d1283b6c59ac","primary_name":"นายธณวรรธน์ แสนสุข","reserve_name":"นายวรภัทร ดวงแก้ว"},{"event_no":109,"event_code":"GS3-AT-009","school_id":"d3478fe9-992f-4fc1-8887-9e9c1c89d731","primary_entry_id":"a2b7dac5-7ba1-4509-8b96-6fa4cddcfe5d","reserve_entry_id":"db748feb-169c-4477-8c8f-810ebf2de0da","primary_athlete_id":"99620c7d-0303-4a48-9e11-ea05b1db2f94","reserve_athlete_id":"873a0a6b-3fc5-418d-8fc3-0d988d1a97b4","primary_name":"เด็กชายปราการ อุประ","reserve_name":"เด็กชายสุรกิตติ์ นำไพศาล"},{"event_no":121,"event_code":"GS3-AT-021","school_id":"d3478fe9-992f-4fc1-8887-9e9c1c89d731","primary_entry_id":"539a0abc-9a13-4df2-9cc3-0a2733b0972a","reserve_entry_id":"92aafa7c-64ad-4bf3-aadf-bd08a9ec0470","primary_athlete_id":"2423a29f-d31b-47f0-b4b5-62973aba112c","reserve_athlete_id":"ca734180-eabd-480a-a452-aa714cce5ab0","primary_name":"เด็กชายปวริศ สุภาวดี","reserve_name":"เด็กชายนภมณฑล ใจยะสุข"},{"event_no":212,"event_code":"GS3-AT-037","school_id":"d3478fe9-992f-4fc1-8887-9e9c1c89d731","primary_entry_id":"53510409-31db-4723-a9a9-429d2f763c67","reserve_entry_id":"9aa0ef7c-c9a2-4276-a61e-bdcadfc70415","primary_athlete_id":"278c5c11-e11b-4a4f-b353-d0eaebe0d264","reserve_athlete_id":"7ec97b20-f046-404d-ac3a-80402945e91f","primary_name":"เด็กชายปราการ อุประ","reserve_name":"เด็กชายสุรกิตติ์ นำไพศาล"},{"event_no":213,"event_code":"GS3-AT-038","school_id":"d3478fe9-992f-4fc1-8887-9e9c1c89d731","primary_entry_id":"f31848c6-b760-4c81-a01f-a1575700cbc1","reserve_entry_id":"6c896c92-5c6f-414c-8cb8-6d70a9ec2fa3","primary_athlete_id":"e1e48ce2-5f3c-4bb8-bafb-8b8c77efc95c","reserve_athlete_id":"c9348fd9-031e-43a1-a9b0-e2a01335d690","primary_name":"นางสาวสุพัชญา ดวงตา","reserve_name":"นางสาวณภัทรฆรินทร์ วุฒิ"}]$map$::jsonb)
AS x(
 event_no integer,
 event_code text,
 school_id uuid,
 primary_entry_id uuid,
 reserve_entry_id uuid,
 primary_athlete_id uuid,
 reserve_athlete_id uuid,
 primary_name text,
 reserve_name text
);

-- Freeze only for the duration of this transaction; never disable triggers.
DO $locks$
DECLARE c uuid; v uuid;
BEGIN
 IF current_user NOT IN ('postgres','supabase_admin') THEN RAISE EXCEPTION 'STOP: use admin SQL Editor'; END IF;
 SELECT id INTO STRICT c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 FOR v IN SELECT e.id FROM public.sports_events e JOIN pg_temp.v33594c_map m ON m.event_code=e.event_code WHERE e.competition_id=c ORDER BY e.id LOOP
   PERFORM 1 FROM public.sports_events WHERE id=v FOR UPDATE;
   PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v::text),94723);
 END LOOP;
END $locks$;
LOCK TABLE public.sports_entries, public.sports_athletes, public.sports_schedule_sessions, public.sports_ath_rounds, public.sports_ath_people, public.sports_ath_field_attempts_v1 IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE merge_rounds ON COMMIT DROP AS
SELECT r.session_id,r.event_id,r.roster_ready,r.state,m.event_no,m.primary_entry_id,m.reserve_entry_id
FROM public.sports_ath_rounds r JOIN public.sports_events e ON e.id=r.event_id
JOIN public.sports_competitions c ON c.id=e.competition_id AND c.slug='phayao-secondary-group-sports-2569'
JOIN pg_temp.v33594c_map m ON m.event_code=e.event_code;
CREATE TEMP TABLE merge_people_before ON COMMIT DROP AS
SELECT p.*,m.event_no,m.primary_entry_id,m.reserve_entry_id
FROM public.sports_ath_people p JOIN pg_temp.merge_rounds m ON m.session_id=p.session_id
WHERE p.entry_id IN (m.primary_entry_id,m.reserve_entry_id);
DO $round_gate$
DECLARE fk_rec record; ref_found boolean;
BEGIN
 IF (SELECT count(*) FROM pg_temp.merge_rounds)<>10 THEN RAISE EXCEPTION 'STOP: expected ten rounds for eight events'; END IF;
 IF EXISTS(SELECT 1 FROM pg_temp.merge_rounds WHERE state IS DISTINCT FROM 'waiting') THEN RAISE EXCEPTION 'STOP: close unused call-room first (101 or other active round)'; END IF;
 IF EXISTS(SELECT 1 FROM public.sports_ath_people p JOIN pg_temp.merge_rounds m ON m.session_id=p.session_id
  WHERE p.attendance IS DISTINCT FROM 'pending' OR p.checked_at IS NOT NULL OR p.checked_by IS NOT NULL OR p.received_at IS NOT NULL OR p.received_by IS NOT NULL OR p.result_status IS NOT NULL OR p.mark IS NOT NULL OR p.qualified IS DISTINCT FROM false OR p.heat IS NOT NULL OR p.lane IS NOT NULL OR coalesce(p.result_note,'')<>'')
 OR EXISTS(SELECT 1 FROM public.sports_ath_field_attempts_v1 fa JOIN public.sports_ath_people p ON p.id=fa.person_id JOIN pg_temp.merge_rounds m ON m.session_id=p.session_id)
 THEN RAISE EXCEPTION 'STOP: actual attendance, allocation, notes or results exist'; END IF;
 IF EXISTS(SELECT 1 FROM public.sports_event_results p JOIN pg_temp.merge_rounds m ON p.event_id=m.event_id) THEN RAISE EXCEPTION 'STOP: existing central event results'; END IF;
 IF EXISTS(SELECT 1 FROM pg_temp.merge_people_before p WHERE p.roster IS DISTINCT FROM public.sports_ath_session_roster_v1(p.session_id,p.entry_id) OR jsonb_array_length(p.roster) IS DISTINCT FROM 1) THEN RAISE EXCEPTION 'STOP: existing snapshot differs from live roster'; END IF;
 IF EXISTS(SELECT 1 FROM pg_temp.merge_people_before p JOIN pg_temp.merge_rounds m ON m.session_id=p.session_id WHERE NOT m.roster_ready) THEN RAISE EXCEPTION 'STOP: snapshots exist in unprepared round'; END IF;
 -- Do not delete an unused snapshot if another table references its ID.
 FOR fk_rec IN SELECT c.conrelid::regclass AS tbl,c.conkey,c.confkey,c.conname,
  (SELECT a.attname FROM pg_attribute a WHERE a.attrelid=c.conrelid AND a.attnum=c.conkey[1]) AS col
  FROM pg_constraint c WHERE c.contype='f' AND c.confrelid='public.sports_ath_people'::regclass LOOP
   IF NOT EXISTS(SELECT 1 FROM pg_temp.merge_people_before WHERE entry_id=reserve_entry_id) THEN CONTINUE; END IF;
   IF cardinality(fk_rec.conkey)<>1 OR cardinality(fk_rec.confkey)<>1 OR fk_rec.confkey[1] IS DISTINCT FROM (SELECT attnum FROM pg_attribute WHERE attrelid='public.sports_ath_people'::regclass AND attname='id') THEN
     RAISE EXCEPTION 'STOP: unsupported snapshot reference %',fk_rec.conname;
   END IF;
   EXECUTE format('SELECT EXISTS(SELECT 1 FROM %s z JOIN pg_temp.merge_people_before p ON z.%I=p.id WHERE p.entry_id=p.reserve_entry_id)',fk_rec.tbl,fk_rec.col) INTO ref_found;
   IF ref_found THEN RAISE EXCEPTION 'STOP: snapshot referenced by %',fk_rec.conname; END IF;
 END LOOP;
END $round_gate$;

DO $preflight$
DECLARE
 comp uuid;
 x record;
 ev uuid;
 sid uuid;
 round_state text;
 roster_ready boolean;
 n integer;
 has_refs boolean;
BEGIN
 SELECT id INTO STRICT comp
 FROM public.sports_competitions
 WHERE slug='phayao-secondary-group-sports-2569';

 IF (SELECT count(*) FROM pg_temp.v33594c_map) <> 8 THEN
   RAISE EXCEPTION 'STOP: expected exactly 8 booklet-confirmed pairs';
 END IF;

 IF to_regprocedure('public.sports_ath_roster(uuid)') IS NULL
    OR to_regprocedure('public.sports_ath_primary_v1(jsonb)') IS NULL
    OR to_regprocedure('public.sports_ath_session_roster_v1(uuid,uuid)') IS NULL
 THEN
   RAISE EXCEPTION 'STOP: required individual/reserve athletics functions are missing';
 END IF;

 FOR x IN SELECT * FROM pg_temp.v33594c_map ORDER BY event_no LOOP
   SELECT id INTO STRICT ev
   FROM public.sports_events
   WHERE competition_id=comp AND event_code=x.event_code;

   SELECT count(*) INTO n
   FROM public.sports_entries e
   WHERE e.id IN (x.primary_entry_id,x.reserve_entry_id)
     AND e.competition_id=comp
     AND e.event_id=ev
     AND e.school_id=x.school_id
     AND e.status='approved';

   IF n <> 2 THEN
     RAISE EXCEPTION 'STOP: event % must have exactly the two expected approved entries; found %',x.event_no,n;
   END IF;

   IF (SELECT count(*) FROM public.sports_athletes WHERE entry_id=x.primary_entry_id) <> 1
      OR NOT EXISTS (
        SELECT 1 FROM public.sports_athletes
        WHERE id=x.primary_athlete_id
          AND entry_id=x.primary_entry_id
          AND full_name=x.primary_name
          AND roster_position=1
      )
   THEN
     RAISE EXCEPTION 'STOP: primary athlete/entry mismatch at event %',x.event_no;
   END IF;

   IF (SELECT count(*) FROM public.sports_athletes WHERE entry_id=x.reserve_entry_id) <> 1
      OR NOT EXISTS (
        SELECT 1 FROM public.sports_athletes
        WHERE id=x.reserve_athlete_id
          AND entry_id=x.reserve_entry_id
          AND full_name=x.reserve_name
          AND roster_position=1
      )
   THEN
     RAISE EXCEPTION 'STOP: reserve athlete/entry mismatch at event %',x.event_no;
   END IF;

   SELECT ss.id,r.state,r.roster_ready
   INTO STRICT sid,round_state,roster_ready
   FROM public.sports_schedule_sessions ss
   JOIN public.sports_ath_rounds r
     ON r.session_id=ss.id AND r.event_id=ss.event_id
   WHERE ss.competition_id=comp
     AND ss.event_id=ev
     AND ss.session_number::text=x.event_no::text;

   IF round_state IS DISTINCT FROM 'waiting' THEN
     RAISE EXCEPTION 'STOP: event % has an active call-room round',x.event_no;
   END IF;
   IF (SELECT count(*) FROM public.sports_entries e WHERE e.competition_id=comp AND e.event_id=ev AND e.school_id=x.school_id AND e.status IN ('approved','submitted'))<>2 THEN
     RAISE EXCEPTION 'STOP: additional approved/submitted entry exists at %',x.event_no;
   END IF;

   IF EXISTS(SELECT 1 FROM pg_temp.merge_people_before p WHERE p.event_no=x.event_no AND p.roster->0->>'id' IS DISTINCT FROM (CASE WHEN p.entry_id=x.primary_entry_id THEN x.primary_athlete_id ELSE x.reserve_athlete_id END)::text) THEN
     RAISE EXCEPTION 'STOP: snapshot identity changed at %',x.event_no;
   END IF;
   IF public.sports_award_is_published(ev) IS DISTINCT FROM false THEN
     RAISE EXCEPTION 'STOP: event % has published awards',x.event_no;
   END IF;

   IF to_regclass('public.sports_certificate_placements') IS NOT NULL THEN
     EXECUTE 'SELECT EXISTS(SELECT 1 FROM public.sports_certificate_placements WHERE entry_id = ANY($1))'
       INTO has_refs USING ARRAY[x.primary_entry_id,x.reserve_entry_id];
     IF has_refs THEN
       RAISE EXCEPTION 'STOP: event % has certificate placements',x.event_no;
     END IF;
   END IF;

   IF to_regclass('public.sports_certificates_issued') IS NOT NULL THEN
     EXECUTE 'SELECT EXISTS(SELECT 1 FROM public.sports_certificates_issued WHERE entry_id = ANY($1))'
       INTO has_refs USING ARRAY[x.primary_entry_id,x.reserve_entry_id];
     IF has_refs THEN
       RAISE EXCEPTION 'STOP: event % has issued certificates',x.event_no;
     END IF;
   END IF;
 END LOOP;
END
$preflight$;

CREATE TABLE IF NOT EXISTS public.sports_ath_reserve_merge_audit_v33594c (
 batch_id text NOT NULL,
 event_no integer NOT NULL,
 event_code text NOT NULL,
 session_id uuid NOT NULL,
 school_id uuid NOT NULL,
 primary_entry_id uuid NOT NULL,
 reserve_entry_id uuid NOT NULL,
 primary_athlete_id uuid NOT NULL,
 reserve_athlete_id uuid NOT NULL,
 primary_entry_before jsonb NOT NULL,
 reserve_entry_before jsonb NOT NULL,
 primary_athlete_before jsonb NOT NULL,
 reserve_athlete_before jsonb NOT NULL,
 applied_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 applied_by uuid,
 PRIMARY KEY(batch_id,event_no)
);
ALTER TABLE public.sports_ath_reserve_merge_audit_v33594c ADD COLUMN IF NOT EXISTS people_before jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.sports_ath_reserve_merge_audit_v33594c ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sports_ath_reserve_merge_audit_v33594c FROM PUBLIC,anon,authenticated;

DO $backup$
DECLARE
 x record;
 comp uuid;
 ev uuid;
 sid uuid;
BEGIN
 SELECT id INTO STRICT comp FROM public.sports_competitions
 WHERE slug='phayao-secondary-group-sports-2569';

 IF EXISTS (
   SELECT 1 FROM public.sports_ath_reserve_merge_audit_v33594c
   WHERE batch_id='v33.59.4c-booklet-reserves'
 ) THEN
   RAISE EXCEPTION 'STOP: v33.59.4c merge batch already exists; do not run twice';
 END IF;

 FOR x IN SELECT * FROM pg_temp.v33594c_map ORDER BY event_no LOOP
   SELECT id INTO STRICT ev FROM public.sports_events
   WHERE competition_id=comp AND event_code=x.event_code;
   SELECT ss.id INTO STRICT sid
   FROM public.sports_schedule_sessions ss
   WHERE ss.competition_id=comp AND ss.event_id=ev
     AND ss.session_number::text=x.event_no::text;

   INSERT INTO public.sports_ath_reserve_merge_audit_v33594c(
     batch_id,event_no,event_code,session_id,school_id,
     primary_entry_id,reserve_entry_id,primary_athlete_id,reserve_athlete_id,
     primary_entry_before,reserve_entry_before,
     primary_athlete_before,reserve_athlete_before,people_before,applied_by
   )
   SELECT
     'v33.59.4c-booklet-reserves',x.event_no,x.event_code,sid,x.school_id,
     x.primary_entry_id,x.reserve_entry_id,x.primary_athlete_id,x.reserve_athlete_id,
     to_jsonb(pe),to_jsonb(re),to_jsonb(pa),to_jsonb(ra),
     (SELECT coalesce(jsonb_agg(to_jsonb(p) - ARRAY['event_no','primary_entry_id','reserve_entry_id'] ORDER BY p.session_id,p.id),'[]'::jsonb) FROM pg_temp.merge_people_before p WHERE p.event_no=x.event_no),auth.uid()
   FROM public.sports_entries pe
   JOIN public.sports_entries re ON re.id=x.reserve_entry_id
   JOIN public.sports_athletes pa ON pa.id=x.primary_athlete_id
   JOIN public.sports_athletes ra ON ra.id=x.reserve_athlete_id
   WHERE pe.id=x.primary_entry_id;
 END LOOP;
END
$backup$;

-- Move the reserve athlete row into the primary entry as roster_position=2.
-- Keep every athlete row and every entry row; mark only the emptied reserve entry withdrawn.
UPDATE public.sports_athletes a
SET entry_id=m.primary_entry_id,
    roster_position=2
FROM pg_temp.v33594c_map m
WHERE a.id=m.reserve_athlete_id
  AND a.entry_id=m.reserve_entry_id
  AND a.roster_position=1;

UPDATE public.sports_entries e
SET status='withdrawn',
    updated_at=clock_timestamp()
FROM pg_temp.v33594c_map m
WHERE e.id=m.reserve_entry_id
  AND e.status='approved';

-- Keep primary snapshot ID; if missing in a prepared round, materialize it.
-- No other entrant, round, schedule or result is changed.
INSERT INTO public.sports_ath_people(session_id,entry_id,roster)
SELECT m.session_id,m.primary_entry_id,public.sports_ath_session_roster_v1(m.session_id,m.primary_entry_id)
FROM pg_temp.merge_rounds m
WHERE m.roster_ready AND NOT EXISTS(SELECT 1 FROM public.sports_ath_people p WHERE p.session_id=m.session_id AND p.entry_id=m.primary_entry_id)
  AND jsonb_array_length(public.sports_ath_session_roster_v1(m.session_id,m.primary_entry_id))=1;
-- Only the reserve's redundant, unprocessed snapshot is removed, after durable
-- full before-image backup. Actual athlete and entry rows are never deleted.
DELETE FROM public.sports_ath_people p USING pg_temp.merge_people_before b
WHERE p.id=b.id AND b.entry_id=b.reserve_entry_id;
DO $snap_verify$
BEGIN
 IF EXISTS(SELECT 1 FROM public.sports_ath_people p JOIN pg_temp.merge_rounds m ON m.session_id=p.session_id WHERE p.entry_id=m.reserve_entry_id) THEN RAISE EXCEPTION 'STOP: redundant reserve snapshot remains'; END IF;
 IF EXISTS(SELECT 1 FROM pg_temp.merge_rounds m WHERE m.roster_ready AND NOT EXISTS(SELECT 1 FROM public.sports_ath_people p WHERE p.session_id=m.session_id AND p.entry_id=m.primary_entry_id AND p.roster=public.sports_ath_session_roster_v1(p.session_id,p.entry_id) AND jsonb_array_length(p.roster)=1)) THEN RAISE EXCEPTION 'STOP: prepared primary snapshot missing or changed'; END IF;
 IF EXISTS(SELECT 1 FROM pg_temp.merge_people_before b WHERE b.entry_id=b.primary_entry_id AND NOT EXISTS(SELECT 1 FROM public.sports_ath_people p WHERE p.id=b.id AND p.roster=b.roster AND p.session_id=b.session_id AND p.entry_id=b.entry_id)) THEN RAISE EXCEPTION 'STOP: original primary snapshot changed'; END IF;
END $snap_verify$;

INSERT INTO public.sports_ath_audit(session_id,actor,action,detail)
SELECT ss.id,auth.uid(),'booklet_actual_reserve_merge_594c',
       jsonb_build_object(
         'event_no',m.event_no,
         'event_code',m.event_code,
         'primary_entry_id',m.primary_entry_id,
         'reserve_entry_id',m.reserve_entry_id,
         'primary_athlete_id',m.primary_athlete_id,
         'reserve_athlete_id',m.reserve_athlete_id,
         'source','official 93-page athletics booklet',
         'rule','one primary competitor plus one reserve in one entry'
       )
FROM pg_temp.v33594c_map m
JOIN public.sports_events ev
  ON ev.event_code=m.event_code
JOIN public.sports_competitions c
  ON c.id=ev.competition_id AND c.slug='phayao-secondary-group-sports-2569'
JOIN public.sports_schedule_sessions ss
  ON ss.competition_id=c.id AND ss.event_id=ev.id
 AND ss.session_number::text=m.event_no::text;

DO $verify$
DECLARE
 x record;
 comp uuid;
 ev uuid;
 sid uuid;
 raw_roster jsonb;
 main_roster jsonb;
 active_roster jsonb;
BEGIN
 SELECT id INTO STRICT comp FROM public.sports_competitions
 WHERE slug='phayao-secondary-group-sports-2569';

 FOR x IN SELECT * FROM pg_temp.v33594c_map ORDER BY event_no LOOP
   SELECT id INTO STRICT ev FROM public.sports_events
   WHERE competition_id=comp AND event_code=x.event_code;
   SELECT ss.id INTO STRICT sid FROM public.sports_schedule_sessions ss
   WHERE ss.competition_id=comp AND ss.event_id=ev
     AND ss.session_number::text=x.event_no::text;

   raw_roster:=public.sports_ath_roster(x.primary_entry_id);
   main_roster:=public.sports_ath_primary_v1(raw_roster);
   active_roster:=public.sports_ath_session_roster_v1(sid,x.primary_entry_id);

   IF jsonb_array_length(raw_roster) IS DISTINCT FROM 2
      OR raw_roster->0->>'id' IS DISTINCT FROM x.primary_athlete_id::text
      OR raw_roster->1->>'id' IS DISTINCT FROM x.reserve_athlete_id::text
      OR jsonb_array_length(main_roster) IS DISTINCT FROM 1
      OR main_roster->0->>'id' IS DISTINCT FROM x.primary_athlete_id::text
      OR jsonb_array_length(active_roster) IS DISTINCT FROM 1
      OR active_roster->0->>'id' IS DISTINCT FROM x.primary_athlete_id::text
      OR NOT EXISTS(SELECT 1 FROM public.sports_entries WHERE id=x.reserve_entry_id AND status='withdrawn')
   THEN
     RAISE EXCEPTION 'STOP: actual/reserve verification failed for event %',x.event_no;
   END IF;
 END LOOP;
END
$verify$;

SELECT m.event_no,m.event_code,
       'MERGED_ONE_ENTRY_PRIMARY_PLUS_RESERVE' AS outcome,
       public.sports_ath_roster(m.primary_entry_id) AS complete_roster,
       public.sports_ath_session_roster_v1(ss.id,m.primary_entry_id) AS active_competitor,
       re.status AS retained_reserve_entry_status,
       (SELECT count(*) FROM pg_temp.merge_people_before p WHERE p.event_no=m.event_no AND p.entry_id=m.reserve_entry_id) AS archived_unused_reserve_snapshots
FROM pg_temp.v33594c_map m
JOIN public.sports_events ev ON ev.event_code=m.event_code
JOIN public.sports_competitions c ON c.id=ev.competition_id
JOIN public.sports_schedule_sessions ss
  ON ss.competition_id=c.id AND ss.event_id=ev.id
 AND ss.session_number::text=m.event_no::text
JOIN public.sports_entries re ON re.id=m.reserve_entry_id
ORDER BY m.event_no;

-- SQL 13R2 ends with ROLLBACK. SQL 14R2 is the same transaction with COMMIT.
ROLLBACK;
