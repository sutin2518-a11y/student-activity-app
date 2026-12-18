-- Phulangka 2569 / 33.59.4L.9.10 | isolated append-only roster for assigned result officials
BEGIN;
SET LOCAL lock_timeout='4s';
SET LOCAL statement_timeout='60s';
DO $verify$
BEGIN
 PERFORM en.id,en.competition_id,en.event_id,en.school_id,en.entry_name,en.entry_type,en.status,en.submitted_by,en.esports_team_id FROM public.sports_entries en LIMIT 0;
 PERFORM a.id,a.entry_id,a.full_name,a.roster_position,a.status,a.ign,a.team_role FROM public.sports_athletes a LIMIT 0;
 PERFORM i.event_id,i.school_id,i.recipient_type,i.recipient_name FROM public.sports_certificates_issued i LIMIT 0;
 PERFORM e.level_rule FROM public.sports_events e LIMIT 0;
 IF NOT EXISTS(SELECT FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569') THEN RAISE EXCEPTION 'STOP_WRONG_COMPETITION'; END IF;
END $verify$;
CREATE SCHEMA IF NOT EXISTS gs_late_910;
REVOKE ALL ON SCHEMA gs_late_910 FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS gs_late_910.history(
 athlete_id uuid PRIMARY KEY, entry_id uuid NOT NULL, event_id uuid NOT NULL, school_id uuid NOT NULL,
 actor_id uuid NOT NULL, created_entry boolean NOT NULL, saved_at timestamptz NOT NULL DEFAULT clock_timestamp());
ALTER TABLE gs_late_910.history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gs_late_910.history FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION gs_late_910.events() RETURNS TABLE(
 id uuid,comp uuid,code text,title text,sport text,minimum int,maximum int,relay boolean,gender text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 WITH ev AS (
 SELECT e.*,split_part(e.event_code,'-',2) sp,exists(select from public.sports_ath_rounds r where r.event_id=e.id and r.kind='relay') is_relay
 FROM public.sports_events e JOIN public.sports_competitions c ON c.id=e.competition_id
 WHERE c.slug='phayao-secondary-group-sports-2569' AND e.status IN ('registration','scheduled','closed')
 AND e.event_code ~ '^GS3-(FB|FS|BB|VB|ST|PT|TT|BX|AT|ES)-' AND auth.uid() IS NOT NULL
 AND (public.sports_stage3_admin(c.id) IS TRUE OR public.sports_unified_referee_v1(e.id) IS TRUE
 OR (e.event_code IN ('GS3-ES-SM','GS3-ES-SF') AND public.sports_esports_can_manage(c.id) IS TRUE)))
 SELECT e.id,e.competition_id,e.event_code::text,e.sport_name::text,sp,
 CASE sp WHEN 'FS' THEN 10 WHEN 'BB' THEN 7 WHEN 'VB' THEN 6 WHEN 'ST' THEN 3 WHEN 'PT' THEN 3 WHEN 'ES' THEN 5
 WHEN 'TT' THEN CASE WHEN event_code LIKE '%-S' THEN 1 ELSE 2 END WHEN 'AT' THEN CASE WHEN is_relay THEN 4 ELSE 1 END ELSE 1 END,
 least(coalesce(e.max_athletes_per_entry,20)::int, CASE sp WHEN 'FB' THEN 20 WHEN 'FS' THEN 14 WHEN 'BB' THEN 12 WHEN 'VB' THEN 12 WHEN 'ST' THEN 5 WHEN 'PT' THEN 4 WHEN 'ES' THEN 7
 WHEN 'TT' THEN CASE WHEN event_code LIKE '%-S' THEN 1 ELSE 2 END WHEN 'AT' THEN CASE WHEN is_relay THEN 6 ELSE 2 END ELSE 1 END),
 is_relay,e.gender_rule::text FROM ev e
$$;
CREATE OR REPLACE FUNCTION gs_late_910.schools(p_event uuid,p_comp uuid,p_sport text)
RETURNS TABLE(id uuid,label text,team uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT DISTINCT s.id,s.name::text,t.id FROM public.sports_competition_schools cs JOIN public.sports_schools s ON s.id=cs.school_id
 LEFT JOIN public.sports_esports_group_teams t ON p_sport='ES' AND t.competition_id=p_comp AND t.event_id=p_event
 AND regexp_replace(btrim(t.school_name),'^โรงเรียน','')=regexp_replace(btrim(s.name),'^โรงเรียน','')
 WHERE cs.competition_id=p_comp AND (p_sport<>'ES' OR t.id IS NOT NULL)
 AND (p_sport NOT IN ('FB','FS','BB','VB','ST','PT','TT') OR
 NOT EXISTS(SELECT FROM public.sports_football_group_teams g WHERE g.event_id=p_event)
 OR EXISTS(SELECT FROM public.sports_football_group_teams g WHERE g.event_id=p_event AND g.competition_id=p_comp
 AND regexp_replace(btrim(g.school_name),'^โรงเรียน','')=regexp_replace(btrim(s.name),'^โรงเรียน','')))
$$;
CREATE OR REPLACE FUNCTION gs_late_910.name_key(n text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT lower(regexp_replace(regexp_replace(btrim(n),'^(เด็กชาย|เด็กหญิง|นางสาว|นาย|ด[.]ช[.]|ด[.]ญ[.]|น[.]ส[.])',''),'[[:space:]]+','','g'))
$$;
CREATE OR REPLACE FUNCTION public.sports_official_roster_910(p_event uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE ev record;
BEGIN
 IF p_event IS NULL THEN
 RETURN (SELECT coalesce(jsonb_agg(to_jsonb(e)-'comp' ORDER BY e.code),'[]') FROM gs_late_910.events() e);
 END IF;
 SELECT * INTO ev FROM gs_late_910.events() WHERE id=p_event;
 IF NOT FOUND THEN RAISE EXCEPTION 'ไม่มีสิทธิ์รับลงทะเบียนรายการนี้' USING ERRCODE='42501'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'label',s.label,'entries',
 (SELECT coalesce(jsonb_agg(jsonb_build_object('id',en.id,'label',en.entry_name,'status',en.status,
 'names',(SELECT coalesce(jsonb_agg(a.full_name ORDER BY a.roster_position,a.id),'[]') FROM public.sports_athletes a WHERE a.entry_id=en.id))
 ORDER BY en.id),'[]') FROM public.sports_entries en WHERE en.competition_id=ev.comp AND en.event_id=p_event AND en.school_id=s.id AND en.status<>'withdrawn'))
 ORDER BY s.label),'[]') FROM gs_late_910.schools(p_event,ev.comp,ev.sport) s);
END $$;
CREATE OR REPLACE FUNCTION public.sports_official_add_910(p_event uuid,p_school uuid,p_entry uuid,p_count integer,p_names text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $$
DECLARE ev record; sc record; en uuid; n integer; pos integer; nm text; k text; aid uuid; added int:=0; tag text; ign_value text;
BEGIN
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
 FOREACH nm IN ARRAY p_names LOOP
  IF nm IS NULL OR length(nm)>240 OR nm ~ '[[:cntrl:]]' THEN RAISE EXCEPTION 'ชื่อไม่ถูกต้อง'; END IF;
  ign_value:=NULL; tag:=NULL;
  IF ev.sport='ES' THEN
   IF length(nm)-length(replace(nm,'|',''))<>1 THEN RAISE EXCEPTION 'ใช้เครื่องหมาย | คั่นชื่อจริงกับชื่อในเกมหนึ่งครั้ง'; END IF;
   ign_value:=btrim(split_part(nm,'|',2));nm:=split_part(nm,'|',1);
   IF length(ign_value) NOT BETWEEN 1 AND 50 OR EXISTS(SELECT FROM public.sports_athletes a WHERE a.entry_id=en AND lower(btrim(a.ign))=lower(ign_value))
   THEN RAISE EXCEPTION 'ชื่อในเกมว่างหรือซ้ำ'; END IF;
   tag:=CASE WHEN pos=0 THEN 'หัวหน้าทีม' WHEN pos<5 THEN 'ตัวจริง' ELSE 'ตัวสำรอง' END;
  END IF;
  nm:=regexp_replace(btrim(nm),'[[:space:]]+',' ','g');k:=gs_late_910.name_key(nm);
  IF nm !~ '^(เด็กชาย|เด็กหญิง|นางสาว|นาย) *[ก-๙A-Za-z][^ ]* [ก-๙A-Za-z][^ ]*' OR length(nm)>160 OR length(k)<3 OR nm ~ '[|<>]' THEN RAISE EXCEPTION 'ตรวจคำนำหน้า ชื่อ และนามสกุล ลำดับ %',pos+1; END IF;
  IF ev.gender IN ('ชาย','หญิง') AND ev.gender<>(CASE WHEN nm ~ '^(เด็กหญิง|นางสาว)' THEN 'หญิง' ELSE 'ชาย' END) THEN RAISE EXCEPTION 'คำนำหน้าไม่ตรงประเภทการแข่งขัน'; END IF;
  IF EXISTS(SELECT FROM public.sports_athletes a JOIN public.sports_entries x ON x.id=a.entry_id JOIN public.sports_events e ON e.id=x.event_id
   WHERE x.school_id=p_school AND x.competition_id=ev.comp AND x.status<>'withdrawn' AND (x.event_id=p_event OR
   (ev.sport IN ('ST','VB') AND split_part(e.event_code,'-',2)=ev.sport)) AND gs_late_910.name_key(a.full_name)=k)
  OR EXISTS(SELECT FROM public.sports_certificates_issued i WHERE i.event_id=p_event AND i.school_id=p_school AND i.recipient_type='athlete' AND gs_late_910.name_key(i.recipient_name)=k)
  THEN RAISE EXCEPTION 'พบชื่อซ้ำในทะเบียนหรือประวัติเกียรติบัตร ลำดับ %',pos+1; END IF;
  IF ev.sport='TT' AND (SELECT count(DISTINCT x.event_id) FROM public.sports_athletes a JOIN public.sports_entries x ON x.id=a.entry_id
  JOIN public.sports_events e ON e.id=x.event_id JOIN public.sports_events curr ON curr.id=p_event WHERE x.school_id=p_school AND x.competition_id=ev.comp AND x.status<>'withdrawn'
  AND e.event_code LIKE 'GS3-TT-%' AND e.level_rule IS NOT DISTINCT FROM curr.level_rule AND gs_late_910.name_key(a.full_name)=k)>=2
  THEN RAISE EXCEPTION 'เทเบิลเทนนิสลงได้ไม่เกินสองรายการต่อรุ่น'; END IF;
  pos:=pos+1;
  INSERT INTO public.sports_athletes(entry_id,full_name,roster_position,status,ign,team_role)
  VALUES(en,nm,pos,'active',ign_value,tag) RETURNING id INTO STRICT aid;
  INSERT INTO gs_late_910.history(athlete_id,entry_id,event_id,school_id,actor_id,created_entry) VALUES(aid,en,p_event,p_school,auth.uid(),p_entry IS NULL);
  added:=added+1;
 END LOOP;
 RETURN jsonb_build_object('entry',en,'added',added,'total',pos);
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA gs_late_910 FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.sports_official_roster_910(uuid),public.sports_official_add_910(uuid,uuid,uuid,integer,text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_official_roster_910(uuid),public.sports_official_add_910(uuid,uuid,uuid,integer,text[]) TO authenticated;
DO $$ BEGIN
 IF has_function_privilege('anon','public.sports_official_add_910(uuid,uuid,uuid,integer,text[])','EXECUTE') OR EXISTS(SELECT FROM gs_late_910.events()) THEN RAISE EXCEPTION 'ตรวจสอบสิทธิ์การติดตั้ง'; END IF;
 PERFORM public.sports_official_roster_910(NULL);
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'READY_OFFICIAL_ROSTER_910' AS result;
