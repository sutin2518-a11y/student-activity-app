-- GS 9.16.2 | Repair active coach certificate recipient snapshots for a roster
-- whose coach names have ALREADY been corrected. Does not modify entries,
-- athletes, staff, results, scores, placements or medal data.
-- Administrator explicitly pairs each OLD certificate with a CURRENT coach.
-- A correction atomically revokes old QR, creates new QR, transfers SAME number.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

DO $pre$
BEGIN
 IF to_regprocedure('public.sports_stage3_admin(uuid)') IS NULL
    OR to_regprocedure('public.sports_admin_correct_coaches_916(uuid,jsonb,text,timestamptz)') IS NULL
    OR to_regclass('public.sports_roster_staff') IS NULL
    OR to_regclass('public.sports_certificates_issued') IS NULL
    OR to_regclass('public.sports_cert_official_numbers') IS NULL
    OR to_regclass('public.sports_cert_number_claims_594l8b') IS NULL
    OR to_regclass('gs_admin_916.number_transfers') IS NULL
    OR to_regclass('public.sports_admin_registration_edits') IS NULL
    OR to_regclass('public.sports_audit_logs') IS NULL
 THEN RAISE EXCEPTION 'STOP_GS9162: install GS 9.16.1 SQL first'; END IF;
END $pre$;

-- Read ONLY certificates for this exact entry; no access to school/other entries.
CREATE OR REPLACE FUNCTION public.sports_admin_coach_cert_status_9162(p_entry uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $status$
DECLARE e public.sports_entries%ROWTYPE; staff jsonb; docs jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'โปรดเข้าสู่ระบบแม่แอดมิน' USING ERRCODE='42501'; END IF;
 SELECT * INTO e FROM public.sports_entries WHERE id=p_entry;
 IF NOT FOUND OR public.sports_stage3_admin(e.competition_id) IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'ไม่มีสิทธิ์แก้ไขเอกสารรายการนี้' USING ERRCODE='42501'; END IF;
 SELECT coaches INTO staff FROM public.sports_roster_staff WHERE entry_id=e.id;
 IF staff IS NULL OR staff='[]'::jsonb THEN
   staff:=jsonb_build_array(jsonb_build_object('name',e.coach_name));
   IF nullif(btrim(coalesce(e.assistant_coach,'')),'') IS NOT NULL THEN
     staff:=staff||jsonb_build_array(jsonb_build_object('name',e.assistant_coach));
   END IF;
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object(
     'id',i.id,'name',i.recipient_name,
     'official_number',n.number_no::text||'/'||n.year_be::text,
     'certificate_kind',i.certificate_kind,
     'has_number',n.certificate_id IS NOT NULL,
     'claim_matches',c.owner_id IS NOT NULL
   ) ORDER BY n.number_no,i.id),'[]'::jsonb)
 INTO docs
 FROM public.sports_certificates_issued i
 LEFT JOIN public.sports_cert_official_numbers n ON n.certificate_id=i.id
 LEFT JOIN public.sports_cert_number_claims_594l8b c ON
   c.year_be=n.year_be AND c.number_no=n.number_no AND c.range_id=n.range_id
   AND c.owner_kind='sport' AND c.owner_id=i.id
 WHERE i.entry_id=e.id AND i.competition_id=e.competition_id
   AND i.event_id=e.event_id AND i.school_id=e.school_id
   AND i.recipient_type='coach' AND i.is_active AND i.revoked_at IS NULL;
 RETURN jsonb_build_object('status','GS9162_STATUS','entry_id',e.id,
   'updated_at',e.updated_at,'coaches',staff,'certificates',docs);
END $status$;

-- One transaction for ALL pairs. No automated guessing of recipient positions.
CREATE OR REPLACE FUNCTION public.sports_admin_reconcile_coach_certs_9162(
 p_entry uuid, p_mappings jsonb, p_reason text, p_expected_updated_at timestamptz
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $apply$
DECLARE
 e public.sports_entries%ROWTYPE;
 staff jsonb; item jsonb; i public.sports_certificates_issued%ROWTYPE;
 n public.sports_cert_official_numbers%ROWTYPE;
 target_pos int; target_name text; old_name text; new_id bigint;
 changed int:=0; transferred int:=0; now_at timestamptz:=clock_timestamp();
 edit_id uuid:=gen_random_uuid();
 reason text:=btrim(coalesce(p_reason,''));
 doc_ids bigint[]:=ARRAY[]::bigint[];
 chosen_positions int[]:=ARRAY[]::int[];
 previous_defer text:=coalesce(pg_catalog.current_setting('sports_cert_594l4.defer_numbering',true),'');
 previous_old text:=coalesce(pg_catalog.current_setting('gs_admin_916.transfer_old',true),'');
 previous_new text:=coalesce(pg_catalog.current_setting('gs_admin_916.transfer_new',true),'');
 old_audit jsonb:='[]'::jsonb; new_audit jsonb:='[]'::jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'โปรดเข้าสู่ระบบแม่แอดมิน' USING ERRCODE='42501'; END IF;
 IF p_entry IS NULL THEN RAISE EXCEPTION 'ไม่พบใบสมัคร'; END IF;
 SELECT * INTO e FROM public.sports_entries WHERE id=p_entry FOR UPDATE;
 IF NOT FOUND OR public.sports_stage3_admin(e.competition_id) IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'เฉพาะแม่แอดมินของการแข่งขันเท่านั้น' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.sports_competitions c WHERE c.id=e.competition_id AND c.slug='phayao-secondary-group-sports-2569')
 THEN RAISE EXCEPTION 'การแข่งขันไม่ถูกต้อง'; END IF;
 IF e.status='withdrawn' THEN RAISE EXCEPTION 'ใบสมัครถูกถอนแล้ว'; END IF;
 IF p_expected_updated_at IS NULL OR e.updated_at IS DISTINCT FROM p_expected_updated_at
 THEN RAISE EXCEPTION 'ข้อมูลใบสมัครเปลี่ยนไปแล้ว กรุณาโหลดใหม่'; END IF;
 IF length(reason) NOT BETWEEN 8 AND 1000 THEN RAISE EXCEPTION 'ระบุเหตุผลอย่างน้อย 8 ตัวอักษร'; END IF;
 IF jsonb_typeof(p_mappings) IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_mappings) NOT BETWEEN 1 AND 20
 THEN RAISE EXCEPTION 'เลือกคู่ชื่อเกียรติบัตร 1–20 รายการ'; END IF;

 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(e.event_id::text),94723);
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(e.event_id::text),94724);
 PERFORM pg_catalog.pg_advisory_xact_lock(259107,2569);
 SELECT coaches INTO staff FROM public.sports_roster_staff WHERE entry_id=e.id FOR UPDATE;
 IF staff IS NULL OR staff='[]'::jsonb THEN
   staff:=jsonb_build_array(jsonb_build_object('name',e.coach_name));
   IF nullif(btrim(coalesce(e.assistant_coach,'')),'') IS NOT NULL THEN
     staff:=staff||jsonb_build_array(jsonb_build_object('name',e.assistant_coach));
   END IF;
 END IF;
 IF jsonb_typeof(staff) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'ทะเบียนครูรูปแบบไม่ถูกต้อง'; END IF;

 -- Validate the entire mapping BEFORE changing certificates.
 FOR item IN SELECT value FROM jsonb_array_elements(p_mappings) LOOP
   IF jsonb_typeof(item) IS DISTINCT FROM 'object'
      OR coalesce(item->>'certificate_id','') !~ '^[1-9][0-9]{0,17}$'
      OR coalesce(item->>'coach_position','') !~ '^[1-9][0-9]?$'
   THEN RAISE EXCEPTION 'ข้อมูลเลือกคู่ชื่อไม่ถูกต้อง'; END IF;
   target_pos:=(item->>'coach_position')::int;
   IF target_pos>jsonb_array_length(staff)
   THEN RAISE EXCEPTION 'ครูตำแหน่งที่เลือกไม่มีอยู่จริง'; END IF;
   target_name:=btrim(coalesce(staff->(target_pos-1)->>'name',''));
   IF char_length(target_name) NOT BETWEEN 2 AND 250
   THEN RAISE EXCEPTION 'ชื่อครูในใบสมัครไม่สมบูรณ์'; END IF;
   IF (item->>'certificate_id')::bigint=ANY(doc_ids) OR target_pos=ANY(chosen_positions)
   THEN RAISE EXCEPTION 'เลือกเลขเกียรติบัตรหรือครูซ้ำในคำขอ'; END IF;
   doc_ids:=array_append(doc_ids,(item->>'certificate_id')::bigint);
   chosen_positions:=array_append(chosen_positions,target_pos);
   SELECT * INTO i FROM public.sports_certificates_issued
     WHERE id=(item->>'certificate_id')::bigint FOR UPDATE;
   IF NOT FOUND OR i.entry_id IS DISTINCT FROM e.id OR i.competition_id IS DISTINCT FROM e.competition_id
      OR i.event_id IS DISTINCT FROM e.event_id OR i.school_id IS DISTINCT FROM e.school_id
      OR i.recipient_type IS DISTINCT FROM 'coach' OR i.is_active IS DISTINCT FROM TRUE OR i.revoked_at IS NOT NULL
   THEN RAISE EXCEPTION 'เกียรติบัตรไม่ได้อยู่ในใบสมัครนี้หรือถูกยกเลิกแล้ว'; END IF;
   IF i.recipient_name=target_name THEN RAISE EXCEPTION 'รายการนี้ชื่อเกียรติบัตรตรงแล้ว ไม่ต้องออกใหม่'; END IF;
   SELECT * INTO n FROM public.sports_cert_official_numbers WHERE certificate_id=i.id FOR UPDATE;
   IF NOT FOUND OR n.year_be<>2569 THEN RAISE EXCEPTION 'เกียรติบัตรไม่มีเลขทะเบียนปี 2569'; END IF;
   IF NOT EXISTS(SELECT 1 FROM public.sports_cert_number_claims_594l8b c
     WHERE c.year_be=n.year_be AND c.number_no=n.number_no
       AND c.range_id=n.range_id AND c.owner_kind='sport' AND c.owner_id=i.id)
   THEN RAISE EXCEPTION 'เลขทะเบียนกลางไม่ตรงกับเกียรติบัตรเดิม'; END IF;
   IF EXISTS(SELECT 1 FROM public.sports_certificates_issued other
     WHERE other.event_id=e.event_id AND other.school_id=e.school_id
       AND other.recipient_type='coach' AND other.recipient_name=target_name
       AND other.is_active AND other.revoked_at IS NULL)
   THEN RAISE EXCEPTION 'ครูที่เลือกมีเกียรติบัตรใช้งานอยู่แล้วในรายการนี้'; END IF;
 END LOOP;

 PERFORM pg_catalog.set_config('sports_cert_594l4.defer_numbering','on',true);
 FOR item IN SELECT value FROM jsonb_array_elements(p_mappings) LOOP
   target_pos:=(item->>'coach_position')::int;
   target_name:=btrim(staff->(target_pos-1)->>'name');
   SELECT * INTO i FROM public.sports_certificates_issued WHERE id=(item->>'certificate_id')::bigint FOR UPDATE;
   SELECT * INTO n FROM public.sports_cert_official_numbers WHERE certificate_id=i.id FOR UPDATE;
   old_name:=i.recipient_name;
   UPDATE public.sports_certificates_issued SET
      is_active=false,revoked_at=now_at,revoked_by=auth.uid(),
      revocation_reason=left('Admin แก้ผู้รับเกียรติบัตร: '||reason,1000)
    WHERE id=i.id;
   INSERT INTO public.sports_certificates_issued(
     competition_id,event_id,entry_id,school_id,
     recipient_type,recipient_key,recipient_name,school_name,event_name,
     competition_name,certificate_title,award_rank,certificate_kind,
     signer_name,signer_position,replaces_id
   ) VALUES (
     i.competition_id,i.event_id,i.entry_id,i.school_id,
     'coach',left('gs9162:'||edit_id::text||':'||i.id::text,200),target_name,
     i.school_name,i.event_name,i.competition_name,i.certificate_title,
     i.award_rank,i.certificate_kind,i.signer_name,i.signer_position,i.id
   ) RETURNING id INTO new_id;
   UPDATE public.sports_certificates_issued SET replaced_by=new_id,replacement_reason=reason WHERE id=i.id;
   PERFORM pg_catalog.set_config('gs_admin_916.transfer_old',i.id::text,true);
   PERFORM pg_catalog.set_config('gs_admin_916.transfer_new',new_id::text,true);
   UPDATE public.sports_cert_official_numbers SET certificate_id=new_id WHERE certificate_id=i.id;
   IF NOT FOUND THEN RAISE EXCEPTION 'ไม่สามารถโอนเลขทะเบียนเดิม'; END IF;
   IF NOT EXISTS(SELECT 1 FROM public.sports_cert_number_claims_594l8b c
     WHERE c.year_be=n.year_be AND c.number_no=n.number_no
       AND c.range_id=n.range_id AND c.owner_kind='sport' AND c.owner_id=new_id)
   THEN RAISE EXCEPTION 'โอนเลขทะเบียนกลางไม่สำเร็จ'; END IF;
   INSERT INTO gs_admin_916.number_transfers(competition_id,event_id,entry_id,
     old_certificate_id,new_certificate_id,year_be,number_no,
     old_recipient_name,new_recipient_name,recipient_type,reason,actor_id)
   VALUES(e.competition_id,e.event_id,e.id,i.id,new_id,n.year_be,n.number_no,
     old_name,target_name,'coach',reason,auth.uid());
   old_audit:=old_audit||jsonb_build_array(jsonb_build_object(
      'certificate_id',i.id,'recipient_name',old_name,'year_be',n.year_be,'number_no',n.number_no));
   new_audit:=new_audit||jsonb_build_array(jsonb_build_object(
      'certificate_id',new_id,'recipient_name',target_name,'year_be',n.year_be,'number_no',n.number_no));
   changed:=changed+1;transferred:=transferred+1;
 END LOOP;
 PERFORM pg_catalog.set_config('gs_admin_916.transfer_old',previous_old,true);
 PERFORM pg_catalog.set_config('gs_admin_916.transfer_new',previous_new,true);
 PERFORM pg_catalog.set_config('sports_cert_594l4.defer_numbering',previous_defer,true);
 INSERT INTO public.sports_admin_registration_edits(
   id,competition_id,event_id,entry_id,actor_id,reason,
   before_data,after_data,revoked_certificates,issued_certificates
 ) VALUES(edit_id,e.competition_id,e.event_id,e.id,auth.uid(),reason,
   jsonb_build_object('gs9162_old_certificates',old_audit),
   jsonb_build_object('gs9162_new_certificates',new_audit),changed,changed);
 INSERT INTO public.sports_audit_logs(actor_user_id,action,entity_table,details)
 VALUES(auth.uid(),'ADMIN_RECONCILE_COACH_CERT_GS9162','sports_certificates_issued',
   jsonb_build_object('entry_id',e.id,'edit_id',edit_id,'count',changed,'numbers_reused',transferred));
 RETURN jsonb_build_object('status','GS9162_RECONCILED','entry_id',e.id,
   'revoked',changed,'reissued',changed,'numbers_reused',transferred,
   'results_unchanged',true,'audit_id',edit_id);
END $apply$;

REVOKE ALL ON FUNCTION public.sports_admin_coach_cert_status_9162(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_admin_coach_cert_status_9162(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.sports_admin_reconcile_coach_certs_9162(uuid,jsonb,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_admin_reconcile_coach_certs_9162(uuid,jsonb,text,timestamptz) TO authenticated;

SELECT 'READY_GS9162' AS status,
  'No roster, result, score, medal, certificate or official number rows changed by installation' AS effect;
COMMIT;
