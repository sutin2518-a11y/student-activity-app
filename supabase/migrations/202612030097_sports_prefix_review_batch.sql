-- v33.59.3d.1: reviewed batches, explicit sport filters, restricted title overrides.
-- Installation performs NO roster updates. Requires migration 096.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF to_regprocedure('public.sports_prefix_review_v1()') IS NULL OR to_regprocedure('public.sports_prefix_candidates_v1(uuid)') IS NULL OR to_regprocedure('public.sports_prefix_apply_v1(jsonb,boolean)') IS NULL OR to_regclass('public.sports_prefix_review_audit_v1') IS NULL THEN RAISE EXCEPTION 'STOP: install SQL 096 first'; END IF;
END $$;
-- Reuse the exact 096 candidate and safety rules. Only add metadata for filters.
CREATE OR REPLACE FUNCTION public.sports_prefix_review_v2()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE c uuid; data jsonb;
BEGIN
 SELECT id INTO STRICT c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 IF auth.uid() IS NULL OR public.sports_stage3_admin(c) IS DISTINCT FROM true THEN RAISE EXCEPTION 'เฉพาะแม่แอดมิน' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(x)||jsonb_build_object(
  'sport_code',split_part(e.event_code,'-',2),
  'issue_type',CASE WHEN btrim(x.old_name) ~ '^(ด[.]?[[:space:]]*[ชญ]([.]|[[:space:]])|น[.]?[[:space:]]*ส([.]|[[:space:]]))' THEN 'abbreviation'
    WHEN x.new_name IS NOT NULL THEN 'missing' ELSE 'unclear' END,
  'can_override',x.can_apply IS TRUE AND x.reason='เสนอจากรุ่นและเพศ ต้องเทียบเอกสารจริง'
 ) ORDER BY x.event_name,x.school_name,x.old_name,x.athlete_id),'[]'::jsonb) INTO data
 FROM public.sports_prefix_candidates_v1(c) x JOIN public.sports_events e ON e.id=x.event_id AND e.competition_id=c;
 RETURN data;
END $fn$;
REVOKE ALL ON FUNCTION public.sports_prefix_review_v2() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_prefix_review_v2() TO authenticated;
-- Validates the chosen title without changing the body of the original name.
-- Only an inferred title may be switched between child/adult in the SAME recorded sex.
-- Abbreviations retain their original meaning. Protected/ambiguous rows stay blocked.
CREATE OR REPLACE FUNCTION public.sports_prefix_override_v2(p_old text,p_proposed text,p_reason text,p_requested text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $fn$
DECLARE allowed text[]; prefix text; tail text;
BEGIN
 IF p_old IS NULL OR p_proposed IS NULL OR p_requested IS NULL OR length(p_requested)>160 THEN RETURN NULL; END IF;
 IF p_requested=p_proposed THEN RETURN p_proposed; END IF;
 IF p_reason IS DISTINCT FROM 'เสนอจากรุ่นและเพศ ต้องเทียบเอกสารจริง' THEN RETURN NULL; END IF;
 tail:=btrim(p_old);
 IF p_proposed IN ('เด็กชาย '||tail,'นาย '||tail) THEN allowed:=ARRAY['เด็กชาย','นาย'];
 ELSIF p_proposed IN ('เด็กหญิง '||tail,'นางสาว '||tail) THEN allowed:=ARRAY['เด็กหญิง','นางสาว'];
 ELSE RETURN NULL; END IF;
 FOREACH prefix IN ARRAY allowed LOOP
  IF p_requested=prefix||' '||tail THEN RETURN p_requested; END IF;
 END LOOP;
 RETURN NULL;
END $fn$;
REVOKE ALL ON FUNCTION public.sports_prefix_override_v2(text,text,text,text) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.sports_prefix_apply_v2(p_rows jsonb,p_confirm boolean)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE c uuid; r record; q record; v_event uuid; final_name text; n int:=0;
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
 FOR r IN SELECT * FROM jsonb_to_recordset(p_rows) x(athlete_id uuid,old_name text,proposed_name text,new_name text) ORDER BY athlete_id LOOP
  PERFORM 1 FROM public.sports_athletes a JOIN public.sports_entries en ON en.id=a.entry_id WHERE a.id=r.athlete_id AND en.competition_id=c FOR UPDATE OF a;
  SELECT * INTO q FROM public.sports_prefix_candidates_v1(c) x WHERE x.athlete_id=r.athlete_id;
  IF NOT FOUND OR q.can_apply IS DISTINCT FROM true OR q.old_name IS DISTINCT FROM r.old_name OR q.new_name IS DISTINCT FROM r.proposed_name THEN RAISE EXCEPTION 'ข้อมูลเปลี่ยนหรือรายการได้รับการป้องกัน กรุณาตรวจใหม่'; END IF;
  final_name:=public.sports_prefix_override_v2(q.old_name,q.new_name,q.reason,r.new_name);
  IF final_name IS NULL THEN RAISE EXCEPTION 'คำนำหน้าไม่อยู่ในเงื่อนไขที่อนุญาต กรุณาตรวจเอกสารและเลือกใหม่'; END IF;
  UPDATE public.sports_athletes SET full_name=final_name WHERE id=q.athlete_id AND full_name=q.old_name;
  IF NOT FOUND THEN RAISE EXCEPTION 'รายชื่อเปลี่ยน กรุณาตรวจใหม่'; END IF;
  UPDATE public.sports_entries SET updated_at=clock_timestamp() WHERE id=q.entry_id;
  INSERT INTO public.sports_prefix_review_audit_v1(competition_id,athlete_id,entry_id,old_name,new_name,actor_id) VALUES(c,q.athlete_id,q.entry_id,q.old_name,final_name,auth.uid());
  n:=n+1;
 END LOOP;
 RETURN n;
END $fn$;
REVOKE ALL ON FUNCTION public.sports_prefix_apply_v2(jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_prefix_apply_v2(jsonb,boolean) TO authenticated;
COMMIT;
