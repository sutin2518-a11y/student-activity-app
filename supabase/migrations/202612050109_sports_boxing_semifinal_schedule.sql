-- v33.59.3l: set date only for verified published men's semifinal bouts.
-- Run entire script in SQL Editor after read-only result confirms all 12 READY/ALREADY_SET.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$
DECLARE c uuid; e record;
BEGIN
 SELECT id INTO STRICT c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(c::text),300046);
 FOR e IN SELECT id FROM public.sports_events WHERE competition_id=c AND event_code IN ('GS3-BX-45M','GS3-BX-48M','GS3-BX-51M','GS3-BX-54M','GS3-BX-60M','GS3-BX-64M') ORDER BY id LOOP
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(e.id::text),94723);
  PERFORM 1 FROM public.sports_events WHERE id=e.id FOR UPDATE;
  PERFORM 1 FROM public.sports_boxing_draws WHERE event_id=e.id FOR SHARE;
  PERFORM 1 FROM public.sports_entries WHERE event_id=e.id ORDER BY id FOR SHARE;
  PERFORM 1 FROM public.sports_athletes a JOIN public.sports_entries en ON en.id=a.entry_id WHERE en.event_id=e.id ORDER BY a.id FOR SHARE OF a;
  PERFORM 1 FROM public.sports_boxing_bouts WHERE event_id=e.id ORDER BY match_no FOR UPDATE;
 END LOOP;
END $$;
CREATE TEMP TABLE boxing_semifinal_109 ON COMMIT DROP AS
WITH expected(match_no,event_code,red_name,red_school,blue_name,blue_school) AS (VALUES
(11,'GS3-BX-45M','นายทรงยศ หลวงพรม','ปงรัชดาภิเษก','เด็กชายภควัต แก้วมะ','ดอกคำใต้วิทยาคม'),
(12,'GS3-BX-45M','นายทวีศักดิ์ ชอบจิตต์','ดงเจนวิทยาคม','นายณัฐภัทร คำแก้ว','ฝายกวางวิทยาคม'),
(16,'GS3-BX-48M','เด็กชายณาคิร ครองบัวบาน','โรงเรียนราชประชานุเคราะห์ 24','นายณัฏฐ์ชรินทร์ วงศ์เทพ','เชียงคำวิทยาคม'),
(17,'GS3-BX-48M','นายจิตติพัฒน์ ทองติ','ปงรัชดาภิเษก','นายวีรภัทร มีสุข','ฝายกวางวิทยาคม'),
(20,'GS3-BX-51M','นายภูวนันตถ์ คำวงค์ษา','ดอกคำใต้วิทยาคม','นายวิน วารีพิทักษ์','โรงเรียนราชประชานุเคราะห์ 24'),
(21,'GS3-BX-51M','นายธนวิชญ์ ดีละลม','ปงพัฒนาวิทยาคม','นายกฤษดา นะแหละ','ปงรัชดาภิเษก'),
(23,'GS3-BX-54M','นายคุณานนท์ คำคง','จุนวิทยาคม','นายอิทธิเชษฐ์ วรสิทธิ์','ปงพัฒนาวิทยาคม'),
(24,'GS3-BX-54M','นายสังสิตพงษ์ กมลาสน์มรกต','โรงเรียนราชประชานุเคราะห์ 24','เด็กชายนันทพงศ มีสุข','ฝายกวางวิทยาคม'),
(29,'GS3-BX-60M','นายศุภโชค ทาเภา','ดอกคำใต้วิทยาคม','นายชานน ถามาโยค','ฝายกวางวิทยาคม'),
(30,'GS3-BX-60M','นายณภัทร วงค์ติชัย','จุนวิทยาคม','ด.ช.พงศกร แซลี','โรงเรียนราชประชานุเคราะห์ 24'),
(32,'GS3-BX-64M','นายธวัชชัย พิชิตก้องสกุล','โรงเรียนราชประชานุเคราะห์ 24','นายอภิชาติ เวียงคำ','เชียงคำวิทยาคม'),
(33,'GS3-BX-64M','นายพันธกานต์ ยศรุ่งเรือง','ปงรัชดาภิเษก','นายศรายุทธ อิ่นคำ','ดอกคำใต้วิทยาคม')
),
checked AS (
 SELECT x.match_no,x.event_code,e.id AS event_id,b.id AS bout_id,b.status,b.scheduled_date,b.start_time,b.end_time,b.winner_entry,
 coalesce(d.published,false) AS draw_published,
 (SELECT count(*)=1 AND coalesce(bool_and(regexp_replace(regexp_replace(btrim(coalesce(a.full_name,'')),'^(เด็กชาย|เด็กหญิง|นางสาว|นาย|ด[.]?[[:space:]]*[ชญ][.]|น[.]?[[:space:]]*ส[.])[[:space:]]*',''),'[[:space:]]+','','g')=regexp_replace(regexp_replace(btrim(coalesce(x.red_name,'')),'^(เด็กชาย|เด็กหญิง|นางสาว|นาย|ด[.]?[[:space:]]*[ชญ][.]|น[.]?[[:space:]]*ส[.])[[:space:]]*',''),'[[:space:]]+','','g') AND regexp_replace(regexp_replace(btrim(coalesce(s.name,'')),'^โรงเรียน[[:space:]]*',''),'[[:space:]]+','','g')=regexp_replace(regexp_replace(btrim(coalesce(x.red_school,'')),'^โรงเรียน[[:space:]]*',''),'[[:space:]]+','','g')),false) FROM public.sports_entries en JOIN public.sports_athletes a ON a.entry_id=en.id JOIN public.sports_schools s ON s.id=en.school_id WHERE en.id=b.red_entry AND en.event_id=e.id AND en.status='approved') AS red_matches,
 (SELECT count(*)=1 AND coalesce(bool_and(regexp_replace(regexp_replace(btrim(coalesce(a.full_name,'')),'^(เด็กชาย|เด็กหญิง|นางสาว|นาย|ด[.]?[[:space:]]*[ชญ][.]|น[.]?[[:space:]]*ส[.])[[:space:]]*',''),'[[:space:]]+','','g')=regexp_replace(regexp_replace(btrim(coalesce(x.blue_name,'')),'^(เด็กชาย|เด็กหญิง|นางสาว|นาย|ด[.]?[[:space:]]*[ชญ][.]|น[.]?[[:space:]]*ส[.])[[:space:]]*',''),'[[:space:]]+','','g') AND regexp_replace(regexp_replace(btrim(coalesce(s.name,'')),'^โรงเรียน[[:space:]]*',''),'[[:space:]]+','','g')=regexp_replace(regexp_replace(btrim(coalesce(x.blue_school,'')),'^โรงเรียน[[:space:]]*',''),'[[:space:]]+','','g')),false) FROM public.sports_entries en JOIN public.sports_athletes a ON a.entry_id=en.id JOIN public.sports_schools s ON s.id=en.school_id WHERE en.id=b.blue_entry AND en.event_id=e.id AND en.status='approved') AS blue_matches,
 coalesce(b.round_name='รอบรองชนะเลิศ' AND b.round_no=2,false) AS round_matches,
 CASE WHEN e.id IS NULL THEN false ELSE public.sports_award_is_published(e.id) END AS awarded
 FROM expected x
 LEFT JOIN (public.sports_events e JOIN public.sports_competitions c ON c.id=e.competition_id AND c.slug='phayao-secondary-group-sports-2569') ON e.event_code=x.event_code
 LEFT JOIN public.sports_boxing_draws d ON d.event_id=e.id
 LEFT JOIN public.sports_boxing_bouts b ON b.event_id=e.id AND b.match_no=x.match_no
), classified AS (
 SELECT *,CASE
 WHEN event_id IS NULL OR bout_id IS NULL THEN 'MISSING_BOUT'
 WHEN NOT round_matches OR NOT red_matches OR NOT blue_matches THEN 'REVIEW_PAIR'
 WHEN NOT draw_published OR status NOT IN ('published','completed') THEN 'NOT_PUBLISHED'
 WHEN scheduled_date=date '2026-12-05' THEN 'ALREADY_SET'
 WHEN awarded OR status='completed' OR winner_entry IS NOT NULL THEN 'PROTECTED_RESULT'
 WHEN scheduled_date IS NOT NULL OR start_time IS NOT NULL OR end_time IS NOT NULL THEN 'REVIEW_EXISTING_SCHEDULE'
 ELSE 'READY' END AS diagnosis
 FROM checked
)
SELECT * FROM classified;
DO $$
DECLARE expected_count integer; updated_count integer;
BEGIN
 IF (SELECT count(*) FROM pg_temp.boxing_semifinal_109)<>12 OR (SELECT count(DISTINCT bout_id) FROM pg_temp.boxing_semifinal_109)<>12 OR EXISTS(SELECT 1 FROM pg_temp.boxing_semifinal_109 WHERE diagnosis NOT IN ('READY','ALREADY_SET')) THEN
  RAISE EXCEPTION 'STOP: คู่ชกไม่ครบหรือไม่ตรงรายงาน / มีวันเดิมหรือผลที่ต้องตรวจสอบ ให้รัน read-only ก่อน';
 END IF;
 SELECT count(*) INTO expected_count FROM pg_temp.boxing_semifinal_109 WHERE diagnosis='READY';
 UPDATE public.sports_boxing_bouts b SET scheduled_date=date '2026-12-05',updated_at=clock_timestamp()
 FROM pg_temp.boxing_semifinal_109 x WHERE b.id=x.bout_id AND x.diagnosis='READY' AND b.status='published' AND b.winner_entry IS NULL AND b.scheduled_date IS NULL AND b.start_time IS NULL AND b.end_time IS NULL;
 GET DIAGNOSTICS updated_count=ROW_COUNT;
 IF updated_count<>expected_count THEN RAISE EXCEPTION 'STOP: จำนวนคู่ที่แก้ไขไม่ตรง'; END IF;
 INSERT INTO public.sports_boxing_audit(event_id,action,actor,detail)
 SELECT event_id,'official_semifinal_schedule_109',auth.uid(),jsonb_build_object('match_no',match_no,'old_date',scheduled_date,'new_date','2026-12-05','session_start_thai','13:00','individual_times_unchanged',true,'source','official semifinal program 2026-12-05') FROM pg_temp.boxing_semifinal_109 WHERE diagnosis='READY';
END $$;
COMMIT;
SELECT 'READY: v33.59.3l' AS status;
