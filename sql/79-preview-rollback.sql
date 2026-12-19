BEGIN;
SET LOCAL lock_timeout='4s';
DO $patch$
DECLARE state text; original text; updated text;
BEGIN
WITH fn AS (
 SELECT to_regprocedure('public.sports_official_add_911(uuid,uuid,uuid,integer,jsonb)') AS f,
 to_regprocedure('public.sports_ath_lock_roster()') AS guard_fn,
 to_regclass('sports_ath_594e_private.permit') AS permit,
 to_regprocedure('public.sports_official_roster_911(uuid)') AS roster
), cfg AS (
 SELECT f, md5(btrim(replace(pr.prosrc,chr(13),''),E'\n\t ')) AS sig,
 coalesce(pr.prosecdef AND has_function_privilege('authenticated',f,'EXECUTE') AND
 NOT has_function_privilege('anon',f,'EXECUTE') AND has_function_privilege('authenticated',roster,'EXECUTE'), false) AS rpc_ok,
 coalesce(permit IS NOT NULL AND NOT has_table_privilege('authenticated',permit,'INSERT')
 AND NOT has_table_privilege('anon',permit,'INSERT')
 AND strpos(g.prosrc,'sports_ath_594e_private.permit')>0
 AND strpos(g.prosrc,'k.kind=''reserve''')>0
 AND EXISTS (SELECT FROM pg_trigger t WHERE t.tgfoid=guard_fn AND t.tgrelid=to_regclass('public.sports_athletes') AND t.tgenabled IN ('O','A')),false) AS guard_ok
 FROM fn LEFT JOIN pg_proc pr ON pr.oid=f LEFT JOIN pg_proc g ON g.oid=guard_fn
)
SELECT CASE WHEN NOT rpc_ok THEN 'CHECK_SQL_78'
 WHEN NOT guard_ok THEN 'REVIEW_ATH_LOCK'
 WHEN sig='91f514d366b3103d5c382219a3a69529' THEN 'READY_913'
 WHEN sig='d350a4b1ae96657648d3b5bd0f4ee94e' THEN 'CAN_APPLY_79'
 ELSE 'REVIEW_FUNCTION' END INTO state FROM cfg;
 IF state='READY_913' THEN RETURN; END IF;
 IF state IS DISTINCT FROM 'CAN_APPLY_79' THEN RAISE EXCEPTION 'STOP GS913: %',state; END IF;
 SELECT pg_get_functiondef('public.sports_official_add_911(uuid,uuid,uuid,integer,jsonb)'::regprocedure) INTO STRICT original;
 updated:=replace(replace(original,chr(13),''),$before$DECLARE ev record; sc record; en uuid; n integer; pos integer; nm text; k text; aid uuid; added int:=0; tag text; ign_value text;
 p jsonb; p_names text[]; v_jersey integer; v_birth date; v_mode text; v_student text; v_gender text; v_grade text;
BEGIN
 IF jsonb_typeof(p_players) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'รูปแบบไม่ถูกต้อง'; END IF;
 IF jsonb_array_length(p_players) NOT BETWEEN 1 AND 20 OR octet_length(p_players::text)>60000 THEN RAISE EXCEPTION 'ตรวจจำนวนผู้เล่น'; END IF;
 SELECT array_agg((p1->>'prefix')||btrim(p1->>'name') ORDER BY ix) INTO p_names FROM jsonb_array_elements(p_players) WITH ORDINALITY a(p1,ix);
 IF coalesce(cardinality(p_names),0) NOT BETWEEN 1 AND 20 OR array_ndims(p_names)<>1 OR array_lower(p_names,1)<>1 OR p_school IS NULL
 THEN RAISE EXCEPTION 'ตรวจจำนวนรายชื่อ'; END IF;
 IF NOT EXISTS(SELECT FROM gs_late_910.events() WHERE id=p_event) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ในรายการนี้' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(p_school::text),73576);
 PERFORM pg_advisory_xact_lock(hashtext(p_event::text),94723);
 PERFORM 1 FROM public.sports_events WHERE id=p_event FOR UPDATE;
 SELECT * INTO ev FROM gs_late_910.events() WHERE id=p_event;
 IF NOT FOUND THEN RAISE EXCEPTION 'สิทธิ์เปลี่ยน กรุณาโหลดใหม่' USING ERRCODE='42501'; END IF;
 SELECT * INTO STRICT sc FROM gs_late_910.schools(p_event,ev.comp,ev.sport) WHERE id=p_school;
 IF p_entry IS NULL THEN
  IF EXISTS(SELECT FROM public.sports_entries x WHERE x.event_id=p_event AND x.school_id=p_school AND x.status<>'withdrawn')
  THEN RAISE EXCEPTION 'มีใบสมัครแล้ว กรุณาโหลดรายชื่อเดิม'; END IF;
  n:=0; pos:=0;
 ELSE
  SELECT x.id INTO en FROM public.sports_entries x WHERE x.id=p_entry AND x.competition_id=ev.comp AND x.event_id=p_event AND x.school_id=p_school
  AND x.status IN ('approved','submitted') AND (ev.sport<>'ES' OR x.esports_team_id=sc.team) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ใบสมัครไม่ตรงกับรายการหรือโรงเรียน'; END IF;
  SELECT count(*),coalesce(max(a.roster_position),0) INTO n,pos FROM public.sports_athletes a WHERE a.entry_id=en;
  IF pos<>n OR (SELECT count(DISTINCT a.roster_position) FROM public.sports_athletes a WHERE a.entry_id=en)<>n OR EXISTS(SELECT FROM public.sports_athletes a WHERE a.entry_id=en AND a.status IS DISTINCT FROM 'active')
  THEN RAISE EXCEPTION 'ลำดับเดิมหรือสถานะผิดปกติ กรุณาให้แอดมินตรวจ'; END IF;
 END IF;
 IF p_count IS DISTINCT FROM n THEN RAISE EXCEPTION 'จำนวนรายชื่อเปลี่ยน กรุณาโหลดใหม่'; END IF;
 IF n+cardinality(p_names) NOT BETWEEN ev.minimum AND ev.maximum THEN RAISE EXCEPTION 'จำนวนรวมต้องอยู่ระหว่าง % ถึง % คน',ev.minimum,ev.maximum; END IF;
 IF en IS NULL THEN
  INSERT INTO public.sports_entries(competition_id,event_id,school_id,entry_type,entry_name,status,submitted_by,esports_team_id)
  SELECT ev.comp,p_event,p_school,CASE WHEN e.event_type='team' THEN 'team' ELSE 'individual' END,
   CASE WHEN ev.sport='BX' OR (ev.sport='AT' AND NOT ev.relay) THEN btrim(p_names[1]) ELSE sc.label END,'submitted',auth.uid(),sc.team
  FROM public.sports_events e WHERE e.id=p_event RETURNING id INTO STRICT en;
 END IF;
 v_mode:=CASE ev.sport WHEN 'FB' THEN 'football' WHEN 'FS' THEN 'futsal' WHEN 'BB' THEN 'basketball' WHEN 'ST' THEN 'takraw' WHEN 'VB' THEN 'volleyball' WHEN 'TT' THEN 'tabletennis' ELSE ev.sport END;
 v_gender:=CASE WHEN ev.gender IN ('ชาย','หญิง') THEN ev.gender WHEN ev.code ~ '^GS3-(BB|FB|FS|VB|ST|TT|PT|ES)-[0-9US]+F(-|$)' THEN 'หญิง' WHEN ev.code ~ '^GS3-(BB|FB|FS|VB|ST|TT|PT|ES)-[0-9US]+M(-|$)' THEN 'ชาย' WHEN ev.title ~ 'หญิง *$' THEN 'หญิง' WHEN ev.title ~ 'ชาย *$' THEN 'ชาย' END;
 FOREACH nm IN ARRAY p_names LOOP
  p:=p_players->added;
  IF coalesce(p->>'prefix','') NOT IN ('เด็กชาย','เด็กหญิง','นาย','นางสาว') OR btrim(coalesce(p->>'name','')) ~ '^(เด็กชาย|เด็กหญิง|นาย |นางสาว)' THEN RAISE EXCEPTION 'ตรวจคำนำหน้าคนที่ %',pos+1; END IF;
  v_student:=nullif(btrim(p->>'student_code'),'');v_grade:=nullif(btrim(p->>'grade_level'),'');
  IF length(v_student)>80 OR v_student ~ '[[:cntrl:]]' OR (ev.sport='FS' AND v_grade IS NULL) OR (v_grade IS NOT NULL AND v_grade !~ '^ม[.][1-6]$') OR length(p->>'play_position')>50 THEN RAISE EXCEPTION 'ตรวจรหัส ชั้น หรือข้อมูลตำแหน่งคนที่ %',pos+1; END IF;
  IF nm IS NULL OR length(nm)>240 OR nm ~ '[[:cntrl:]]' THEN RAISE EXCEPTION 'ชื่อไม่ถูกต้อง'; END IF;
  ign_value:=NULL; tag:=NULL;
  IF ev.sport='ES' THEN
   ign_value:=btrim(coalesce(p->>'ign',''));
   IF length(ign_value) NOT BETWEEN 1 AND 50 OR EXISTS(SELECT FROM public.sports_athletes a WHERE a.entry_id=en AND lower(btrim(a.ign))=lower(ign_value))
   THEN RAISE EXCEPTION 'ชื่อในเกมว่างหรือซ้ำ'; END IF;
   tag:=CASE WHEN pos=0 THEN 'หัวหน้าทีม' WHEN pos<5 THEN 'ตัวจริง' ELSE 'ตัวสำรอง' END;
  END IF;
  nm:=regexp_replace(btrim(nm),'[[:space:]]+',' ','g');k:=gs_late_910.name_key(nm);
  IF nm !~ '^(เด็กชาย|เด็กหญิง|นางสาว|นาย) *[ก-๙A-Za-z][^ ]* [ก-๙A-Za-z][^ ]*' OR length(nm)>160 OR length(k)<3 OR nm ~ '[|<>]' THEN RAISE EXCEPTION 'ตรวจคำนำหน้า ชื่อ และนามสกุล ลำดับ %',pos+1; END IF;
  IF v_gender IN ('ชาย','หญิง') AND v_gender<>(CASE WHEN nm ~ '^(เด็กหญิง|นางสาว)' THEN 'หญิง' ELSE 'ชาย' END) THEN RAISE EXCEPTION 'คำนำหน้าไม่ตรงประเภทการแข่งขัน'; END IF;
  IF EXISTS(SELECT FROM public.sports_athletes a JOIN public.sports_entries x ON x.id=a.entry_id JOIN public.sports_events e ON e.id=x.event_id
   WHERE x.school_id=p_school AND x.competition_id=ev.comp AND x.status<>'withdrawn' AND (x.event_id=p_event OR
   (ev.sport IN ('ST','VB','FB','FS','BB') AND split_part(e.event_code,'-',2)=ev.sport)) AND (gs_late_910.name_key(a.full_name)=k OR (v_student IS NOT NULL AND a.student_code=v_student)))
  OR EXISTS(SELECT FROM public.sports_certificates_issued i WHERE i.event_id=p_event AND i.school_id=p_school AND i.recipient_type='athlete' AND gs_late_910.name_key(i.recipient_name)=k)
  THEN RAISE EXCEPTION 'พบชื่อซ้ำในทะเบียนหรือประวัติเกียรติบัตร ลำดับ %',pos+1; END IF;
  IF ev.sport='TT' AND (SELECT count(DISTINCT x.event_id) FROM public.sports_athletes a JOIN public.sports_entries x ON x.id=a.entry_id
  JOIN public.sports_events e ON e.id=x.event_id JOIN public.sports_events curr ON curr.id=p_event WHERE x.school_id=p_school AND x.competition_id=ev.comp AND x.status<>'withdrawn'
  AND e.event_code LIKE 'GS3-TT-%' AND e.level_rule IS NOT DISTINCT FROM curr.level_rule AND (gs_late_910.name_key(a.full_name)=k OR (v_student IS NOT NULL AND a.student_code=v_student)))>=2
  THEN RAISE EXCEPTION 'เทเบิลเทนนิสลงได้ไม่เกินสองรายการต่อรุ่น'; END IF;
   v_jersey:=NULL; v_birth:=NULL;
   IF v_mode IN ('football','futsal','basketball','volleyball','takraw') THEN
     IF coalesce(p->>'jersey_number','') !~ '^[0-9]{1,3}$' THEN RAISE EXCEPTION 'ระบุหมายเลขเสื้อนักกีฬา %',nm; END IF;
     v_jersey:=(p->>'jersey_number')::int;
     IF (v_mode IN ('football','futsal','basketball') AND (v_jersey>99 OR p->>'jersey_number' !~ '^(0|[1-9][0-9]?)$')) OR
        (v_mode='takraw' AND v_jersey NOT BETWEEN 1 AND 36) THEN RAISE EXCEPTION 'หมายเลขเสื้ออยู่นอกช่วงที่อนุญาต'; END IF;
     IF EXISTS(SELECT 1 FROM public.sports_football_player_details d WHERE d.entry_id=en AND d.jersey_number=v_jersey) OR
        (v_mode='volleyball' AND EXISTS(SELECT 1 FROM public.sports_volleyball_player_forms f JOIN public.sports_athletes a ON a.id=f.athlete_id WHERE a.entry_id=en AND f.jersey_number::int=v_jersey)) OR
        (v_mode='takraw' AND EXISTS(SELECT 1 FROM public.sports_takraw_player_forms f JOIN public.sports_athletes a ON a.id=f.athlete_id WHERE a.entry_id=en AND f.jersey_number=v_jersey)) THEN
       RAISE EXCEPTION 'หมายเลขเสื้อ % ซ้ำในใบสมัครเดิม',v_jersey; END IF;
     IF (SELECT count(*) FROM jsonb_array_elements(p_players) q WHERE (q->>'jersey_number') ~ '^[0-9]{1,3}$' AND (q->>'jersey_number')::int=v_jersey)>1 THEN
       RAISE EXCEPTION 'หมายเลขเสื้อซ้ำในรายชื่อที่จะเพิ่ม'; END IF;
   END IF;
   IF v_mode IN ('football','futsal','volleyball','takraw','tabletennis') OR
      (v_mode='basketball' AND nullif(p->>'birth_date','') IS NOT NULL) THEN
     IF coalesce(p->>'birth_date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
       RAISE EXCEPTION 'กรุณาระบุวันเกิด (ค.ศ. YYYY-MM-DD) ให้ %',nm; END IF;
     v_birth:=(p->>'birth_date')::date;
     IF v_birth<'1900-01-01' OR v_birth>(now() at time zone 'Asia/Bangkok')::date THEN RAISE EXCEPTION 'วันเกิดไม่ถูกต้อง'; END IF;
   END IF;
   IF v_mode='volleyball' AND (
        coalesce(p->>'weight_kg','') !~ '^[0-9]{1,3}(\.[0-9]{1,2})?$' OR
        coalesce(p->>'height_cm','') !~ '^[0-9]{1,3}(\.[0-9]{1,2})?$' OR
        (p->>'weight_kg')::numeric<=0 OR (p->>'height_cm')::numeric<=0 OR
        length(coalesce(p->>'note',''))>200) THEN RAISE EXCEPTION 'กรุณาระบุน้ำหนักและส่วนสูงของ %',nm; END IF;
   -- Respect the same published age cutoff used by the existing 15-year-old basketball/futsal registrations.
   IF ev.code IN ('GS3-BB-15M','GS3-BB-15F','GS3-FS-15M','GS3-VB-15M','GS3-VB-15F','GS3-FB-15M','GS3-ST-15M','GS3-ST-15F')
      AND v_birth IS NOT NULL AND v_birth < DATE '2011-01-01' THEN
       RAISE EXCEPTION 'นักกีฬา % ไม่ผ่านเกณฑ์รุ่นอายุไม่เกิน 15 ปี',nm; END IF;
   IF ev.code='GS3-FB-13M' AND v_birth IS NOT NULL AND v_birth < DATE '2013-01-01' THEN
       RAISE EXCEPTION 'นักกีฬา % ไม่ผ่านเกณฑ์รุ่นอายุไม่เกิน 13 ปี',nm; END IF;
  pos:=pos+1;
  INSERT INTO public.sports_athletes(entry_id,full_name,roster_position,status,ign,team_role,student_code,grade_level,play_position)
  VALUES(en,nm,pos,'active',ign_value,tag,v_student,v_grade,CASE WHEN ev.sport='ES' THEN nullif(btrim(p->>'play_position'),'') END) RETURNING id INTO STRICT aid;
   IF v_mode IN ('football','futsal','basketball') THEN
     INSERT INTO public.sports_football_player_details(entry_id,roster_position,birth_date,jersey_number,player_role,player_note)
       VALUES(en,pos,v_birth,v_jersey,left(coalesce(p->>'player_role',''),59),left(coalesce(p->>'player_note',''),299));
   ELSIF v_mode='volleyball' THEN
     INSERT INTO public.sports_volleyball_player_forms(athlete_id,jersey_number,birth_date,weight_kg,height_cm,note)
       VALUES(aid,v_jersey::text,v_birth,(p->>'weight_kg')::numeric,(p->>'height_cm')::numeric,coalesce(p->>'note',''));
   ELSIF v_mode='takraw' THEN
     INSERT INTO public.sports_takraw_player_forms(athlete_id,birth_date,jersey_number)
       VALUES(aid,v_birth,v_jersey);
   ELSIF v_mode='tabletennis' THEN
     INSERT INTO public.sports_tt_player_forms(athlete_id,birth_date) VALUES(aid,v_birth);
   END IF;
  INSERT INTO gs_late_910.history(athlete_id,entry_id,event_id,school_id,actor_id,created_entry) VALUES(aid,en,p_event,p_school,auth.uid(),p_entry IS NULL);
  added:=added+1;
 END LOOP;
 RETURN jsonb_build_object('entry',en,'added',added,'total',pos);
END$before$,$after$DECLARE ev record; sc record; en uuid; n integer; pos integer; nm text; k text; aid uuid; added int:=0; tag text; ign_value text;
 p jsonb; p_names text[]; v_jersey integer; v_birth date; v_mode text; v_student text; v_gender text; v_grade text;
BEGIN
 IF jsonb_typeof(p_players) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'รูปแบบไม่ถูกต้อง'; END IF;
 IF jsonb_array_length(p_players) NOT BETWEEN 1 AND 20 OR octet_length(p_players::text)>60000 THEN RAISE EXCEPTION 'ตรวจจำนวนผู้เล่น'; END IF;
 SELECT array_agg((p1->>'prefix')||btrim(p1->>'name') ORDER BY ix) INTO p_names FROM jsonb_array_elements(p_players) WITH ORDINALITY a(p1,ix);
 IF coalesce(cardinality(p_names),0) NOT BETWEEN 1 AND 20 OR array_ndims(p_names)<>1 OR array_lower(p_names,1)<>1 OR p_school IS NULL
 THEN RAISE EXCEPTION 'ตรวจจำนวนรายชื่อ'; END IF;
 IF NOT EXISTS(SELECT FROM gs_late_910.events() WHERE id=p_event) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ในรายการนี้' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(p_school::text),73576);
 PERFORM pg_advisory_xact_lock(hashtext(p_event::text),94723);
 PERFORM 1 FROM public.sports_events WHERE id=p_event FOR UPDATE;
 SELECT * INTO ev FROM gs_late_910.events() WHERE id=p_event;
 IF NOT FOUND THEN RAISE EXCEPTION 'สิทธิ์เปลี่ยน กรุณาโหลดใหม่' USING ERRCODE='42501'; END IF;
 SELECT * INTO STRICT sc FROM gs_late_910.schools(p_event,ev.comp,ev.sport) WHERE id=p_school;
 IF p_entry IS NULL THEN
  IF EXISTS(SELECT FROM public.sports_entries x WHERE x.event_id=p_event AND x.school_id=p_school AND x.status<>'withdrawn')
  THEN RAISE EXCEPTION 'มีใบสมัครแล้ว กรุณาโหลดรายชื่อเดิม'; END IF;
  n:=0; pos:=0;
 ELSE
  SELECT x.id INTO en FROM public.sports_entries x WHERE x.id=p_entry AND x.competition_id=ev.comp AND x.event_id=p_event AND x.school_id=p_school
  AND x.status IN ('approved','submitted') AND (ev.sport<>'ES' OR x.esports_team_id=sc.team) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ใบสมัครไม่ตรงกับรายการหรือโรงเรียน'; END IF;
  SELECT count(*),coalesce(max(a.roster_position),0) INTO n,pos FROM public.sports_athletes a WHERE a.entry_id=en;
  IF pos<>n OR (SELECT count(DISTINCT a.roster_position) FROM public.sports_athletes a WHERE a.entry_id=en)<>n OR EXISTS(SELECT FROM public.sports_athletes a WHERE a.entry_id=en AND a.status IS DISTINCT FROM 'active')
  THEN RAISE EXCEPTION 'ลำดับเดิมหรือสถานะผิดปกติ กรุณาให้แอดมินตรวจ'; END IF;
 END IF;
 IF p_count IS DISTINCT FROM n THEN RAISE EXCEPTION 'จำนวนรายชื่อเปลี่ยน กรุณาโหลดใหม่'; END IF;
 IF n+cardinality(p_names) NOT BETWEEN ev.minimum AND ev.maximum THEN RAISE EXCEPTION 'จำนวนรวมต้องอยู่ระหว่าง % ถึง % คน',ev.minimum,ev.maximum; END IF;
 IF en IS NULL THEN
  INSERT INTO public.sports_entries(competition_id,event_id,school_id,entry_type,entry_name,status,submitted_by,esports_team_id)
  SELECT ev.comp,p_event,p_school,CASE WHEN e.event_type='team' THEN 'team' ELSE 'individual' END,
   CASE WHEN ev.sport='BX' OR (ev.sport='AT' AND NOT ev.relay) THEN btrim(p_names[1]) ELSE sc.label END,'submitted',auth.uid(),sc.team
  FROM public.sports_events e WHERE e.id=p_event RETURNING id INTO STRICT en;
 END IF;
 v_mode:=CASE ev.sport WHEN 'FB' THEN 'football' WHEN 'FS' THEN 'futsal' WHEN 'BB' THEN 'basketball' WHEN 'ST' THEN 'takraw' WHEN 'VB' THEN 'volleyball' WHEN 'TT' THEN 'tabletennis' ELSE ev.sport END;
 v_gender:=CASE WHEN ev.gender IN ('ชาย','หญิง') THEN ev.gender WHEN ev.code ~ '^GS3-(BB|FB|FS|VB|ST|TT|PT|ES)-[0-9US]+F(-|$)' THEN 'หญิง' WHEN ev.code ~ '^GS3-(BB|FB|FS|VB|ST|TT|PT|ES)-[0-9US]+M(-|$)' THEN 'ชาย' WHEN ev.title ~ 'หญิง *$' THEN 'หญิง' WHEN ev.title ~ 'ชาย *$' THEN 'ชาย' END;
 FOREACH nm IN ARRAY p_names LOOP
  p:=p_players->added;
  IF coalesce(p->>'prefix','') NOT IN ('เด็กชาย','เด็กหญิง','นาย','นางสาว') OR btrim(coalesce(p->>'name','')) ~ '^(เด็กชาย|เด็กหญิง|นาย |นางสาว)' THEN RAISE EXCEPTION 'ตรวจคำนำหน้าคนที่ %',pos+1; END IF;
  v_student:=nullif(btrim(p->>'student_code'),'');v_grade:=nullif(btrim(p->>'grade_level'),'');
  IF length(v_student)>80 OR v_student ~ '[[:cntrl:]]' OR (ev.sport='FS' AND v_grade IS NULL) OR (v_grade IS NOT NULL AND v_grade !~ '^ม[.][1-6]$') OR length(p->>'play_position')>50 THEN RAISE EXCEPTION 'ตรวจรหัส ชั้น หรือข้อมูลตำแหน่งคนที่ %',pos+1; END IF;
  IF nm IS NULL OR length(nm)>240 OR nm ~ '[[:cntrl:]]' THEN RAISE EXCEPTION 'ชื่อไม่ถูกต้อง'; END IF;
  ign_value:=NULL; tag:=NULL;
  IF ev.sport='ES' THEN
   ign_value:=btrim(coalesce(p->>'ign',''));
   IF length(ign_value) NOT BETWEEN 1 AND 50 OR EXISTS(SELECT FROM public.sports_athletes a WHERE a.entry_id=en AND lower(btrim(a.ign))=lower(ign_value))
   THEN RAISE EXCEPTION 'ชื่อในเกมว่างหรือซ้ำ'; END IF;
   tag:=CASE WHEN pos=0 THEN 'หัวหน้าทีม' WHEN pos<5 THEN 'ตัวจริง' ELSE 'ตัวสำรอง' END;
  END IF;
  nm:=regexp_replace(btrim(nm),'[[:space:]]+',' ','g');k:=gs_late_910.name_key(nm);
  IF nm !~ '^(เด็กชาย|เด็กหญิง|นางสาว|นาย) *[ก-๙A-Za-z][^ ]* [ก-๙A-Za-z][^ ]*' OR length(nm)>160 OR length(k)<3 OR nm ~ '[|<>]' THEN RAISE EXCEPTION 'ตรวจคำนำหน้า ชื่อ และนามสกุล ลำดับ %',pos+1; END IF;
  IF v_gender IN ('ชาย','หญิง') AND v_gender<>(CASE WHEN nm ~ '^(เด็กหญิง|นางสาว)' THEN 'หญิง' ELSE 'ชาย' END) THEN RAISE EXCEPTION 'คำนำหน้าไม่ตรงประเภทการแข่งขัน'; END IF;
  IF EXISTS(SELECT FROM public.sports_athletes a JOIN public.sports_entries x ON x.id=a.entry_id JOIN public.sports_events e ON e.id=x.event_id
   WHERE x.school_id=p_school AND x.competition_id=ev.comp AND x.status<>'withdrawn' AND (x.event_id=p_event OR
   (ev.sport IN ('ST','VB','FB','FS','BB') AND split_part(e.event_code,'-',2)=ev.sport)) AND (gs_late_910.name_key(a.full_name)=k OR (v_student IS NOT NULL AND a.student_code=v_student)))
  OR EXISTS(SELECT FROM public.sports_certificates_issued i WHERE i.event_id=p_event AND i.school_id=p_school AND i.recipient_type='athlete' AND gs_late_910.name_key(i.recipient_name)=k)
  THEN RAISE EXCEPTION 'พบชื่อซ้ำในทะเบียนหรือประวัติเกียรติบัตร ลำดับ %',pos+1; END IF;
  IF ev.sport='TT' AND (SELECT count(DISTINCT x.event_id) FROM public.sports_athletes a JOIN public.sports_entries x ON x.id=a.entry_id
  JOIN public.sports_events e ON e.id=x.event_id JOIN public.sports_events curr ON curr.id=p_event WHERE x.school_id=p_school AND x.competition_id=ev.comp AND x.status<>'withdrawn'
  AND e.event_code LIKE 'GS3-TT-%' AND e.level_rule IS NOT DISTINCT FROM curr.level_rule AND (gs_late_910.name_key(a.full_name)=k OR (v_student IS NOT NULL AND a.student_code=v_student)))>=2
  THEN RAISE EXCEPTION 'เทเบิลเทนนิสลงได้ไม่เกินสองรายการต่อรุ่น'; END IF;
   v_jersey:=NULL; v_birth:=NULL;
   IF v_mode IN ('football','futsal','basketball','volleyball','takraw') THEN
     IF coalesce(p->>'jersey_number','') !~ '^[0-9]{1,3}$' THEN RAISE EXCEPTION 'ระบุหมายเลขเสื้อนักกีฬา %',nm; END IF;
     v_jersey:=(p->>'jersey_number')::int;
     IF (v_mode IN ('football','futsal','basketball') AND (v_jersey>99 OR p->>'jersey_number' !~ '^(0|[1-9][0-9]?)$')) OR
        (v_mode='takraw' AND v_jersey NOT BETWEEN 1 AND 36) THEN RAISE EXCEPTION 'หมายเลขเสื้ออยู่นอกช่วงที่อนุญาต'; END IF;
     IF EXISTS(SELECT 1 FROM public.sports_football_player_details d WHERE d.entry_id=en AND d.jersey_number=v_jersey) OR
        (v_mode='volleyball' AND EXISTS(SELECT 1 FROM public.sports_volleyball_player_forms f JOIN public.sports_athletes a ON a.id=f.athlete_id WHERE a.entry_id=en AND f.jersey_number::int=v_jersey)) OR
        (v_mode='takraw' AND EXISTS(SELECT 1 FROM public.sports_takraw_player_forms f JOIN public.sports_athletes a ON a.id=f.athlete_id WHERE a.entry_id=en AND f.jersey_number=v_jersey)) THEN
       RAISE EXCEPTION 'หมายเลขเสื้อ % ซ้ำในใบสมัครเดิม',v_jersey; END IF;
     IF (SELECT count(*) FROM jsonb_array_elements(p_players) q WHERE (q->>'jersey_number') ~ '^[0-9]{1,3}$' AND (q->>'jersey_number')::int=v_jersey)>1 THEN
       RAISE EXCEPTION 'หมายเลขเสื้อซ้ำในรายชื่อที่จะเพิ่ม'; END IF;
   END IF;
   IF v_mode IN ('football','futsal','volleyball','takraw','tabletennis') OR
      (v_mode='basketball' AND nullif(p->>'birth_date','') IS NOT NULL) THEN
     IF coalesce(p->>'birth_date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
       RAISE EXCEPTION 'กรุณาระบุวันเกิด (ค.ศ. YYYY-MM-DD) ให้ %',nm; END IF;
     v_birth:=(p->>'birth_date')::date;
     IF v_birth<'1900-01-01' OR v_birth>(now() at time zone 'Asia/Bangkok')::date THEN RAISE EXCEPTION 'วันเกิดไม่ถูกต้อง'; END IF;
   END IF;
   IF v_mode='volleyball' AND (
        coalesce(p->>'weight_kg','') !~ '^[0-9]{1,3}(\.[0-9]{1,2})?$' OR
        coalesce(p->>'height_cm','') !~ '^[0-9]{1,3}(\.[0-9]{1,2})?$' OR
        (p->>'weight_kg')::numeric<=0 OR (p->>'height_cm')::numeric<=0 OR
        length(coalesce(p->>'note',''))>200) THEN RAISE EXCEPTION 'กรุณาระบุน้ำหนักและส่วนสูงของ %',nm; END IF;
   -- Respect the same published age cutoff used by the existing 15-year-old basketball/futsal registrations.
   IF ev.code IN ('GS3-BB-15M','GS3-BB-15F','GS3-FS-15M','GS3-VB-15M','GS3-VB-15F','GS3-FB-15M','GS3-ST-15M','GS3-ST-15F')
      AND v_birth IS NOT NULL AND v_birth < DATE '2011-01-01' THEN
       RAISE EXCEPTION 'นักกีฬา % ไม่ผ่านเกณฑ์รุ่นอายุไม่เกิน 15 ปี',nm; END IF;
   IF ev.code='GS3-FB-13M' AND v_birth IS NOT NULL AND v_birth < DATE '2013-01-01' THEN
       RAISE EXCEPTION 'นักกีฬา % ไม่ผ่านเกณฑ์รุ่นอายุไม่เกิน 13 ปี',nm; END IF;
  pos:=pos+1;
  -- GS913: authorize one exact insert on an existing athletics entry only.
  IF ev.sport='AT' AND p_entry IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.sports_ath_people ap WHERE ap.entry_id=en
  ) THEN
    INSERT INTO sports_ath_594e_private.permit(tx,actor,kind,entry_id,name,student_code,pos)
      VALUES(pg_catalog.txid_current(),auth.uid(),'reserve',en,nm,v_student,pos);
  END IF;
  INSERT INTO public.sports_athletes(entry_id,full_name,roster_position,status,ign,team_role,student_code,grade_level,play_position)
  VALUES(en,nm,pos,'active',ign_value,tag,v_student,v_grade,CASE WHEN ev.sport='ES' THEN nullif(btrim(p->>'play_position'),'') END) RETURNING id INTO STRICT aid;
  IF ev.sport='AT' AND p_entry IS NOT NULL THEN
    DELETE FROM sports_ath_594e_private.permit
     WHERE tx=pg_catalog.txid_current() AND actor=auth.uid() AND kind='reserve'
       AND entry_id=en AND name=nm AND student_code IS NOT DISTINCT FROM v_student;
  END IF;
   IF v_mode IN ('football','futsal','basketball') THEN
     INSERT INTO public.sports_football_player_details(entry_id,roster_position,birth_date,jersey_number,player_role,player_note)
       VALUES(en,pos,v_birth,v_jersey,left(coalesce(p->>'player_role',''),59),left(coalesce(p->>'player_note',''),299));
   ELSIF v_mode='volleyball' THEN
     INSERT INTO public.sports_volleyball_player_forms(athlete_id,jersey_number,birth_date,weight_kg,height_cm,note)
       VALUES(aid,v_jersey::text,v_birth,(p->>'weight_kg')::numeric,(p->>'height_cm')::numeric,coalesce(p->>'note',''));
   ELSIF v_mode='takraw' THEN
     INSERT INTO public.sports_takraw_player_forms(athlete_id,birth_date,jersey_number)
       VALUES(aid,v_birth,v_jersey);
   ELSIF v_mode='tabletennis' THEN
     INSERT INTO public.sports_tt_player_forms(athlete_id,birth_date) VALUES(aid,v_birth);
   END IF;
  INSERT INTO gs_late_910.history(athlete_id,entry_id,event_id,school_id,actor_id,created_entry) VALUES(aid,en,p_event,p_school,auth.uid(),p_entry IS NULL);
  added:=added+1;
 END LOOP;
 RETURN jsonb_build_object('entry',en,'added',added,'total',pos);
END$after$);
 IF updated=replace(original,chr(13),'') THEN RAISE EXCEPTION 'STOP GS913: different source'; END IF;
 EXECUTE updated;
 IF (SELECT md5(btrim(replace(prosrc,chr(13),''),E'\n\t ')) FROM pg_proc
    WHERE oid='public.sports_official_add_911(uuid,uuid,uuid,integer,jsonb)'::regprocedure)
    IS DISTINCT FROM '91f514d366b3103d5c382219a3a69529' THEN RAISE EXCEPTION 'STOP GS913: verification failed'; END IF;
END $patch$;
ROLLBACK;
SELECT 'PREVIEW_ROLLED_BACK' AS status;
