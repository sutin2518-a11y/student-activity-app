-- v33.59.4a: restricted call-room identity correction (additive except exact guarded trigger patch).
-- No roster writes at install. Does not change attendance, lane, result or award.
BEGIN;
SET LOCAL lock_timeout='5s';
CREATE SCHEMA IF NOT EXISTS sports_ath_594a_private;
REVOKE ALL ON SCHEMA sports_ath_594a_private FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS sports_ath_594a_private.correction_permit (
 tx bigint PRIMARY KEY, actor uuid NOT NULL, athlete_id uuid NOT NULL, entry_id uuid NOT NULL,
 old_row jsonb NOT NULL, new_name text NOT NULL, new_code text
);
REVOKE ALL ON TABLE sports_ath_594a_private.correction_permit FROM PUBLIC,anon,authenticated;
ALTER TABLE sports_ath_594a_private.correction_permit ENABLE ROW LEVEL SECURITY;
-- Only an internal one-row permit, created by the permission-checked RPC, can bypass
-- the freeze for precisely the authorized name/code update. Never disable triggers.
DO $patch$
DECLARE src text; source_hash text; anchor text:=' -- Freeze only materialized entrants that officials have begun processing.';
 fragment text:=$fragment$
 IF TG_TABLE_NAME='sports_athletes' AND TG_OP='UPDATE' THEN
   IF EXISTS(SELECT 1 FROM sports_ath_594a_private.correction_permit k
      WHERE k.tx=pg_catalog.txid_current() AND k.actor=auth.uid()
        AND k.athlete_id=OLD.id AND k.entry_id=OLD.entry_id
        AND k.old_row=to_jsonb(OLD) AND k.new_name=NEW.full_name
        AND k.new_code IS NOT DISTINCT FROM NEW.student_code
        AND (to_jsonb(NEW)-ARRAY['full_name','student_code']) IS NOT DISTINCT FROM (to_jsonb(OLD)-ARRAY['full_name','student_code']))
   THEN RETURN NEW; END IF;
 END IF;
$fragment$;
BEGIN
 SELECT pg_get_functiondef(p.oid),md5(btrim(replace(p.prosrc,chr(13),''),E'\n\r ')) INTO STRICT src,source_hash FROM pg_catalog.pg_proc p WHERE p.oid=to_regprocedure('public.sports_ath_lock_roster()');
 IF strpos(src,'sports_ath_594a_private.correction_permit')>0 THEN
   IF strpos(src,fragment)=0 THEN RAISE EXCEPTION 'STOP: correction trigger patch differs'; END IF;
 ELSE
   IF source_hash<>'2b3ac8dc89921e52e614825502bafbdd' OR length(src)-length(replace(src,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'STOP: unexpected live roster freeze function (hash %)',source_hash; END IF;
   EXECUTE replace(src,anchor,fragment||anchor);
 END IF;
END $patch$;
CREATE OR REPLACE FUNCTION public.sports_ath_callroom_correct_identity_594a(p_session uuid,p_person uuid,p_athlete uuid,p_expected timestamptz,p_name text,p_student_code text,p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE r public.sports_ath_rounds%ROWTYPE; p public.sports_ath_people%ROWTYPE; a public.sports_athletes%ROWTYPE; e public.sports_entries%ROWTYPE; ev public.sports_events%ROWTYPE; actor uuid:=auth.uid(); c uuid; nm text:=btrim(coalesce(p_name,'')); cd text:=nullif(btrim(p_student_code),''); why text:=btrim(coalesce(p_reason,'')); old_links jsonb; newnorm text; expected_gender text; corrected_gender text;
BEGIN
 IF actor IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบ' USING ERRCODE='42501'; END IF;
 SELECT id INTO STRICT c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 SELECT ar.* INTO STRICT r FROM public.sports_ath_rounds ar JOIN public.sports_schedule_sessions ss ON ss.id=ar.session_id AND ss.event_id=ar.event_id WHERE ar.session_id=p_session AND ss.competition_id=c AND ss.status='published';
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(r.event_id::text),94723);
 SELECT * INTO STRICT r FROM public.sports_ath_rounds WHERE session_id=p_session FOR UPDATE;
 IF r.state<>'open' OR public.sports_ath_access(r.event_id,'call') IS DISTINCT FROM true OR public.sports_award_is_published(r.event_id) IS DISTINCT FROM false THEN RAISE EXCEPTION 'ไม่มีสิทธิ์แก้ไข หรือรอบไม่ได้เปิดรายงานตัว' USING ERRCODE='42501'; END IF;
 SELECT * INTO STRICT ev FROM public.sports_events WHERE id=r.event_id AND competition_id=c AND event_type='athletics' AND event_code LIKE 'GS3-AT-%';
 SELECT * INTO STRICT p FROM public.sports_ath_people WHERE id=p_person AND session_id=p_session FOR UPDATE;
 IF p_expected IS NULL OR p.changed_at IS DISTINCT FROM p_expected OR p.attendance<>'pending' OR p.checked_at IS NOT NULL OR p.received_at IS NOT NULL OR p.result_status IS NOT NULL OR p.mark IS NOT NULL OR p.qualified OR p.roster IS DISTINCT FROM public.sports_ath_session_roster_v1(p_session,p.entry_id) THEN RAISE EXCEPTION 'ข้อมูลเปลี่ยนแล้วหรือเริ่มตรวจรายงานตัวแล้ว กรุณาโหลดใหม่'; END IF;
 SELECT * INTO STRICT e FROM public.sports_entries WHERE id=p.entry_id AND event_id=r.event_id AND competition_id=c AND status='approved' FOR SHARE;
 SELECT * INTO STRICT a FROM public.sports_athletes WHERE id=p_athlete AND entry_id=e.id AND status='active' FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.sports_ath_people q JOIN public.sports_ath_rounds rr ON rr.session_id=q.session_id WHERE q.entry_id=e.id AND (q.attendance<>'pending' OR q.checked_at IS NOT NULL OR q.received_at IS NOT NULL OR q.result_status IS NOT NULL OR q.mark IS NOT NULL OR q.qualified OR (rr.session_id<>p_session AND rr.state<>'waiting'))) OR EXISTS(SELECT 1 FROM public.sports_ath_field_attempts_v1 f JOIN public.sports_ath_people q ON q.id=f.person_id WHERE q.entry_id=e.id) OR EXISTS(SELECT 1 FROM public.sports_certificates_issued ci WHERE ci.entry_id=e.id AND ci.revoked_at IS NULL) THEN RAISE EXCEPTION 'มีรายงานตัว ผลการแข่งขัน หรือเกียรติบัตรเดิมแล้ว ให้ผู้ดูแลตรวจสอบ'; END IF;
 IF r.phase='final' AND EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=r.event_id AND q.phase='qualifying') THEN RAISE EXCEPTION 'ไม่อนุญาตแก้ผู้ผ่านรอบคัดเลือก ให้ผู้ดูแลตรวจสอบ'; END IF;
 IF length(nm) NOT BETWEEN 3 AND 180 OR length(coalesce(cd,''))>40 OR length(why) NOT BETWEEN 1 AND 500 OR nm !~ '^(เด็กชาย|เด็กหญิง|นาย|นางสาว)' OR btrim(regexp_replace(nm,'^(เด็กชาย|เด็กหญิง|นาย|นางสาว)','')) ~ '^(เด็กชาย|เด็กหญิง|นาย|นางสาว)' OR length(btrim(regexp_replace(nm,'^(เด็กชาย|เด็กหญิง|นาย|นางสาว)',''))) < 3 THEN RAISE EXCEPTION 'ตรวจคำนำหน้า ชื่อ–สกุล และเหตุผล (รหัสนักเรียนไม่บังคับ)'; END IF;
 expected_gender:=CASE WHEN ev.gender_rule IN ('ชาย','หญิง') THEN ev.gender_rule WHEN ev.sport_name ~ 'หญิง[[:space:]]*$' THEN 'หญิง' WHEN ev.sport_name ~ 'ชาย[[:space:]]*$' THEN 'ชาย' END;
 corrected_gender:=CASE WHEN nm ~ '^(เด็กหญิง|นางสาว)' THEN 'หญิง' ELSE 'ชาย' END;
 IF expected_gender IS NOT NULL AND expected_gender<>corrected_gender THEN RAISE EXCEPTION 'คำนำหน้าไม่ตรงกับเพศรายการ'; END IF;
 newnorm:=regexp_replace(regexp_replace(nm,'^(เด็กชาย|เด็กหญิง|นาย|นางสาว)','','g'),'[[:space:].]+','','g');
 IF EXISTS(SELECT 1 FROM public.sports_athletes b WHERE b.entry_id=e.id AND b.id<>a.id AND b.status='active' AND regexp_replace(regexp_replace(b.full_name,'^((เด็กชาย|เด็กหญิง|นาย|นางสาว)[[:space:]]*)+','','g'),'[[:space:].]+','','g')=newnorm) THEN RAISE EXCEPTION 'ชื่อซ้ำภายในใบสมัคร ห้ามสร้างผู้แข่งขันซ้ำ'; END IF;
 IF nm=a.full_name AND cd IS NOT DISTINCT FROM a.student_code THEN RETURN; END IF;
 -- A shared registry link may describe a different identity. Never change that registry
 -- or another registration automatically. Existing linked entries need admin resolution.
 SELECT coalesce(jsonb_agg(to_jsonb(l)),'[]'::jsonb) INTO old_links FROM public.sports_ath_person_roster_links_v1 l WHERE l.athlete_id=a.id;
 IF jsonb_array_length(old_links)>0 THEN RAISE EXCEPTION 'รายชื่อนี้เชื่อมทะเบียนบุคคลกลางแล้ว ให้แม่แอดมินแก้ไขเพื่อไม่กระทบใบสมัครอื่น'; END IF;
 INSERT INTO sports_ath_594a_private.correction_permit(tx,actor,athlete_id,entry_id,old_row,new_name,new_code) VALUES(pg_catalog.txid_current(),actor,a.id,e.id,to_jsonb(a),nm,cd);
 UPDATE public.sports_athletes SET full_name=nm,student_code=cd WHERE id=a.id AND entry_id=e.id;
 DELETE FROM sports_ath_594a_private.correction_permit WHERE tx=pg_catalog.txid_current() AND athlete_id=a.id;
 -- Update every not-yet-processed snapshot of this entry, preserving IDs/order/slots.
 UPDATE public.sports_ath_people q SET roster=(SELECT jsonb_agg(CASE WHEN v->>'id'=a.id::text THEN v||jsonb_build_object('name',nm,'student_code',cd) ELSE v END ORDER BY i) FROM jsonb_array_elements(q.roster) WITH ORDINALITY t(v,i)),changed_at=clock_timestamp() WHERE q.entry_id=e.id AND EXISTS(SELECT 1 FROM jsonb_array_elements(q.roster) v WHERE v->>'id'=a.id::text);
 -- For a reserve not currently selected, invalidate all cached verification tokens too.
 UPDATE public.sports_ath_people q SET changed_at=clock_timestamp() WHERE q.entry_id=e.id;
 IF EXISTS(SELECT 1 FROM public.sports_ath_people q WHERE q.entry_id=e.id AND q.roster IS DISTINCT FROM public.sports_ath_session_roster_v1(q.session_id,e.id)) THEN RAISE EXCEPTION 'รายชื่อหลังแก้ไม่ตรงทะเบียน ระบบยกเลิกทั้งหมด'; END IF;
 UPDATE public.sports_ath_rounds SET changed_at=clock_timestamp(),changed_by=actor WHERE session_id=p_session;
 INSERT INTO public.sports_ath_audit(session_id,actor,action,detail) VALUES(p_session,actor,'callroom_identity_correction_594a',jsonb_build_object('person_id',p.id,'entry_id',e.id,'athlete_id',a.id,'before',jsonb_build_object('full_name',a.full_name,'student_code',a.student_code),'after',jsonb_build_object('full_name',nm,'student_code',cd),'reason',why));
END $fn$;
REVOKE ALL ON FUNCTION public.sports_ath_callroom_correct_identity_594a(uuid,uuid,uuid,timestamptz,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_ath_callroom_correct_identity_594a(uuid,uuid,uuid,timestamptz,text,text,text) TO authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
