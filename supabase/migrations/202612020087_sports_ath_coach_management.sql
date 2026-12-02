-- v33.57.15: admin-only coach changes; no roster or competition data migration.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $guard$
DECLARE src text; marker text:=' -- Freeze only materialized entrants that officials have begun processing.';
BEGIN
 IF to_regprocedure('public.sports_stage3_admin(uuid)') IS NULL OR to_regprocedure('public.sports_award_is_published(uuid)') IS NULL OR to_regclass('public.sports_admin_registration_edits') IS NULL OR to_regclass('public.sports_roster_staff') IS NULL OR to_regclass('public.sports_certificates_issued') IS NULL OR to_regprocedure('public.sports_ath_lock_roster()') IS NULL THEN RAISE EXCEPTION 'STOP: required migrations missing'; END IF;
 src:=pg_get_functiondef('public.sports_ath_lock_roster()'::regprocedure);
 IF strpos(src,'ckw.ath_coach_entry_v1')=0 THEN
  IF strpos(src,marker)=0 OR strpos(src,'94723')=0 OR strpos(src,'v_old_entry')=0 THEN RAISE EXCEPTION 'STOP: unexpected athletics roster trigger; review before applying'; END IF;
  -- Preserve the existing advisory locks and every other freeze condition.
  src:=replace(src,marker,$branch$ IF TG_TABLE_NAME='sports_entries' AND TG_OP='UPDATE' THEN
   IF current_setting('ckw.ath_coach_entry_v1',true)=OLD.id::text
      AND public.sports_stage3_admin(OLD.competition_id) IS TRUE
      AND public.sports_ath_managed(OLD.event_id)
      AND (to_jsonb(NEW)-ARRAY['coach_name','assistant_coach','updated_at'])
          IS NOT DISTINCT FROM (to_jsonb(OLD)-ARRAY['coach_name','assistant_coach','updated_at'])
   THEN RETURN NEW; END IF;
 END IF;
$branch$||marker);
  EXECUTE src;
 END IF;
END $guard$;

CREATE OR REPLACE FUNCTION public.sports_ath_coaches_snapshot_v1(p_entry uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $fn$
 SELECT coalesce(nullif(st.coaches,'[]'::jsonb),
   (SELECT coalesce(jsonb_agg(jsonb_build_object('name',n,'phone','') ORDER BY pos),'[]'::jsonb)
    FROM unnest(ARRAY[en.coach_name,en.assistant_coach]) WITH ORDINALITY u(n,pos) WHERE nullif(btrim(n),'') IS NOT NULL))
 FROM public.sports_entries en LEFT JOIN public.sports_roster_staff st ON st.entry_id=en.id WHERE en.id=p_entry;
$fn$;
REVOKE ALL ON FUNCTION public.sports_ath_coaches_snapshot_v1(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.sports_ath_coaches_catalog_v1(p_school uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE c uuid; schools jsonb; entries jsonb:='[]'::jsonb;
BEGIN
 SELECT id INTO STRICT c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 IF auth.uid() IS NULL OR public.sports_stage3_admin(c) IS DISTINCT FROM true THEN RAISE EXCEPTION 'เฉพาะแม่แอดมินเท่านั้น' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name) ORDER BY s.name),'[]'::jsonb) INTO schools FROM public.sports_schools s WHERE s.status IS DISTINCT FROM 'inactive' OR EXISTS(SELECT 1 FROM public.sports_entries en WHERE en.competition_id=c AND en.school_id=s.id);
 IF p_school IS NOT NULL THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',en.id,'event_id',ev.id,'name',ev.sport_name,'code',ev.event_code,'entry_name',en.entry_name,'coaches',x.staff,'token',md5(jsonb_build_array(en.updated_at,x.staff,en.event_id,en.school_id,en.status)::text),'blocked',public.sports_award_is_published(ev.id) OR EXISTS(SELECT 1 FROM public.sports_certificates_issued i WHERE i.event_id=ev.id AND i.school_id=en.school_id AND i.revoked_at IS NULL)) ORDER BY ev.event_code,en.id),'[]'::jsonb) INTO entries
  FROM public.sports_entries en JOIN public.sports_events ev ON ev.id=en.event_id AND ev.competition_id=c CROSS JOIN LATERAL (SELECT public.sports_ath_coaches_snapshot_v1(en.id) staff) x
  WHERE en.competition_id=c AND en.school_id=p_school AND en.status IN ('approved','submitted') AND ev.event_type='athletics' AND ev.event_code LIKE 'GS3-AT-%' AND public.sports_ath_managed(ev.id);
 END IF;
 RETURN jsonb_build_object('schools',schools,'entries',entries);
END $fn$;
REVOKE ALL ON FUNCTION public.sports_ath_coaches_catalog_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_ath_coaches_catalog_v1(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.sports_ath_coaches_update_v1(p_school uuid,p_rows jsonb,p_coaches jsonb,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE c uuid; rec record; item jsonb; en public.sports_entries%ROWTYPE; staff jsonb; clean jsonb; reason text:=btrim(coalesce(p_reason,'')); n integer:=0; prev_flag text;
BEGIN
 SELECT id INTO STRICT c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 IF auth.uid() IS NULL OR public.sports_stage3_admin(c) IS DISTINCT FROM true THEN RAISE EXCEPTION 'เฉพาะแม่แอดมินเท่านั้น' USING ERRCODE='42501'; END IF;
 IF p_school IS NULL OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) NOT BETWEEN 1 AND 100 OR octet_length(p_rows::text)>30000 THEN RAISE EXCEPTION 'เลือก 1–100 ใบสมัครของโรงเรียนเดียว'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_rows) j WHERE jsonb_typeof(j) IS DISTINCT FROM 'object' OR coalesce(j->>'id','')='' OR coalesce(j->>'token','') !~ '^[0-9a-f]{32}$') OR (SELECT count(DISTINCT (j->>'id')::uuid) FROM jsonb_array_elements(p_rows) j)<>jsonb_array_length(p_rows) THEN RAISE EXCEPTION 'ใบสมัครซ้ำหรือข้อมูลไม่ถูกต้อง'; END IF;
 IF length(reason) NOT BETWEEN 8 AND 1000 THEN RAISE EXCEPTION 'ระบุเหตุผล 8–1000 ตัวอักษร'; END IF;
 IF jsonb_typeof(p_coaches) IS DISTINCT FROM 'array' OR jsonb_array_length(p_coaches) NOT BETWEEN 1 AND 3 THEN RAISE EXCEPTION 'ต้องมีครู 1–3 คน'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_coaches) j WHERE jsonb_typeof(j) IS DISTINCT FROM 'object' OR nullif(btrim(j->>'name'),'') IS NULL OR length(btrim(j->>'name'))>180 OR coalesce(j->>'phone','') !~ '^[+0-9 ()-]+$' OR regexp_replace(coalesce(j->>'phone',''),'[ ()-]','','g') !~ '^[+]?[0-9]{9,15}$') OR (SELECT count(DISTINCT lower(btrim(j->>'name'))) FROM jsonb_array_elements(p_coaches) j)<>jsonb_array_length(p_coaches) THEN RAISE EXCEPTION 'ตรวจชื่อและเบอร์โทรครู ห้ามชื่อซ้ำ'; END IF;
 SELECT jsonb_agg(jsonb_build_object('name',btrim(j->>'name'),'phone',btrim(j->>'phone')) ORDER BY pos) INTO clean FROM jsonb_array_elements(p_coaches) WITH ORDINALITY u(j,pos);
 -- Shared event lock with athletics callroom, assignment, results and award publication.
 FOR rec IN SELECT DISTINCT e.event_id FROM public.sports_entries e JOIN jsonb_array_elements(p_rows) j ON e.id=(j->>'id')::uuid WHERE e.competition_id=c AND e.school_id=p_school ORDER BY e.event_id LOOP
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(rec.event_id::text),94723);
 END LOOP;
 -- Validate the complete batch before writes; lock rows in a deterministic order.
 FOR item IN SELECT j FROM jsonb_array_elements(p_rows) j ORDER BY (j->>'id')::uuid LOOP
  SELECT e.* INTO en FROM public.sports_entries e JOIN public.sports_events ev ON ev.id=e.event_id AND ev.competition_id=c WHERE e.id=(item->>'id')::uuid AND e.competition_id=c AND e.school_id=p_school AND e.status IN ('approved','submitted') AND ev.event_type='athletics' AND ev.event_code LIKE 'GS3-AT-%' AND public.sports_ath_managed(ev.id) FOR UPDATE OF e;
  IF NOT FOUND THEN RAISE EXCEPTION 'ใบสมัครไม่อยู่ในโรงเรียน/รายการที่อนุญาต'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(en.event_id::text),94723);
  PERFORM 1 FROM public.sports_roster_staff WHERE entry_id=en.id FOR UPDATE;
  staff:=public.sports_ath_coaches_snapshot_v1(en.id);
  IF md5(jsonb_build_array(en.updated_at,staff,en.event_id,en.school_id,en.status)::text) IS DISTINCT FROM item->>'token' THEN RAISE EXCEPTION 'ใบสมัครเปลี่ยนแล้ว กรุณาโหลดข้อมูลใหม่'; END IF;
  IF public.sports_award_is_published(en.event_id) OR EXISTS(SELECT 1 FROM public.sports_certificates_issued i WHERE i.event_id=en.event_id AND i.school_id=en.school_id AND i.revoked_at IS NULL) THEN RAISE EXCEPTION 'มีผลรางวัลเผยแพร่หรือเกียรติบัตรแล้ว กรุณาใช้กระบวนการแก้ไขเกียรติบัตร'; END IF;
 END LOOP;
 prev_flag:=current_setting('ckw.ath_coach_entry_v1',true);
 FOR item IN SELECT j FROM jsonb_array_elements(p_rows) j ORDER BY (j->>'id')::uuid LOOP
  SELECT * INTO STRICT en FROM public.sports_entries WHERE id=(item->>'id')::uuid;
  staff:=public.sports_ath_coaches_snapshot_v1(en.id);
  IF staff IS NOT DISTINCT FROM clean AND en.coach_name IS NOT DISTINCT FROM (clean->0->>'name') AND en.assistant_coach IS NOT DISTINCT FROM (clean->1->>'name') THEN CONTINUE; END IF;
  PERFORM set_config('ckw.ath_coach_entry_v1',en.id::text,true);
  UPDATE public.sports_entries SET coach_name=clean->0->>'name',assistant_coach=clean->1->>'name',updated_at=clock_timestamp() WHERE id=en.id;
  PERFORM set_config('ckw.ath_coach_entry_v1',coalesce(prev_flag,''),true);
  INSERT INTO public.sports_roster_staff(entry_id,coaches) VALUES(en.id,clean) ON CONFLICT(entry_id) DO UPDATE SET coaches=excluded.coaches;
  INSERT INTO public.sports_admin_registration_edits(competition_id,event_id,entry_id,actor_id,reason,before_data,after_data) VALUES(c,en.event_id,en.id,auth.uid(),reason,jsonb_build_object('action','athletics_coaches_only','coaches',staff),jsonb_build_object('action','athletics_coaches_only','coaches',clean));
  n:=n+1;
 END LOOP;
 RETURN jsonb_build_object('changed',n,'selected',jsonb_array_length(p_rows));
END $fn$;
REVOKE ALL ON FUNCTION public.sports_ath_coaches_update_v1(uuid,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_ath_coaches_update_v1(uuid,jsonb,jsonb,text) TO authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
