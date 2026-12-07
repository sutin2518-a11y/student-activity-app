-- v33.59.4b: official booklet provisional registration. SQL Editor only.
-- Remaining 5 relay registrations only; visible Word names verified for CKW; no hidden text. Previous 255 import verified.
-- No school roster overwrite, no fabricated prefixes/codes/coaches, no results or lanes.
-- DO NOT run on a production database without a backup and a successful rollback rehearsal.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';
CREATE TEMP TABLE booklet_594b_input ON COMMIT DROP AS
 SELECT * FROM jsonb_to_recordset($booklet$[{"event_id":"f261abcf-b626-4695-96da-0e2bcdad9e69","school_id":"9e8bad03-e506-4832-b535-2f0f52a67aad","event_code":"GS3-AT-020","school_name":"โรงเรียนจุนวิทยาคม","kind":"relay","names":["ศิวกร สุยะ","เจินเฉียง ยิป","พชรพล กิ่วไธสง","วิศวะ ยะรัตน์","กรวิชญ์ ศรพระขันธ์"]},{"event_id":"f261abcf-b626-4695-96da-0e2bcdad9e69","school_id":"82f8447e-40e1-4157-8678-5c2c0733ac3d","event_code":"GS3-AT-020","school_name":"โรงเรียนเชียงคำวิทยาคม","kind":"relay","names":["ฐิติโชติ แสงศรีจันทร์","ธราเทพ งามเลิง","วชิรวิทย์ โยธาดี","พัสกร หอมนาน","ภัทรวิน โกสลานนท์","รัชชานนท์ อิ่นคำ"]},{"event_id":"f261abcf-b626-4695-96da-0e2bcdad9e69","school_id":"1526207c-0b02-4c6f-9d23-91d528cb423c","event_code":"GS3-AT-020","school_name":"โรงเรียนปงพัฒนาวิทยาคม","kind":"relay","names":["กิตติกัญจน์ แก้วแสงทอง","ศุภชัย สุนันต๊ะ","กฤษกร ใจแน้น","วงศกร วงษ์จักษุ"]},{"event_id":"f261abcf-b626-4695-96da-0e2bcdad9e69","school_id":"485955cc-b542-4912-bdbe-57896c569f39","event_code":"GS3-AT-020","school_name":"โรงเรียนพญาลอวิทยาคม","kind":"relay","names":["พิชญุตม์ จันธิมา","ธีรภัทร บุญจันทร์","ธัญชนิต เลิศคำ","ตรัยคุณ อุดสืบ","สุภชีพ วันทาแท่น","รุ่งธนกิจ ดรุนพันธ์"]},{"event_id":"f261abcf-b626-4695-96da-0e2bcdad9e69","school_id":"197c9559-4012-4280-8fac-356ab2117c45","event_code":"GS3-AT-020","school_name":"โรงเรียนราชประชานุเคราะห์ 24","kind":"relay","names":["กิตติธร พิเชษฐ์เกียรติสกุล","กิตติทัช พิเชษฐเกียรติสกุล","นันทวัฒน์ ศรีสมบัติ","นันทชัย ศรีสมบัติ"]}]$booklet$::jsonb)
 AS x(event_id uuid,school_id uuid,event_code text,school_name text,kind text,names jsonb);
CREATE TEMP TABLE booklet_594b_receipt(event_code text,school_name text,entry_id uuid,outcome text,athlete_count int) ON COMMIT DROP;
DO $import$
DECLARE c uuid; x record; en uuid; v_event public.sports_events%ROWTYPE; n int; school_label text; v_kind text; names_now jsonb; old_count int; v uuid; actor uuid:=auth.uid();
BEGIN
 SELECT id INTO STRICT c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 IF current_user NOT IN ('postgres','supabase_admin') AND (actor IS NULL OR public.sports_stage3_admin(c) IS DISTINCT FROM true) THEN RAISE EXCEPTION 'STOP: admin SQL Editor only'; END IF;
 IF (SELECT count(*) FROM pg_temp.booklet_594b_input)<>5 OR (SELECT sum(jsonb_array_length(names)) FROM pg_temp.booklet_594b_input)<>25 OR (SELECT count(DISTINCT (event_id,school_id)) FROM pg_temp.booklet_594b_input)<>5 THEN RAISE EXCEPTION 'STOP: input count mismatch'; END IF;
 -- Coordinate with existing registration and athletics RPCs; no disabled triggers.
 FOR v IN SELECT DISTINCT school_id FROM pg_temp.booklet_594b_input ORDER BY school_id LOOP
   PERFORM pg_advisory_xact_lock(hashtext(v::text),73557);
   PERFORM pg_advisory_xact_lock(hashtext(v::text),73576);
 END LOOP;
 FOR v IN SELECT DISTINCT event_id FROM pg_temp.booklet_594b_input ORDER BY event_id LOOP
   PERFORM 1 FROM public.sports_events WHERE id=v FOR UPDATE;
   PERFORM pg_advisory_xact_lock(hashtext(v::text),94723);
 END LOOP;
 -- Explicitly hold ordinary entry inserts/edits outside the known advisory-lock protocol.
 LOCK TABLE public.sports_entries IN SHARE ROW EXCLUSIVE MODE;
 LOCK TABLE public.sports_athletes IN SHARE ROW EXCLUSIVE MODE;
 FOR x IN SELECT * FROM pg_temp.booklet_594b_input ORDER BY event_id,school_id LOOP
   SELECT * INTO STRICT v_event FROM public.sports_events WHERE id=x.event_id AND competition_id=c AND event_code=x.event_code AND event_type='athletics';
   SELECT name INTO STRICT school_label FROM public.sports_schools WHERE id=x.school_id;
   IF school_label IS DISTINCT FROM x.school_name OR x.event_code<>'GS3-AT-020' THEN RAISE EXCEPTION 'STOP: school/event mismatch % %',x.event_code,x.school_name; END IF;
   n:=jsonb_array_length(x.names);
   SELECT min(r.kind) INTO v_kind FROM public.sports_ath_rounds r WHERE r.event_id=x.event_id HAVING count(DISTINCT r.kind)=1;
   IF v_kind IS DISTINCT FROM x.kind OR (v_kind='relay' AND (n NOT BETWEEN 4 AND 6 OR v_event.max_athletes_per_entry IS DISTINCT FROM 6)) OR (v_kind<>'relay' AND n NOT BETWEEN 1 AND 2) OR (v_event.max_athletes_per_entry IS NOT NULL AND n>v_event.max_athletes_per_entry) THEN RAISE EXCEPTION 'STOP: quota/kind changed % %',x.event_code,x.school_name; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements_text(x.names) a(name) WHERE length(btrim(name)) NOT BETWEEN 3 AND 180) OR (SELECT count(DISTINCT regexp_replace(name,'[[:space:]]+','','g')) FROM jsonb_array_elements_text(x.names) a(name))<>n THEN RAISE EXCEPTION 'STOP: blank or duplicate names % %',x.event_code,x.school_name; END IF;
   SELECT count(*),min(id::text)::uuid INTO old_count,en FROM public.sports_entries WHERE competition_id=c AND event_id=x.event_id AND school_id=x.school_id AND status<>'withdrawn';
   IF old_count>0 THEN
     INSERT INTO pg_temp.booklet_594b_receipt VALUES(x.event_code,school_label,NULL,'SKIP_EXISTING',0); CONTINUE;
   END IF;
   IF EXISTS(SELECT 1 FROM public.sports_entries WHERE competition_id=c AND event_id=x.event_id AND school_id=x.school_id) THEN
     INSERT INTO pg_temp.booklet_594b_receipt VALUES(x.event_code,school_label,NULL,'SKIP_WITHDRAWN_HISTORY',0); CONTINUE;
   END IF;
   IF v_event.status NOT IN ('registration','scheduled','closed') OR (v_event.status<>'registration' AND public.sports_school_late_reg_allowed_v1(x.event_id,x.school_id) IS DISTINCT FROM true) OR public.sports_award_is_published(x.event_id) IS DISTINCT FROM false OR EXISTS(SELECT 1 FROM public.sports_ath_rounds r WHERE r.event_id=x.event_id AND r.state<>'waiting') OR EXISTS(SELECT 1 FROM public.sports_ath_people p JOIN public.sports_ath_rounds r ON r.session_id=p.session_id WHERE r.event_id=x.event_id AND (p.heat IS NOT NULL OR p.lane IS NOT NULL OR p.attendance IS DISTINCT FROM 'pending' OR p.checked_at IS NOT NULL OR p.received_at IS NOT NULL OR p.result_status IS NOT NULL OR p.mark IS NOT NULL OR p.qualified)) THEN
     INSERT INTO pg_temp.booklet_594b_receipt VALUES(x.event_code,school_label,NULL,'SKIP_LOCKED',0); CONTINUE;
   END IF;
   INSERT INTO public.sports_entries(competition_id,event_id,school_id,entry_type,entry_name,status,submitted_by)
     VALUES(c,x.event_id,x.school_id,'individual',school_label,'submitted',actor) RETURNING id INTO en;
   INSERT INTO public.sports_athletes(entry_id,full_name,roster_position,status)
     SELECT en,btrim(a.name),a.pos::int,'active' FROM jsonb_array_elements_text(x.names) WITH ORDINALITY AS a(name,pos);
   SELECT jsonb_agg(full_name ORDER BY roster_position) INTO names_now FROM public.sports_athletes WHERE entry_id=en;
   IF names_now IS DISTINCT FROM x.names OR NOT EXISTS(SELECT 1 FROM public.sports_entries WHERE id=en AND status='approved') THEN RAISE EXCEPTION 'STOP: saved roster/status differs % %',x.event_code,school_label; END IF;
   INSERT INTO public.sports_ath_audit(session_id,actor,action,detail) VALUES(NULL,actor,'booklet_provisional_import_594b',jsonb_build_object('event_id',x.event_id,'school_id',x.school_id,'entry_id',en,'names',x.names,'identity_status','provisional','roster_order','booklet order; call-room verifies actual competitors'));
   INSERT INTO pg_temp.booklet_594b_receipt VALUES(x.event_code,school_label,en,'CREATED_PROVISIONAL',n);
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_temp.booklet_594b_receipt WHERE outcome NOT IN ('CREATED_PROVISIONAL','SKIP_EXISTING')) THEN RAISE EXCEPTION 'STOP: remaining relay registration blocked; no rows committed'; END IF;
 IF (SELECT count(*) FROM pg_temp.booklet_594b_receipt)<>5 THEN RAISE EXCEPTION 'STOP: receipt count mismatch'; END IF;
 RAISE NOTICE 'Booklet import receipt: %', (SELECT jsonb_object_agg(outcome, jsonb_build_object('pairs',pairs,'athletes',athletes)) FROM (SELECT outcome,count(*) pairs,sum(athlete_count) athletes FROM pg_temp.booklet_594b_receipt GROUP BY outcome) z);
END $import$;
SELECT outcome,count(*) AS pairs,sum(athlete_count) AS athlete_rows FROM pg_temp.booklet_594b_receipt GROUP BY outcome ORDER BY outcome;
-- Last SELECT shows every pair; export if needed.
SELECT * FROM pg_temp.booklet_594b_receipt ORDER BY outcome,event_code,school_name;
COMMIT; -- run ONLY after rollback rehearsal is successful and admin approves
