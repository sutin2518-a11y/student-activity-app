-- v33.59.3d: admin-only reviewed title repair. Installation performs NO roster writes.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF to_regprocedure('public.sports_stage3_admin(uuid)') IS NULL OR to_regprocedure('public.sports_award_is_published(uuid)') IS NULL OR to_regprocedure('public.sports_direct_award_context_v1(uuid)') IS NULL OR to_regclass('storage.objects') IS NULL OR to_regclass('public.sports_certificates_issued') IS NULL THEN RAISE EXCEPTION 'STOP: install SQL 095 and required schema first'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.sports_prefix_review_audit_v1(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, competition_id uuid NOT NULL, athlete_id uuid NOT NULL, entry_id uuid NOT NULL,
 old_name text NOT NULL, new_name text NOT NULL, actor_id uuid NOT NULL, changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.sports_prefix_review_audit_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sports_prefix_review_audit_v1 FROM PUBLIC,anon,authenticated;
-- Returns NULL for full titles already present. Abbreviations preserve the supplied title;
-- age/sex is used only for missing titles. Every suggested change requires human review.
CREATE OR REPLACE FUNCTION public.sports_prefix_suggest_v1(p_name text,p_level text,p_event_name text,p_gender text,p_event_gender text)
RETURNS TABLE(proposed text,reason text) LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $fn$
DECLARE nm text:=btrim(coalesce(p_name,'')); tail text; title text; sex text; rule text:=coalesce(p_level,'')||' '||coalesce(p_event_name,''); ages int:=0; child boolean;
BEGIN
 IF nm ~ '^(เด็กชาย|เด็กหญิง|นาย|นางสาว|นาง)' THEN RETURN; END IF;
 IF nm ~ '^ด[.]?[[:space:]]*ช([.]|[[:space:]])' THEN title:='เด็กชาย';tail:=regexp_replace(nm,'^ด[.]?[[:space:]]*ช([.]|[[:space:]])[[:space:]]*','');
 ELSIF nm ~ '^ด[.]?[[:space:]]*ญ([.]|[[:space:]])' THEN title:='เด็กหญิง';tail:=regexp_replace(nm,'^ด[.]?[[:space:]]*ญ([.]|[[:space:]])[[:space:]]*','');
 ELSIF nm ~ '^น[.]?[[:space:]]*ส([.]|[[:space:]])' THEN title:='นางสาว';tail:=regexp_replace(nm,'^น[.]?[[:space:]]*ส([.]|[[:space:]])[[:space:]]*','');
 ELSE tail:=nm; END IF;
 -- Unknown honorifics, foreign names, empty/one-part names, or punctuation require manual review.
 IF tail !~ '^[ก-๙]+[[:space:]]+[ก-๙]+([[:space:]]+[ก-๙]+)*$' OR tail ~ '^(เด็กชาย|เด็กหญิง|นาย|นางสาว|นาง|คุณ|ดร|ครู|พระ|สามเณร|หม่อม|ร้อย|สิบ|จ่า|ว่าที่|พัน|พล)' THEN
  proposed:=NULL;reason:='ชื่อหรือคำนำหน้าไม่ชัดเจน ให้ตรวจเอกสาร';RETURN NEXT;RETURN;
 END IF;
 IF btrim(coalesce(p_gender,'')) IN ('ชาย','หญิง') AND btrim(coalesce(p_event_gender,'')) IN ('ชาย','หญิง') AND btrim(p_gender)<>btrim(p_event_gender) THEN proposed:=NULL;reason:='เพศในใบสมัครไม่ตรงกับรายการ';RETURN NEXT;RETURN;END IF;
 sex:=CASE WHEN btrim(coalesce(p_gender,'')) IN ('ชาย','หญิง') THEN btrim(p_gender) WHEN btrim(coalesce(p_event_gender,'')) IN ('ชาย','หญิง') THEN btrim(p_event_gender) END;
 IF title IS NOT NULL THEN
  IF (sex='ชาย' AND title IN ('เด็กหญิง','นางสาว')) OR (sex='หญิง' AND title='เด็กชาย') THEN proposed:=NULL;reason:='ตัวย่อขัดกับเพศที่ระบุ ให้ตรวจเอกสาร';RETURN NEXT;RETURN;END IF;
  proposed:=title||' '||tail;reason:='ขยายตัวย่อเดิม';RETURN NEXT;RETURN;
 END IF;
 IF rule ~ 'ไม่เกิน[[:space:]]*13[[:space:]]*ปี' THEN ages:=ages+1;child:=true;END IF;
 IF rule ~ 'ไม่เกิน[[:space:]]*15[[:space:]]*ปี' THEN ages:=ages+1;child:=true;END IF;
 IF rule ~ 'ไม่จำกัดอายุ' THEN ages:=ages+1;child:=false;END IF;
 IF ages<>1 OR sex IS NULL THEN proposed:=NULL;reason:='ไม่ทราบรุ่นหรือเพศแน่ชัด ให้ตรวจเอกสาร';RETURN NEXT;RETURN;END IF;
 title:=CASE WHEN child AND sex='ชาย' THEN 'เด็กชาย' WHEN child THEN 'เด็กหญิง' WHEN sex='ชาย' THEN 'นาย' ELSE 'นางสาว' END;
 proposed:=title||' '||tail;reason:='เสนอจากรุ่นและเพศ ต้องเทียบเอกสารจริง';RETURN NEXT;
END $fn$;
REVOKE ALL ON FUNCTION public.sports_prefix_suggest_v1(text,text,text,text,text) FROM PUBLIC,anon,authenticated;
-- Internal read model. Skip all protected entries; photos are keyed by original name.
CREATE OR REPLACE FUNCTION public.sports_prefix_candidates_v1(p_comp uuid)
RETURNS TABLE(athlete_id uuid,entry_id uuid,event_id uuid,event_name text,school_name text,old_name text,new_name text,reason text,can_apply boolean)
LANGUAGE sql STABLE SET search_path='' AS $fn$
 SELECT a.id,en.id,e.id,e.sport_name::text,s.name::text,a.full_name::text,x.proposed,
 CASE WHEN x.proposed IS NULL THEN x.reason
 WHEN e.event_type='athletics' OR e.event_code LIKE 'GS3-AT-%' THEN 'กรีฑา: ตรวจทะเบียนกลางและรายชื่อรอบแข่งขันก่อน'
 WHEN e.event_code LIKE 'GS3-BX-%' THEN 'มวย: ตรวจรายชื่อและข้อมูลชั่งน้ำหนักก่อน'
 WHEN public.sports_award_is_published(e.id) OR EXISTS(SELECT 1 FROM public.sports_certificates_issued i WHERE i.entry_id=en.id) THEN 'มีผลประกาศหรือเกียรติบัตรแล้ว ให้ใช้ขั้นตอนแก้ไขเอกสาร'
 WHEN EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='sports-athlete-photos' AND split_part(o.name,'/',1)=en.id::text) THEN 'มีรูปผูกกับชื่อเดิม ให้ตรวจและย้ายรูปก่อน'
 WHEN strpos(coalesce(en.entry_name,''),a.full_name)>0 THEN 'ชื่อใบสมัครมีชื่อนักกีฬาเดิม ให้ตรวจแก้พร้อมกัน'
 WHEN EXISTS(SELECT 1 FROM public.sports_athletes b WHERE b.entry_id=en.id AND b.id<>a.id AND regexp_replace(regexp_replace(btrim(b.full_name),'^(เด็กชาย|เด็กหญิง|นาย|นางสาว|ด[.]?[[:space:]]*[ชญ][.]|น[.]?[[:space:]]*ส[.])[[:space:]]*',''),'[[:space:]]+','','g')=regexp_replace(regexp_replace(btrim(x.proposed),'^(เด็กชาย|เด็กหญิง|นาย|นางสาว)[[:space:]]*',''),'[[:space:]]+','','g')) THEN 'พบชื่ออาจซ้ำในใบสมัคร'
 ELSE x.reason END,
 x.proposed IS NOT NULL AND length(x.proposed)<=160 AND e.event_type<>'athletics' AND e.event_code NOT LIKE 'GS3-AT-%' AND e.event_code NOT LIKE 'GS3-BX-%'
 AND NOT public.sports_award_is_published(e.id)
 AND NOT EXISTS(SELECT 1 FROM public.sports_certificates_issued i WHERE i.entry_id=en.id)
 AND NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='sports-athlete-photos' AND split_part(o.name,'/',1)=en.id::text)
 AND strpos(coalesce(en.entry_name,''),a.full_name)=0
 AND NOT EXISTS(SELECT 1 FROM public.sports_athletes b WHERE b.entry_id=en.id AND b.id<>a.id AND regexp_replace(regexp_replace(btrim(b.full_name),'^(เด็กชาย|เด็กหญิง|นาย|นางสาว|ด[.]?[[:space:]]*[ชญ][.]|น[.]?[[:space:]]*ส[.])[[:space:]]*',''),'[[:space:]]+','','g')=regexp_replace(regexp_replace(btrim(x.proposed),'^(เด็กชาย|เด็กหญิง|นาย|นางสาว)[[:space:]]*',''),'[[:space:]]+','','g'))
 FROM public.sports_athletes a JOIN public.sports_entries en ON en.id=a.entry_id JOIN public.sports_events e ON e.id=en.event_id AND e.competition_id=en.competition_id JOIN public.sports_schools s ON s.id=en.school_id
 CROSS JOIN LATERAL public.sports_prefix_suggest_v1(a.full_name,e.level_rule,e.sport_name,a.gender,e.gender_rule) x
 WHERE en.competition_id=p_comp AND en.status IN ('submitted','approved') AND e.event_code ~ '^GS3-(FB|FS|BB|VB|ST|PT|TT|ES|BX|AT)-';
$fn$;
REVOKE ALL ON FUNCTION public.sports_prefix_candidates_v1(uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.sports_prefix_review_v1()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE c uuid; data jsonb;
BEGIN
 SELECT id INTO STRICT c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 IF auth.uid() IS NULL OR public.sports_stage3_admin(c) IS DISTINCT FROM true THEN RAISE EXCEPTION 'เฉพาะแม่แอดมิน' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.event_name,x.school_name,x.old_name,x.athlete_id),'[]'::jsonb) INTO data FROM public.sports_prefix_candidates_v1(c) x;
 RETURN data;
END $fn$;
REVOKE ALL ON FUNCTION public.sports_prefix_review_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_prefix_review_v1() TO authenticated;
CREATE OR REPLACE FUNCTION public.sports_prefix_apply_v1(p_rows jsonb,p_confirm boolean)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE c uuid; r record; q record; v_event uuid; n int:=0;
BEGIN
 SELECT id INTO STRICT c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 IF auth.uid() IS NULL OR public.sports_stage3_admin(c) IS DISTINCT FROM true THEN RAISE EXCEPTION 'เฉพาะแม่แอดมิน' USING ERRCODE='42501'; END IF;
 IF p_confirm IS DISTINCT FROM true OR p_rows IS NULL OR jsonb_typeof(p_rows)<>'array' THEN RAISE EXCEPTION 'ต้องรับรองชื่อจริงก่อน'; END IF;
 IF jsonb_array_length(p_rows) NOT BETWEEN 1 AND 50 OR (SELECT count(DISTINCT x.athlete_id) FROM jsonb_to_recordset(p_rows) x(athlete_id uuid))<>jsonb_array_length(p_rows) THEN RAISE EXCEPTION 'เลือก 1–50 รายการที่ไม่ซ้ำ'; END IF;
 -- Serialize by event in the same order used by the award publisher; reject stale rows.
 FOR v_event IN SELECT DISTINCT en.event_id FROM jsonb_to_recordset(p_rows) x(athlete_id uuid) JOIN public.sports_athletes a ON a.id=x.athlete_id JOIN public.sports_entries en ON en.id=a.entry_id WHERE en.competition_id=c ORDER BY en.event_id LOOP
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_event::text),94723);
  PERFORM 1 FROM public.sports_entries en WHERE en.event_id=v_event AND en.competition_id=c ORDER BY en.id FOR UPDATE;
 END LOOP;
 FOR r IN SELECT * FROM jsonb_to_recordset(p_rows) x(athlete_id uuid,old_name text,new_name text) ORDER BY athlete_id LOOP
  PERFORM 1 FROM public.sports_athletes a JOIN public.sports_entries en ON en.id=a.entry_id WHERE a.id=r.athlete_id AND en.competition_id=c FOR UPDATE OF a;
  SELECT * INTO q FROM public.sports_prefix_candidates_v1(c) x WHERE x.athlete_id=r.athlete_id;
  IF NOT FOUND OR q.can_apply IS DISTINCT FROM true OR q.old_name IS DISTINCT FROM r.old_name OR q.new_name IS DISTINCT FROM r.new_name THEN RAISE EXCEPTION 'ข้อมูลเปลี่ยนหรือรายการได้รับการป้องกัน กรุณาตรวจใหม่'; END IF;
  UPDATE public.sports_athletes SET full_name=q.new_name WHERE id=q.athlete_id AND full_name=q.old_name;
  IF NOT FOUND THEN RAISE EXCEPTION 'รายชื่อเปลี่ยน กรุณาตรวจใหม่'; END IF;
  UPDATE public.sports_entries SET updated_at=clock_timestamp() WHERE id=q.entry_id;
  INSERT INTO public.sports_prefix_review_audit_v1(competition_id,athlete_id,entry_id,old_name,new_name,actor_id) VALUES(c,q.athlete_id,q.entry_id,q.old_name,q.new_name,auth.uid());
  n:=n+1;
 END LOOP;
 RETURN n;
END $fn$;
REVOKE ALL ON FUNCTION public.sports_prefix_apply_v1(jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_prefix_apply_v1(jsonb,boolean) TO authenticated;
COMMIT;
