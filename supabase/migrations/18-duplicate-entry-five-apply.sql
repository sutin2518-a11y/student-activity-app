-- v33.59.4c.4 / SQL 18: APPLY five confirmed duplicate-entry pairs.
-- Source: SQL 16 export, 8 Dec 2026. Names match after prefix/space normalization.
-- Run only after both schools or authorized registration officials confirm the five duplicate pairs.
-- Set confirmed_by_registration_official to true only after confirmation.
-- Durable restricted before-images are saved before changing status.
-- Excludes 108, 201, 233. No athlete or entry deletion; no lane assignment.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';
DO $confirmation$
DECLARE confirmed_by_registration_official boolean := false;
BEGIN
 IF NOT confirmed_by_registration_official THEN
  RAISE EXCEPTION 'STOP: confirm all five duplicate pairs with the responsible registration officials before applying SQL 18';
 END IF;
END $confirmation$;
CREATE TEMP TABLE dup17 ON COMMIT DROP AS
SELECT * FROM jsonb_to_recordset($map$[{"event_no": 109, "event_code": "GS3-AT-009", "event_id": "1a877bfe-c16e-4d5a-8e3f-e48b4e4e2116", "school_id": "5525ecd2-1ea1-4a71-81d0-7f0c12203460", "keep_entry": "c65e69ea-469f-4824-9754-72664232d622", "withdraw_entry": "e514bcfe-f75b-4d99-b8d6-6b9e327eb4f0", "keep_athlete": "2ffb053b-dfe5-4a11-91fd-7fad471bc539", "withdraw_athlete": "30756d47-2aad-4307-a7ea-61750379cc69", "keep_name": "เด็กชายธนธัส ถนัดเลื่อย", "withdraw_name": "ธนธัส ถนัดเลื่อย", "keep_has_code": false, "withdraw_has_code": false, "rounds": ["109"]}, {"event_no": 203, "event_code": "GS3-AT-028", "event_id": "011f8c5d-45e2-486b-90bc-103717529445", "school_id": "5525ecd2-1ea1-4a71-81d0-7f0c12203460", "keep_entry": "23a0159d-f301-4112-a91e-51efc95eb5d4", "withdraw_entry": "459c3cd9-942d-405b-9f85-1eafa11f07b7", "keep_athlete": "e7fb1aec-355d-4684-9460-63d75a1b5e9b", "withdraw_athlete": "d1cfaf27-97fd-4f98-9f0b-3ddb4c4a7081", "keep_name": "เด็กชายธนกฤต ทิพสร", "withdraw_name": "ธนกฤต ทิพสร", "keep_has_code": false, "withdraw_has_code": false, "rounds": ["203", "218"]}, {"event_no": 205, "event_code": "GS3-AT-030", "event_id": "e5b561ad-ea5c-41e7-8323-f07f82f0da1e", "school_id": "5525ecd2-1ea1-4a71-81d0-7f0c12203460", "keep_entry": "b6b8feb6-ff62-441e-883f-cc283889a8da", "withdraw_entry": "8632caa0-e764-48d6-a820-33f4ad16eb85", "keep_athlete": "502d685c-b34e-4eb2-acde-e0e3f05b938a", "withdraw_athlete": "e3f1b7eb-fda4-4722-9c6d-b6c14b8ff5ec", "keep_name": "เด็กชายสิริชัย ไก่งาม", "withdraw_name": "สิริชัย ไก่งาม", "keep_has_code": false, "withdraw_has_code": false, "rounds": ["205", "222"]}, {"event_no": 212, "event_code": "GS3-AT-037", "event_id": "3e10020a-c38a-4a18-9592-236b0516023c", "school_id": "5525ecd2-1ea1-4a71-81d0-7f0c12203460", "keep_entry": "5ef10122-9d8f-4ecb-8000-ea0e31cabf1d", "withdraw_entry": "4f1cb3e0-9867-4231-9dfd-c0f0cc520b01", "keep_athlete": "342456f5-9a6e-46bd-befd-71280271ee2c", "withdraw_athlete": "658ea320-93ea-46b3-9bd0-c57940b89f98", "keep_name": "เด็กชายธนธัส ถนัดเลื่อย", "withdraw_name": "ธนธัส ถนัดเลื่อย", "keep_has_code": false, "withdraw_has_code": false, "rounds": ["212", "304"]}, {"event_no": 214, "event_code": "GS3-AT-039", "event_id": "61c73f7d-dcfc-4620-87fa-49d61500f6dd", "school_id": "1526207c-0b02-4c6f-9d23-91d528cb423c", "keep_entry": "c51923fe-09af-4e08-bc62-4286a6a8f275", "withdraw_entry": "1ed4e9c1-5005-4ee7-83f9-7233d126d384", "keep_athlete": "466b078c-f3ad-430e-a64d-f027f6388a7d", "withdraw_athlete": "f3a88060-5c33-406b-985e-57ad36b8f346", "keep_name": "เด็กชายไตรรัตน์ บัวอิ่น", "withdraw_name": "เด็กชายไตรรัตน์ บัวอิ่น", "keep_has_code": true, "withdraw_has_code": false, "rounds": ["214", "306"]}]$map$::jsonb) AS m(
 event_no integer,event_code text,event_id uuid,school_id uuid,
 keep_entry uuid,withdraw_entry uuid,keep_athlete uuid,withdraw_athlete uuid,
 keep_name text,withdraw_name text,keep_has_code boolean,withdraw_has_code boolean,rounds text[]);
DO $lock$
DECLARE v uuid;
BEGIN
 IF current_user NOT IN ('postgres','supabase_admin') THEN RAISE EXCEPTION 'STOP: admin SQL Editor required'; END IF;
 FOR v IN SELECT event_id FROM pg_temp.dup17 ORDER BY event_id LOOP
  PERFORM 1 FROM public.sports_events WHERE id=v FOR UPDATE;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v::text),94723);
 END LOOP;
END $lock$;
LOCK TABLE public.sports_entries, public.sports_athletes, public.sports_schedule_sessions,
 public.sports_ath_rounds, public.sports_ath_people, public.sports_ath_field_attempts_v1,
 public.sports_event_results, public.sports_ath_person_roster_links_v1 IN SHARE ROW EXCLUSIVE MODE;
DO $gate$
DECLARE x record; comp uuid; actual_rounds text[]; refs boolean;
BEGIN
 SELECT id INTO STRICT comp FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 IF (SELECT count(*) FROM pg_temp.dup17)<>5 THEN RAISE EXCEPTION 'STOP: expected five pairs'; END IF;
 FOR x IN SELECT * FROM pg_temp.dup17 ORDER BY event_no LOOP
  IF NOT EXISTS(SELECT 1 FROM public.sports_events e WHERE e.id=x.event_id AND e.competition_id=comp AND e.event_code=x.event_code) THEN RAISE EXCEPTION 'STOP: event mismatch %',x.event_no; END IF;
  IF (SELECT count(*) FROM public.sports_entries e WHERE e.competition_id=comp AND e.event_id=x.event_id AND e.school_id=x.school_id AND e.status IN ('approved','submitted'))<>2 OR
     (SELECT count(*) FROM public.sports_entries e WHERE e.id IN (x.keep_entry,x.withdraw_entry) AND e.competition_id=comp AND e.event_id=x.event_id AND e.school_id=x.school_id AND e.status='approved')<>2 THEN RAISE EXCEPTION 'STOP: entries changed %',x.event_no; END IF;
  IF (SELECT count(*) FROM public.sports_athletes a WHERE a.entry_id IN (x.keep_entry,x.withdraw_entry))<>2 OR
    NOT EXISTS(SELECT 1 FROM public.sports_athletes a WHERE a.id=x.keep_athlete AND a.entry_id=x.keep_entry AND a.full_name=x.keep_name AND a.roster_position=1 AND (NULLIF(btrim(a.student_code),'') IS NOT NULL)=x.keep_has_code) OR
    NOT EXISTS(SELECT 1 FROM public.sports_athletes a WHERE a.id=x.withdraw_athlete AND a.entry_id=x.withdraw_entry AND a.full_name=x.withdraw_name AND a.roster_position=1 AND (NULLIF(btrim(a.student_code),'') IS NOT NULL)=x.withdraw_has_code) THEN RAISE EXCEPTION 'STOP: athlete identity or roster changed %',x.event_no; END IF;
  IF regexp_replace(regexp_replace(btrim(x.keep_name),'^(เด็กชาย|เด็กหญิง|นาย|นางสาว)[[:space:]]*','','i'),'[[:space:]]+','','g') IS DISTINCT FROM regexp_replace(regexp_replace(btrim(x.withdraw_name),'^(เด็กชาย|เด็กหญิง|นาย|นางสาว)[[:space:]]*','','i'),'[[:space:]]+','','g') THEN RAISE EXCEPTION 'STOP: names do not match %',x.event_no; END IF;
  IF EXISTS(SELECT 1 FROM public.sports_ath_person_roster_links_v1 l WHERE l.athlete_id IN (x.keep_athlete,x.withdraw_athlete)) THEN RAISE EXCEPTION 'STOP: identity links changed %',x.event_no; END IF;
  SELECT array_agg(ss.session_number::text ORDER BY ss.session_number::text) INTO actual_rounds FROM public.sports_ath_rounds r JOIN public.sports_schedule_sessions ss ON ss.id=r.session_id WHERE r.event_id=x.event_id AND ss.competition_id=comp;
  IF actual_rounds IS DISTINCT FROM x.rounds OR EXISTS(SELECT 1 FROM public.sports_ath_rounds r WHERE r.event_id=x.event_id AND (r.state IS DISTINCT FROM 'waiting' OR r.roster_ready IS DISTINCT FROM false)) THEN RAISE EXCEPTION 'STOP: round changed %',x.event_no; END IF;
  IF EXISTS(SELECT 1 FROM public.sports_ath_people p WHERE p.entry_id IN (x.keep_entry,x.withdraw_entry)) OR EXISTS(SELECT 1 FROM public.sports_ath_people p JOIN public.sports_ath_rounds r ON r.session_id=p.session_id WHERE r.event_id=x.event_id AND (p.attendance IS DISTINCT FROM 'pending' OR p.checked_at IS NOT NULL OR p.received_at IS NOT NULL OR p.result_status IS NOT NULL OR p.mark IS NOT NULL OR p.qualified IS DISTINCT FROM false OR p.heat IS NOT NULL OR p.lane IS NOT NULL)) OR EXISTS(SELECT 1 FROM public.sports_ath_field_attempts_v1 fa JOIN public.sports_ath_people p ON p.id=fa.person_id JOIN public.sports_ath_rounds r ON r.session_id=p.session_id WHERE r.event_id=x.event_id) OR EXISTS(SELECT 1 FROM public.sports_event_results er WHERE er.event_id=x.event_id) OR public.sports_award_is_published(x.event_id) IS DISTINCT FROM false THEN RAISE EXCEPTION 'STOP: snapshots, competition activity or awards exist %',x.event_no; END IF;
  IF to_regclass('public.sports_certificate_placements') IS NOT NULL THEN
   EXECUTE 'SELECT EXISTS(SELECT 1 FROM public.sports_certificate_placements WHERE entry_id=ANY($1))' INTO refs USING ARRAY[x.keep_entry,x.withdraw_entry];
   IF refs THEN RAISE EXCEPTION 'STOP: certificate placement exists %',x.event_no; END IF;
  END IF;
  IF to_regclass('public.sports_certificates_issued') IS NOT NULL THEN
   EXECUTE 'SELECT EXISTS(SELECT 1 FROM public.sports_certificates_issued WHERE entry_id=ANY($1))' INTO refs USING ARRAY[x.keep_entry,x.withdraw_entry];
   IF refs THEN RAISE EXCEPTION 'STOP: issued certificate exists %',x.event_no; END IF;
  END IF;
 END LOOP;
END $gate$;
-- Durable administrator-only backup of both entry rows, before the status update.
CREATE TABLE IF NOT EXISTS public.sports_ath_duplicate_entry_audit_v33594c4 (
 batch_id text NOT NULL,
 event_no integer NOT NULL,
 event_id uuid NOT NULL,
 school_id uuid NOT NULL,
 keep_entry_id uuid NOT NULL,
 withdrawn_entry_id uuid NOT NULL,
 keep_athlete_id uuid NOT NULL,
 withdrawn_athlete_id uuid NOT NULL,
 keep_entry_before jsonb NOT NULL,
 withdrawn_entry_before jsonb NOT NULL,
 applied_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 applied_by uuid,
 PRIMARY KEY (batch_id,event_no)
);
ALTER TABLE public.sports_ath_duplicate_entry_audit_v33594c4 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sports_ath_duplicate_entry_audit_v33594c4 FROM PUBLIC, anon, authenticated;
INSERT INTO public.sports_ath_duplicate_entry_audit_v33594c4 (
 batch_id,event_no,event_id,school_id,keep_entry_id,withdrawn_entry_id,
 keep_athlete_id,withdrawn_athlete_id,keep_entry_before,withdrawn_entry_before,applied_by
)
SELECT 'v33.59.4c.4-duplicate-five',m.event_no,m.event_id,m.school_id,m.keep_entry,m.withdraw_entry,
 m.keep_athlete,m.withdraw_athlete,to_jsonb(ke),to_jsonb(we),auth.uid()
FROM pg_temp.dup17 m
JOIN public.sports_entries ke ON ke.id=m.keep_entry
JOIN public.sports_entries we ON we.id=m.withdraw_entry;
DO $audit_gate$
BEGIN
 IF (SELECT count(*) FROM public.sports_ath_duplicate_entry_audit_v33594c4 WHERE batch_id='v33.59.4c.4-duplicate-five') <> 5 THEN
  RAISE EXCEPTION 'STOP: expected exactly five durable audit records';
 END IF;
END $audit_gate$;
UPDATE public.sports_entries e SET status='withdrawn',updated_at=clock_timestamp() FROM pg_temp.dup17 m WHERE e.id=m.withdraw_entry AND e.status='approved';
DO $verify$
DECLARE x record;
BEGIN
 FOR x IN SELECT * FROM pg_temp.dup17 LOOP
  IF NOT EXISTS(SELECT 1 FROM public.sports_entries e WHERE e.id=x.keep_entry AND e.status='approved') OR NOT EXISTS(SELECT 1 FROM public.sports_entries e WHERE e.id=x.withdraw_entry AND e.status='withdrawn') OR (SELECT count(*) FROM public.sports_entries e WHERE e.event_id=x.event_id AND e.school_id=x.school_id AND e.status IN ('approved','submitted'))<>1 OR (SELECT count(*) FROM public.sports_athletes a WHERE a.entry_id IN (x.keep_entry,x.withdraw_entry))<>2 THEN RAISE EXCEPTION 'STOP: verification failed %',x.event_no; END IF;
 END LOOP;
END $verify$;
SELECT m.event_no,m.event_code,'APPLIED_ONE_ACTIVE_ENTRY' AS outcome,m.keep_name,ke.status AS keep_status,m.withdraw_name,we.status AS duplicate_status,
 (SELECT count(*) FROM public.sports_entries e WHERE e.event_id=m.event_id AND e.school_id=m.school_id AND e.status IN ('approved','submitted')) AS active_entries,
 (SELECT count(*) FROM public.sports_athletes a WHERE a.entry_id IN (m.keep_entry,m.withdraw_entry)) AS athlete_rows_preserved
FROM pg_temp.dup17 m JOIN public.sports_entries ke ON ke.id=m.keep_entry JOIN public.sports_entries we ON we.id=m.withdraw_entry ORDER BY m.event_no;
COMMIT;
