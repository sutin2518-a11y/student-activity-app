-- GS 9.16 | Principal-admin correction of one athlete/coach after published results.
-- Preserves scores, placement, school, event and all other recipients.
-- When replacing one recipient, cancel their old certificate/QR, create a new QR,
-- and atomically transfer the SAME registered 2569 number + central claim.
-- Execute ONCE in Supabase SQL Editor. No roster or certificate DATA changed at install.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

DO $pre$
BEGIN
 IF to_regprocedure('public.sports_stage3_admin(uuid)') IS NULL
 OR to_regprocedure('public.sports_admin_registration_detail(uuid)') IS NULL
 OR to_regprocedure('public.sports_ath_lock_roster()') IS NULL
 OR to_regprocedure('gs_late_915.guard_first()') IS NULL
 OR to_regprocedure('sports_cert_auto_594l_private.claim_sport_number_594l8b()') IS NULL
 OR to_regclass('public.sports_cert_number_claims_594l8b') IS NULL
 OR to_regclass('public.sports_cert_official_numbers') IS NULL
 OR to_regclass('public.sports_roster_staff') IS NULL
 OR to_regclass('public.sports_certificates_issued') IS NULL
 OR to_regclass('public.sports_admin_registration_edits') IS NULL
 THEN RAISE EXCEPTION 'STOP_GS916: prerequisite absent (GS9153, central certificate numbering)'; END IF;
 IF EXISTS(SELECT 1 FROM public.sports_cert_official_numbers n
  LEFT JOIN public.sports_cert_number_claims_594l8b c
  ON c.year_be=n.year_be AND c.number_no=n.number_no
     AND c.range_id=n.range_id AND c.owner_kind='sport' AND c.owner_id=n.certificate_id
  WHERE n.year_be=2569 AND c.owner_id IS NULL)
 THEN RAISE EXCEPTION 'STOP_GS916: existing central number/claim mismatch'; END IF;
END $pre$;

CREATE SCHEMA IF NOT EXISTS gs_admin_916;
REVOKE ALL ON SCHEMA gs_admin_916 FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS gs_admin_916.number_transfers (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 competition_id uuid NOT NULL,
 event_id uuid NOT NULL,
 entry_id uuid NOT NULL,
 old_certificate_id bigint NOT NULL REFERENCES public.sports_certificates_issued(id) ON DELETE RESTRICT,
 new_certificate_id bigint NOT NULL REFERENCES public.sports_certificates_issued(id) ON DELETE RESTRICT,
 year_be integer NOT NULL,
 number_no integer NOT NULL,
 old_recipient_name text NOT NULL,
 new_recipient_name text NOT NULL,
 recipient_type text NOT NULL,
 reason text NOT NULL,
 actor_id uuid NOT NULL,
 transferred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(old_certificate_id),UNIQUE(new_certificate_id)
);
ALTER TABLE gs_admin_916.number_transfers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gs_admin_916.number_transfers FROM PUBLIC,anon,authenticated;

-- Keep the existing late-registration lock for all school/referee accounts.
-- A verified principal admin may update ONE existing athlete in the same entry,
-- only while the corresponding guarded RPC marks that exact entry in this transaction.
DO $patch$
DECLARE src text; needle text; addon text;
BEGIN
 SELECT pg_get_functiondef('gs_late_915.guard_first()'::regprocedure) INTO src;
 IF strpos(src,'gs_admin_916.correction_entry')=0 THEN
   needle:='IF actor_id IS NOT NULL THEN';
   IF strpos(src,needle)=0 THEN RAISE EXCEPTION 'STOP_GS916: late roster guard changed'; END IF;
   addon:=$branch$
 IF TG_OP='UPDATE' AND OLD.entry_id=NEW.entry_id
    AND pg_catalog.current_setting('gs_admin_916.correction_entry',true)=NEW.entry_id::text
    AND auth.uid() IS NOT NULL AND EXISTS(
      SELECT 1 FROM public.sports_entries e WHERE e.id=NEW.entry_id
      AND public.sports_stage3_admin(e.competition_id) IS TRUE)
 THEN RETURN NEW; END IF;
 $branch$;
   EXECUTE replace(src,needle,addon||needle);
 END IF;
END $patch$;

-- The athletics official roster lock must still take its ordinary locks.
-- Skip ONLY the freeze checks for the exact entry being corrected by the principal admin;
-- match/event/award/heat/attendance tables are never modified by this correction RPC.
DO $patch$
DECLARE src text; needle text; addon text;
BEGIN
 SELECT pg_get_functiondef('public.sports_ath_lock_roster()'::regprocedure) INTO src;
 IF strpos(src,'gs_admin_916.correction_entry')=0 THEN
   needle:='-- Freeze only materialized entrants';
   IF strpos(src,needle)=0 OR strpos(src,'94723')=0 THEN
     RAISE EXCEPTION 'STOP_GS916: athletics roster lock changed; do not overwrite';
   END IF;
   addon:=$branch$
 IF TG_OP='UPDATE' AND pg_catalog.current_setting('gs_admin_916.correction_entry',true) IS NOT NULL
    AND auth.uid() IS NOT NULL
 THEN
  IF TG_TABLE_NAME='sports_athletes' AND OLD.entry_id=NEW.entry_id
    AND pg_catalog.current_setting('gs_admin_916.correction_entry',true)=NEW.entry_id::text
    AND EXISTS(SELECT 1 FROM public.sports_entries e WHERE e.id=NEW.entry_id
       AND public.sports_stage3_admin(e.competition_id) IS TRUE)
  THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME='sports_entries' AND OLD.id=NEW.id
    AND OLD.event_id=NEW.event_id AND OLD.school_id=NEW.school_id
    AND pg_catalog.current_setting('gs_admin_916.correction_entry',true)=NEW.id::text
    AND (to_jsonb(NEW)-ARRAY['coach_name','assistant_coach','updated_at'])
       IS NOT DISTINCT FROM (to_jsonb(OLD)-ARRAY['coach_name','assistant_coach','updated_at'])
    AND public.sports_stage3_admin(NEW.competition_id) IS TRUE
  THEN RETURN NEW; END IF;
 END IF;
 $branch$;
   EXECUTE replace(src,needle,addon||needle);
 END IF;
END $patch$;

-- Preserve the central register's immutability guard for EVERY other update.
-- The exception is cryptographically scoped by Auth + the exact old/new certificates,
-- same event/entry/kind/type, and a revoked→replacement link created in this RPC.
DO $patch$
DECLARE src text; needle text; addon text;
BEGIN
 SELECT pg_get_functiondef('sports_cert_auto_594l_private.claim_sport_number_594l8b()'::regprocedure) INTO src;
 IF strpos(src,'gs_admin_916.transfer_old')=0 THEN
   needle:='IF TG_OP=''UPDATE'' THEN';
   IF strpos(src,needle)=0 OR strpos(src,'issued number is immutable')=0 THEN
     RAISE EXCEPTION 'STOP_GS916: immutable number claim trigger changed';
   END IF;
   addon:=$branch$
 IF TG_OP='UPDATE'
   AND OLD.year_be=2569 AND OLD.year_be=NEW.year_be
   AND OLD.number_no=NEW.number_no AND OLD.range_id=NEW.range_id
   AND OLD.template_id=NEW.template_id AND OLD.allocated_by=NEW.allocated_by
   AND OLD.allocated_at=NEW.allocated_at
   AND OLD.certificate_id<>NEW.certificate_id
   AND pg_catalog.current_setting('gs_admin_916.transfer_old',true)=OLD.certificate_id::text
   AND pg_catalog.current_setting('gs_admin_916.transfer_new',true)=NEW.certificate_id::text
   AND auth.uid() IS NOT NULL
   AND EXISTS(
     SELECT 1 FROM public.sports_certificates_issued o
      JOIN public.sports_certificates_issued n ON n.id=NEW.certificate_id
     WHERE o.id=OLD.certificate_id
       AND o.revoked_at IS NOT NULL AND NOT o.is_active
       AND n.revoked_at IS NULL AND n.is_active
       AND o.competition_id=n.competition_id AND o.event_id=n.event_id
       AND o.entry_id=n.entry_id AND o.school_id=n.school_id
       AND o.recipient_type=n.recipient_type AND o.certificate_kind=n.certificate_kind
       AND o.award_rank IS NOT DISTINCT FROM n.award_rank
       AND o.replaced_by=n.id AND n.replaces_id=o.id
       AND public.sports_stage3_admin(o.competition_id) IS TRUE
   )
 THEN
   UPDATE public.sports_cert_number_claims_594l8b c SET owner_id=NEW.certificate_id
   WHERE c.year_be=OLD.year_be AND c.number_no=OLD.number_no
     AND c.range_id=OLD.range_id AND c.owner_kind='sport' AND c.owner_id=OLD.certificate_id;
   IF NOT FOUND THEN RAISE EXCEPTION 'STOP_GS916: central claim no longer matches old certificate'; END IF;
   RETURN NEW;
 END IF;
 $branch$;
   EXECUTE replace(src,needle,addon||needle);
 END IF;
END $patch$;

-- Single-recipient correction avoids deleting/recreating entire rosters. Thus sports
-- specialized forms, photographs, and athletics call-room rows retain their IDs.
CREATE OR REPLACE FUNCTION public.sports_admin_correct_recipient_916(
 p_entry uuid,p_type text,p_position integer,p_new_name text,p_new_code text,
 p_new_phone text,p_reason text,p_expected_updated_at timestamptz
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
 en public.sports_entries%ROWTYPE;
 a public.sports_athletes%ROWTYPE;
 staff jsonb; person jsonb;
 old_name text; new_name text:=btrim(coalesce(p_new_name,''));
 new_code text:=nullif(btrim(coalesce(p_new_code,'')),'');
 reason text:=btrim(coalesce(p_reason,''));
 now_at timestamptz:=clock_timestamp();
 old_doc public.sports_certificates_issued%ROWTYPE;
 new_doc bigint;
 registered public.sports_cert_official_numbers%ROWTYPE;
 changed int:=0; reused int:=0;
 prev_entry_setting text:=coalesce(pg_catalog.current_setting('gs_admin_916.correction_entry',true),'');
 prev_old_setting text:=coalesce(pg_catalog.current_setting('gs_admin_916.transfer_old',true),'');
 prev_new_setting text:=coalesce(pg_catalog.current_setting('gs_admin_916.transfer_new',true),'');
 prev_auto_setting text:=coalesce(pg_catalog.current_setting('sports_cert_594l4.defer_numbering',true),'');
 snapshot_before jsonb; snapshot_after jsonb; edit_id uuid:=gen_random_uuid();
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบแม่แอดมิน' USING ERRCODE='42501'; END IF;
 IF p_type NOT IN ('athlete','coach') OR p_position IS NULL OR p_position NOT BETWEEN 1 AND 200
 THEN RAISE EXCEPTION 'ประเภทหรือรายการบุคคลไม่ถูกต้อง'; END IF;
 IF char_length(new_name) NOT BETWEEN 2 AND 250 THEN RAISE EXCEPTION 'กรุณาระบุชื่อ–สกุลผู้รับใหม่'; END IF;
 IF char_length(reason) NOT BETWEEN 8 AND 1000 THEN RAISE EXCEPTION 'ระบุเหตุผลแก้ไข 8–1000 ตัวอักษร'; END IF;
 SELECT * INTO en FROM public.sports_entries WHERE id=p_entry FOR UPDATE;
 IF NOT FOUND OR public.sports_stage3_admin(en.competition_id) IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'เฉพาะแม่แอดมินหลักของการแข่งขันเท่านั้น' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.sports_competitions c WHERE c.id=en.competition_id AND c.slug='phayao-secondary-group-sports-2569')
 THEN RAISE EXCEPTION 'การแข่งขันไม่ถูกต้อง'; END IF;
 IF en.status='withdrawn' THEN RAISE EXCEPTION 'ใบสมัครถูกถอนแล้ว'; END IF;
 IF p_expected_updated_at IS NULL OR en.updated_at IS DISTINCT FROM p_expected_updated_at
 THEN RAISE EXCEPTION 'ข้อมูลเปลี่ยนแล้ว กรุณาโหลดใบสมัครใหม่'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(en.event_id::text),94723);
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(en.event_id::text),94724);
 PERFORM pg_catalog.pg_advisory_xact_lock(259107,2569);
 IF p_type='athlete' THEN
   SELECT * INTO a FROM public.sports_athletes
      WHERE id=(SELECT id FROM public.sports_athletes WHERE entry_id=en.id
        ORDER BY roster_position NULLS LAST,full_name,id LIMIT 1 OFFSET (p_position-1)) FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'ไม่พบนักกีฬาลำดับที่เลือก กรุณาโหลดใหม่'; END IF;
   old_name:=a.full_name;
   IF new_code IS NOT NULL AND EXISTS(SELECT 1 FROM public.sports_athletes other
        WHERE other.entry_id=en.id AND other.id<>a.id AND other.student_code=new_code)
   THEN RAISE EXCEPTION 'รหัสนักเรียนซ้ำในใบสมัคร'; END IF;
   IF EXISTS(SELECT 1 FROM public.sports_athletes other
      WHERE other.entry_id=en.id AND other.id<>a.id AND other.full_name=new_name)
   THEN RAISE EXCEPTION 'ชื่อใหม่ซ้ำกับนักกีฬาในทีม'; END IF;
   snapshot_before:=jsonb_build_object('type','athlete','athlete_id',a.id,'position',p_position,
      'name',old_name,'student_code',a.student_code);
   PERFORM pg_catalog.set_config('gs_admin_916.correction_entry',en.id::text,true);
   UPDATE public.sports_athletes SET full_name=new_name,student_code=new_code WHERE id=a.id;
   snapshot_after:=jsonb_build_object('type','athlete','athlete_id',a.id,'position',p_position,
      'name',new_name,'student_code',new_code);
 ELSE
   SELECT coaches INTO staff FROM public.sports_roster_staff WHERE entry_id=en.id FOR UPDATE;
   IF staff IS NULL OR staff='[]'::jsonb THEN
     IF nullif(btrim(coalesce(en.coach_name,'')),'') IS NULL
     THEN RAISE EXCEPTION 'ไม่มีครูผู้ควบคุมในใบสมัครเดิม'; END IF;
     staff:=jsonb_build_array(jsonb_build_object('name',en.coach_name,'phone',''));
     IF nullif(btrim(coalesce(en.assistant_coach,'')),'') IS NOT NULL THEN
       staff:=staff||jsonb_build_array(jsonb_build_object('name',en.assistant_coach,'phone',''));
     END IF;
   END IF;
   IF jsonb_typeof(staff)<>'array' OR p_position>jsonb_array_length(staff)
   THEN RAISE EXCEPTION 'ไม่พบครูผู้ควบคุมลำดับที่เลือก'; END IF;
   person:=staff->(p_position-1);
   old_name:=btrim(coalesce(person->>'name',''));
   IF old_name='' THEN RAISE EXCEPTION 'รายชื่อครูผู้ควบคุมเดิมว่าง'; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(staff) WITH ORDINALITY s(j,pos)
      WHERE pos<>p_position AND btrim(s.j->>'name')=new_name)
   THEN RAISE EXCEPTION 'ชื่อครูซ้ำในทีม'; END IF;
   IF coalesce(p_new_phone,'')<>'' AND regexp_replace(p_new_phone,'[ ()-]','','g') !~ '^[+]?[0-9]{9,15}$'
   THEN RAISE EXCEPTION 'หมายเลขโทรศัพท์ครูไม่ถูกต้อง'; END IF;
   snapshot_before:=jsonb_build_object('type','coach','position',p_position,
      'name',old_name,'phone',person->>'phone');
   staff:=jsonb_set(staff,ARRAY[(p_position-1)::text],person||jsonb_build_object(
     'name',new_name,'phone',coalesce(nullif(btrim(p_new_phone),''),coalesce(person->>'phone',''))));
   INSERT INTO public.sports_roster_staff(entry_id,coaches) VALUES(en.id,staff)
     ON CONFLICT(entry_id) DO UPDATE SET coaches=excluded.coaches;
   PERFORM pg_catalog.set_config('gs_admin_916.correction_entry',en.id::text,true);
   IF p_position IN(1,2) THEN
     UPDATE public.sports_entries SET
       coach_name=CASE WHEN p_position=1 THEN new_name ELSE coach_name END,
       assistant_coach=CASE WHEN p_position=2 THEN new_name ELSE assistant_coach END,
       updated_at=now_at WHERE id=en.id;
   END IF;
   snapshot_after:=jsonb_build_object('type','coach','position',p_position,
      'name',new_name,'phone',staff->(p_position-1)->>'phone');
 END IF;

 -- A correction of phone or student code alone never revokes any certificate.
 IF old_name IS DISTINCT FROM new_name THEN
   IF p_type='coach' AND EXISTS(SELECT 1 FROM jsonb_array_elements(staff) c
      WHERE btrim(c->>'name')=old_name)
   THEN RAISE EXCEPTION 'ชื่อครูเดิมซ้ำอยู่ในทีม โปรดแยกรายชื่อก่อนแก้เกียรติบัตร'; END IF;
   IF EXISTS(SELECT 1 FROM public.sports_certificates_issued i
      WHERE i.entry_id=en.id AND i.recipient_type=p_type
        AND i.recipient_name=new_name AND i.is_active AND i.revoked_at IS NULL)
   THEN RAISE EXCEPTION 'มีเกียรติบัตรใช้งานอยู่ในชื่อใหม่แล้ว ไม่ควรออกซ้ำ'; END IF;
   IF EXISTS(SELECT 1 FROM public.sports_certificates_issued i
      WHERE i.entry_id=en.id AND i.recipient_type=p_type
        AND i.recipient_name=old_name AND i.is_active AND i.revoked_at IS NULL
      GROUP BY i.recipient_type,i.recipient_name HAVING count(DISTINCT i.certificate_kind)>1)
   THEN RAISE EXCEPTION 'ผู้รับเดิมมีเกียรติบัตรรางวัลและเข้าร่วมพร้อมกัน โปรดตรวจสถานะเอกสารก่อน'; END IF;
   IF EXISTS(SELECT 1 FROM public.sports_athletes x WHERE x.entry_id=en.id
      AND x.full_name=old_name)
      AND p_type='athlete'
   THEN RAISE EXCEPTION 'ชื่อเดิมซ้ำกับนักกีฬาคนอื่น ตรวจสอบรายชื่อก่อนเปลี่ยน'; END IF;
   -- Do not touch another school's or another team's active certificate through
   -- the automatic award/participation supersede trigger.
   IF EXISTS(SELECT 1 FROM public.sports_certificates_issued i
      WHERE i.event_id=en.event_id AND i.school_id=en.school_id
        AND i.entry_id IS DISTINCT FROM en.id AND i.recipient_type=p_type
        AND i.recipient_name=new_name AND i.is_active AND i.revoked_at IS NULL)
   THEN RAISE EXCEPTION 'ชื่อผู้รับใหม่มีเกียรติบัตรในทีมอื่นของรายการนี้อยู่แล้ว โปรดตรวจสอบก่อน'; END IF;
   -- Disable automatic allocation during this atomic replacement. The old serial
   -- is moved to the new certificate, NOT consumed again from the central range.
   PERFORM pg_catalog.set_config('sports_cert_594l4.defer_numbering','on',true);
   FOR old_doc IN SELECT * FROM public.sports_certificates_issued i
      WHERE i.entry_id=en.id AND i.recipient_type=p_type AND i.recipient_name=old_name
        AND i.is_active AND i.revoked_at IS NULL ORDER BY i.id FOR UPDATE
   LOOP
      SELECT * INTO registered FROM public.sports_cert_official_numbers n WHERE n.certificate_id=old_doc.id FOR UPDATE;
      UPDATE public.sports_certificates_issued SET
         is_active=false,revoked_at=now_at,revoked_by=auth.uid(),
         revocation_reason=left('Admin เปลี่ยนผู้รับ: '||reason,1000)
       WHERE id=old_doc.id;
      INSERT INTO public.sports_certificates_issued(
       competition_id,event_id,entry_id,school_id,
       recipient_type,recipient_key,recipient_name,school_name,event_name,
       competition_name,certificate_title,award_rank,certificate_kind,
       signer_name,signer_position,replaces_id)
      VALUES(old_doc.competition_id,old_doc.event_id,old_doc.entry_id,old_doc.school_id,
       old_doc.recipient_type,left('gs916:'||edit_id::text||':'||old_doc.id::text,200),
       new_name,old_doc.school_name,old_doc.event_name,old_doc.competition_name,
       old_doc.certificate_title,old_doc.award_rank,old_doc.certificate_kind,
       old_doc.signer_name,old_doc.signer_position,old_doc.id)
      RETURNING id INTO new_doc;
      UPDATE public.sports_certificates_issued SET replaced_by=new_doc,replacement_reason=reason
       WHERE id=old_doc.id;
      IF registered.certificate_id IS NOT NULL THEN
         PERFORM pg_catalog.set_config('gs_admin_916.transfer_old',old_doc.id::text,true);
         PERFORM pg_catalog.set_config('gs_admin_916.transfer_new',new_doc::text,true);
         UPDATE public.sports_cert_official_numbers SET certificate_id=new_doc
          WHERE certificate_id=old_doc.id;
         IF NOT FOUND THEN RAISE EXCEPTION 'STOP_GS916: official number transfer failed'; END IF;
         INSERT INTO gs_admin_916.number_transfers(competition_id,event_id,entry_id,
           old_certificate_id,new_certificate_id,year_be,number_no,
           old_recipient_name,new_recipient_name,recipient_type,reason,actor_id)
         VALUES(en.competition_id,en.event_id,en.id,old_doc.id,new_doc,
           registered.year_be,registered.number_no,old_name,new_name,p_type,reason,auth.uid());
         reused:=reused+1;
      END IF;
      changed:=changed+1;
   END LOOP;
   PERFORM pg_catalog.set_config('gs_admin_916.transfer_old','',true);
   PERFORM pg_catalog.set_config('gs_admin_916.transfer_new','',true);
   PERFORM pg_catalog.set_config('sports_cert_594l4.defer_numbering',prev_auto_setting,true);
 END IF;
 IF p_type='athlete' OR p_position>2 THEN
   UPDATE public.sports_entries SET updated_at=now_at WHERE id=en.id;
 END IF;
 PERFORM pg_catalog.set_config('gs_admin_916.correction_entry',prev_entry_setting,true);
 INSERT INTO public.sports_admin_registration_edits(
   id,competition_id,event_id,entry_id,actor_id,reason,before_data,after_data,
   revoked_certificates,issued_certificates)
 VALUES(edit_id,en.competition_id,en.event_id,en.id,auth.uid(),reason,
   jsonb_build_object('gs916_correction',snapshot_before),
   jsonb_build_object('gs916_correction',snapshot_after),changed,changed);
 INSERT INTO public.sports_audit_logs(actor_user_id,action,entity_table,details)
 VALUES(auth.uid(),'ADMIN_CORRECT_RECIPIENT_GS916','sports_entries',
   jsonb_build_object('entry_id',en.id,'type',p_type,'position',p_position,
    'edit_id',edit_id,'certificates_replaced',changed,'numbers_reused',reused));
 -- Ensures every moved serial remains uniquely claimed by its new active certificate.
 IF EXISTS(SELECT 1 FROM gs_admin_916.number_transfers t
   JOIN public.sports_cert_official_numbers n ON n.year_be=t.year_be AND n.number_no=t.number_no
   LEFT JOIN public.sports_cert_number_claims_594l8b c
      ON c.year_be=n.year_be AND c.number_no=n.number_no AND c.owner_kind='sport'
      AND c.owner_id=t.new_certificate_id
   WHERE t.entry_id=en.id AND t.new_certificate_id=n.certificate_id AND c.owner_id IS NULL)
 THEN RAISE EXCEPTION 'STOP_GS916: central claim mismatch after replacement'; END IF;
 RETURN jsonb_build_object('status','GS916_CORRECTED','entry_id',en.id,
   'edit_id',edit_id,'revoked_certificates',changed,'issued_certificates',changed,
   'reused_official_numbers',reused,'results_unchanged',true);
END $fn$;
REVOKE ALL ON FUNCTION public.sports_admin_correct_recipient_916(uuid,text,integer,text,text,text,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_admin_correct_recipient_916(uuid,text,integer,text,text,text,text,timestamptz) TO authenticated;

-- GS 9.16.1 | All coach name/phone changes in ONE atomic admin operation.
-- Calls the individually guarded GS916 function inside this same SQL transaction.
-- If any row fails, every preceding coach correction and certificate transfer rolls back.
CREATE OR REPLACE FUNCTION public.sports_admin_correct_coaches_916(
 p_entry uuid, p_changes jsonb, p_reason text, p_expected_updated_at timestamptz
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $batch$
DECLARE
 en public.sports_entries%ROWTYPE;
 staff jsonb;
 ch jsonb;
 n integer;
 old_name text;
 new_name text;
 new_phone text;
 current_updated_at timestamptz;
 receipt jsonb;
 total_revoked integer:=0;
 total_issued integer:=0;
 total_reused integer:=0;
 processed integer:=0;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบแม่แอดมิน' USING ERRCODE='42501'; END IF;
 SELECT * INTO en FROM public.sports_entries WHERE id=p_entry FOR UPDATE;
 IF NOT FOUND OR public.sports_stage3_admin(en.competition_id) IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'เฉพาะแม่แอดมินหลักเท่านั้น' USING ERRCODE='42501'; END IF;
 IF p_expected_updated_at IS NULL OR en.updated_at IS DISTINCT FROM p_expected_updated_at
 THEN RAISE EXCEPTION 'ใบสมัครมีการเปลี่ยนแปลง กรุณาโหลดข้อมูลล่าสุด'; END IF;
 IF jsonb_typeof(p_changes) IS DISTINCT FROM 'array' OR jsonb_array_length(p_changes) NOT BETWEEN 1 AND 20
 THEN RAISE EXCEPTION 'ต้องแก้ไขครู 1–20 รายการ'; END IF;
 IF char_length(btrim(coalesce(p_reason,''))) NOT BETWEEN 8 AND 1000
 THEN RAISE EXCEPTION 'ระบุเหตุผลอย่างน้อย 8 ตัวอักษร'; END IF;
 SELECT coaches INTO staff FROM public.sports_roster_staff WHERE entry_id=en.id FOR UPDATE;
 IF staff IS NULL OR staff='[]'::jsonb THEN
   staff:=jsonb_build_array(jsonb_build_object('name',en.coach_name,'phone',''));
   IF nullif(btrim(coalesce(en.assistant_coach,'')),'') IS NOT NULL THEN
     staff:=staff||jsonb_build_array(jsonb_build_object('name',en.assistant_coach,'phone',''));
   END IF;
 END IF;
 IF jsonb_typeof(staff) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'ข้อมูลครูผู้ควบคุมไม่ถูกต้อง'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(p_changes) AS items(elem) WHERE
       jsonb_typeof(elem) IS DISTINCT FROM 'object'
       OR coalesce(elem->>'position','') !~ '^[1-9][0-9]?$'
       OR (elem->>'position')::integer>jsonb_array_length(staff)
       OR nullif(btrim(coalesce(elem->>'old_name','')),'') IS NULL
       OR nullif(btrim(coalesce(elem->>'new_name','')),'') IS NULL)>0
 THEN RAISE EXCEPTION 'ข้อมูลแก้ไขครูไม่ครบหรือเลขลำดับไม่ถูกต้อง'; END IF;
 IF (SELECT count(distinct (elem->>'position')::integer) FROM jsonb_array_elements(p_changes) AS items(elem))
    <>jsonb_array_length(p_changes)
 THEN RAISE EXCEPTION 'ห้ามแก้ครูตำแหน่งเดิมซ้ำในคำขอเดียว'; END IF;
 -- Compare ALL old identities before writing ANY row, rather than trusting
 -- an outdated client selection or a self-reported target name.
 FOR ch IN SELECT elem FROM jsonb_array_elements(p_changes) AS items(elem) LOOP
   n:=(ch->>'position')::integer;
   old_name:=btrim(coalesce(staff->(n-1)->>'name',''));
   IF old_name IS DISTINCT FROM btrim(ch->>'old_name')
   THEN RAISE EXCEPTION 'ข้อมูลครูคนที่ % ถูกแก้ไขแล้ว กรุณารีเฟรช',n; END IF;
 END LOOP;
 FOR ch IN SELECT elem FROM jsonb_array_elements(p_changes) AS items(elem) ORDER BY (elem->>'position')::integer LOOP
   n:=(ch->>'position')::integer;
   new_name:=btrim(ch->>'new_name');
   new_phone:=coalesce(ch->>'new_phone','');
   SELECT updated_at INTO current_updated_at FROM public.sports_entries WHERE id=p_entry;
   receipt:=public.sports_admin_correct_recipient_916(
     p_entry,'coach',n,new_name,'',new_phone,p_reason,current_updated_at
   );
   IF receipt->>'status' IS DISTINCT FROM 'GS916_CORRECTED'
   THEN RAISE EXCEPTION 'ไม่สามารถบันทึกครูคนที่ %',n; END IF;
   total_revoked:=total_revoked+coalesce((receipt->>'revoked_certificates')::integer,0);
   total_issued:=total_issued+coalesce((receipt->>'issued_certificates')::integer,0);
   total_reused:=total_reused+coalesce((receipt->>'reused_official_numbers')::integer,0);
   processed:=processed+1;
 END LOOP;
 RETURN jsonb_build_object('status','GS916_COACHES_CORRECTED',
   'coaches_updated',processed,'revoked_certificates',total_revoked,
   'issued_certificates',total_issued,'reused_official_numbers',total_reused,
   'results_unchanged',true,'entry_id',en.id);
END $batch$;
REVOKE ALL ON FUNCTION public.sports_admin_correct_coaches_916(uuid,jsonb,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_admin_correct_coaches_916(uuid,jsonb,text,timestamptz) TO authenticated;

-- The admin detail endpoint reports settled status to disable the legacy
-- full-roster replacement path. Only the position-specific correction RPC can
-- edit a published roster; this prevents deletion of sports-specific form rows.
DO $detail$
DECLARE src text; needle text;
BEGIN
 SELECT pg_get_functiondef('public.sports_admin_registration_detail(uuid)'::regprocedure) INTO src;
 IF strpos(src,'''gs916_settled''')=0 THEN
   needle:='''updated_at'',v_entry.updated_at,''players'',v_players';
   IF strpos(src,needle)=0 THEN RAISE EXCEPTION 'STOP_GS916: admin detail signature changed'; END IF;
   EXECUTE replace(src,needle,
    '''updated_at'',v_entry.updated_at,''gs916_settled'',coalesce(gs_late_915.settled(v_entry.event_id),false),''players'',v_players');
 END IF;
END $detail$;

-- A guarded table update does not require a new copy of any certificate settings.
DO $post$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_proc WHERE oid=to_regprocedure('public.sports_admin_correct_coaches_916(uuid,jsonb,text,timestamptz)') AND prosecdef)
 OR NOT EXISTS(SELECT 1 FROM pg_catalog.pg_proc WHERE oid=to_regprocedure('public.sports_admin_correct_recipient_916(uuid,text,integer,text,text,text,text,timestamptz)') AND prosecdef)
 OR NOT EXISTS(SELECT 1 FROM pg_catalog.pg_trigger WHERE tgname='sports_cert_claim_594l8b' AND tgenabled IN ('O','A'))
 THEN RAISE EXCEPTION 'STOP_GS916: procedure/numbering safety not active'; END IF;
END $post$;
SELECT 'READY_GS9161' AS status,
 (SELECT count(*) FROM public.sports_entries) AS entries_unchanged,
 (SELECT count(*) FROM public.sports_cert_official_numbers) AS official_numbers_unchanged,
 (SELECT count(*) FROM gs_admin_916.number_transfers) AS transfers_at_install;
COMMIT;
NOTIFY pgrst,'reload schema';
