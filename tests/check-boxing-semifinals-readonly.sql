-- Read-only: names used solely for comparison. Output excludes names.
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
SELECT match_no,event_code,status,scheduled_date,start_time,end_time,red_matches,blue_matches,diagnosis FROM classified ORDER BY match_no;
