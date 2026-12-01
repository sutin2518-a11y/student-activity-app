-- v33.56.1: append-only late athlete additions for existing school entries.
-- Install AFTER 074; does not modify existing entries, athletes, fixtures, scores, awards.
-- IMPORTANT: review and test with a STAGING copy of deployed schema before production.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $preflight$
DECLARE t text;
BEGIN
 IF to_regprocedure('public.sports_school_late_reg_allowed_v1(uuid,uuid)') IS NULL THEN
   RAISE EXCEPTION 'STOP: SQL 074 for new late registrations is not installed. No changes committed.';
 END IF;
 FOREACH t IN ARRAY ARRAY[
   'public.sports_entries','public.sports_athletes','public.sports_events',
   'public.sports_competitions','public.sports_user_roles','public.sports_schools',
   'public.sports_football_player_details','public.sports_volleyball_player_forms',
   'public.sports_takraw_player_forms','public.sports_tt_player_forms'
 ] LOOP
   IF to_regclass(t) IS NULL THEN RAISE EXCEPTION 'STOP: missing required table %, review deployed migrations',t; END IF;
 END LOOP;
END $preflight$;

CREATE TABLE IF NOT EXISTS public.sports_school_roster_addition_audit_v1 (
  athlete_id uuid PRIMARY KEY,
  entry_id uuid NOT NULL,
  event_id uuid NOT NULL,
  school_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  previous_count integer NOT NULL,
  new_count integer NOT NULL,
  added_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.sports_school_roster_addition_audit_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sports_school_roster_addition_audit_v1 FROM PUBLIC, anon, authenticated;

-- Only a school manager for the entry's school can use the new append-only action.
CREATE OR REPLACE FUNCTION public.sports_school_append_info_v1(p_entry uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE en public.sports_entries%ROWTYPE; ev public.sports_events%ROWTYPE;
        v_count integer; v_max integer; v_mode text;
BEGIN
 IF auth.uid() IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO en FROM public.sports_entries WHERE id = p_entry;
 IF NOT FOUND OR en.status NOT IN ('approved','submitted') THEN RETURN NULL; END IF;
 SELECT * INTO ev FROM public.sports_events WHERE id = en.event_id;
 IF NOT FOUND OR ev.status NOT IN ('scheduled','registration','closed')
 OR NOT EXISTS (SELECT 1 FROM public.sports_competitions c WHERE c.id=ev.competition_id AND c.slug='phayao-secondary-group-sports-2569')
 OR NOT EXISTS (SELECT 1 FROM public.sports_user_roles r WHERE r.user_id=auth.uid() AND r.is_active
   AND r.role='school_manager' AND r.school_id=en.school_id AND (r.competition_id IS NULL OR r.competition_id=ev.competition_id)) THEN RETURN NULL; END IF;
 v_mode := CASE
 WHEN ev.event_code LIKE 'GS3-VB-%' THEN 'volleyball'
 WHEN ev.event_code LIKE 'GS3-ST-%' THEN 'takraw'
 WHEN ev.event_code LIKE 'GS3-TT-%' THEN 'tabletennis'
 WHEN ev.event_code LIKE 'GS3-FB-%' THEN 'football'
 WHEN ev.event_code LIKE 'GS3-FS-%' THEN 'futsal'
 WHEN ev.event_code LIKE 'GS3-BB-%' THEN 'basketball'
 WHEN ev.event_code LIKE 'GS3-PT-%' THEN 'petanque'
 WHEN ev.event_code LIKE 'GS3-ES-%' THEN 'esports'
 WHEN ev.event_type='team' THEN 'basic'
 ELSE 'individual' END;
 v_max := CASE v_mode
   WHEN 'football' THEN LEAST(20,coalesce(ev.max_athletes_per_entry,20))
   WHEN 'futsal' THEN LEAST(14,coalesce(ev.max_athletes_per_entry,14))
   WHEN 'basketball' THEN LEAST(12,coalesce(ev.max_athletes_per_entry,12))
   WHEN 'volleyball' THEN LEAST(12,coalesce(ev.max_athletes_per_entry,12))
   WHEN 'takraw' THEN LEAST(5,coalesce(ev.max_athletes_per_entry,5))
   WHEN 'petanque' THEN LEAST(4,coalesce(ev.max_athletes_per_entry,4))
   WHEN 'tabletennis' THEN LEAST((CASE WHEN ev.event_code LIKE '%-S' THEN 1 ELSE 2 END),coalesce(ev.max_athletes_per_entry,2))
   ELSE LEAST(20,coalesce(ev.max_athletes_per_entry,1)) END;
 SELECT count(*)::integer INTO v_count FROM public.sports_athletes WHERE entry_id=en.id;
 RETURN pg_catalog.jsonb_build_object('entry_id',en.id,'event_id',ev.id,'event_code',ev.event_code,
   'event_name',ev.sport_name,'mode',v_mode,'count',v_count,'maximum',v_max,
   'remaining',greatest(v_max-v_count,0),'status',en.status);
END $fn$;
REVOKE ALL ON FUNCTION public.sports_school_append_info_v1(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sports_school_append_info_v1(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.sports_school_append_roster_v1(p_entry uuid,p_players jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE en public.sports_entries%ROWTYPE; ev public.sports_events%ROWTYPE;
        v_mode text; v_max int; v_count int; v_new int; v_position int;
        p jsonb; v_name text; v_student text; v_jersey int; v_birth date; v_aid uuid;
        v_added_ids uuid[] := ARRAY[]::uuid[]; v_normalized text; v_index int:=0;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบบัญชีโรงเรียน' USING errcode='42501'; END IF;
 IF p_players IS NULL OR jsonb_typeof(p_players)<>'array' OR jsonb_array_length(p_players) NOT BETWEEN 1 AND 20 THEN
   RAISE EXCEPTION 'กรุณาระบุรายชื่อนักกีฬาที่จะเพิ่ม 1–20 คน'; END IF;
 -- Race protection; a lock serializes two additions to the same entry.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_entry::text), 56561);
 SELECT * INTO en FROM public.sports_entries WHERE id=p_entry FOR UPDATE;
 IF NOT FOUND OR en.status NOT IN ('approved','submitted') THEN RAISE EXCEPTION 'ไม่พบใบสมัครที่ส่งแล้ว หรือใบสมัครไม่อยู่ในสถานะเพิ่มรายชื่อได้'; END IF;
 SELECT * INTO ev FROM public.sports_events WHERE id=en.event_id;
 IF NOT FOUND OR ev.status NOT IN ('scheduled','registration','closed') OR ev.competition_id<>en.competition_id OR
 NOT EXISTS(SELECT 1 FROM public.sports_competitions c WHERE c.id=ev.competition_id AND c.slug='phayao-secondary-group-sports-2569') THEN
   RAISE EXCEPTION 'รายการนี้ยังไม่เปิดให้ส่งใบสมัคร'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.sports_user_roles r WHERE r.user_id=auth.uid() AND r.is_active AND r.role='school_manager'
     AND r.school_id=en.school_id AND (r.competition_id IS NULL OR r.competition_id=ev.competition_id)) THEN
   RAISE EXCEPTION 'บัญชีนี้ไม่มีสิทธิ์เพิ่มรายชื่อให้โรงเรียนนี้' USING errcode='42501'; END IF;
 v_mode := CASE
 WHEN ev.event_code LIKE 'GS3-VB-%' THEN 'volleyball'
 WHEN ev.event_code LIKE 'GS3-ST-%' THEN 'takraw'
 WHEN ev.event_code LIKE 'GS3-TT-%' THEN 'tabletennis'
 WHEN ev.event_code LIKE 'GS3-FB-%' THEN 'football'
 WHEN ev.event_code LIKE 'GS3-FS-%' THEN 'futsal'
 WHEN ev.event_code LIKE 'GS3-BB-%' THEN 'basketball'
 WHEN ev.event_code LIKE 'GS3-PT-%' THEN 'petanque'
 WHEN ev.event_code LIKE 'GS3-ES-%' THEN 'esports'
 WHEN ev.event_type='team' THEN 'basic'
 ELSE 'individual' END;
 v_max := CASE v_mode
   WHEN 'football' THEN least(20,coalesce(ev.max_athletes_per_entry,20))
   WHEN 'futsal' THEN least(14,coalesce(ev.max_athletes_per_entry,14))
   WHEN 'basketball' THEN least(12,coalesce(ev.max_athletes_per_entry,12))
   WHEN 'volleyball' THEN least(12,coalesce(ev.max_athletes_per_entry,12))
   WHEN 'takraw' THEN least(5,coalesce(ev.max_athletes_per_entry,5))
   WHEN 'petanque' THEN least(4,coalesce(ev.max_athletes_per_entry,4))
   WHEN 'tabletennis' THEN least((CASE WHEN ev.event_code LIKE '%-S' THEN 1 ELSE 2 END),coalesce(ev.max_athletes_per_entry,2))
   ELSE least(20,coalesce(ev.max_athletes_per_entry,1)) END;
 SELECT count(*)::int,coalesce(max(roster_position),0) INTO v_count,v_position
   FROM public.sports_athletes WHERE entry_id=en.id;
 v_new:=jsonb_array_length(p_players);
 IF v_new+v_count>v_max OR v_mode='individual' OR v_position+v_new>20 THEN
   RAISE EXCEPTION 'เพิ่มรายชื่อไม่ได้: มี % คน เพิ่มอีก % คน เกินจำนวนสูงสุด % คนของรายการนี้',v_count,v_new,v_max; END IF;

 FOR p IN SELECT value FROM jsonb_array_elements(p_players) LOOP
   v_index:=v_index+1;
   IF jsonb_typeof(p)<>'object' THEN RAISE EXCEPTION 'ข้อมูลนักกีฬาคนที่ % ไม่ถูกต้อง',v_index; END IF;
   v_name:=btrim(coalesce(p->>'full_name',''));
   v_student:=nullif(btrim(coalesce(p->>'student_code','')),'');
   v_normalized:=pg_catalog.regexp_replace(v_name,'[[:space:]]+','','g');
   IF length(v_name) NOT BETWEEN 3 AND 160 OR length(coalesce(v_student,''))>80 THEN
     RAISE EXCEPTION 'กรุณาระบุชื่อนักกีฬาคนที่ % ให้ถูกต้อง',v_index; END IF;
   -- Same-entry duplicates: compare new names both with stored rows and with the input itself.
   IF EXISTS(SELECT 1 FROM public.sports_athletes a WHERE a.entry_id=en.id
       AND (pg_catalog.regexp_replace(btrim(a.full_name),'[[:space:]]+','','g')=v_normalized
         OR (v_student IS NOT NULL AND a.student_code=v_student))) THEN
     RAISE EXCEPTION 'พบรายชื่อนักกีฬาเดิมซ้ำ: %',v_name; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_players) q
       WHERE pg_catalog.regexp_replace(btrim(coalesce(q->>'full_name','')),'[[:space:]]+','','g')=v_normalized
          OR (v_student IS NOT NULL AND nullif(btrim(q->>'student_code'),'')=v_student))
       AND (SELECT count(*) FROM jsonb_array_elements(p_players) q
            WHERE pg_catalog.regexp_replace(btrim(coalesce(q->>'full_name','')),'[[:space:]]+','','g')=v_normalized
               OR (v_student IS NOT NULL AND nullif(btrim(q->>'student_code'),'')=v_student))>1 THEN
     RAISE EXCEPTION 'รายชื่อหรือรหัสนักเรียนซ้ำภายในข้อมูลที่ส่ง'; END IF;

   -- Preserve sport-specific cross-entry duplicate restrictions.
   IF v_mode IN ('football','futsal','basketball','volleyball','takraw') AND EXISTS(
     SELECT 1 FROM public.sports_athletes a JOIN public.sports_entries other ON other.id=a.entry_id
     JOIN public.sports_events oe ON oe.id=other.event_id
     WHERE other.competition_id=en.competition_id AND other.school_id=en.school_id
       AND other.id<>en.id AND other.status<>'withdrawn'
       AND ( (v_mode='football' AND oe.event_code LIKE 'GS3-FB-%')
          OR (v_mode='futsal' AND oe.event_code LIKE 'GS3-FS-%')
          OR (v_mode='basketball' AND oe.event_code LIKE 'GS3-BB-%')
          OR (v_mode='volleyball' AND oe.event_code LIKE 'GS3-VB-%')
          OR (v_mode='takraw' AND oe.event_code LIKE 'GS3-ST-%'))
       AND (pg_catalog.regexp_replace(btrim(a.full_name),'[[:space:]]+','','g')=v_normalized
         OR (v_student IS NOT NULL AND a.student_code=v_student))
   ) THEN RAISE EXCEPTION 'นักกีฬา % ลงทะเบียนซ้ำในรายการอื่นของกีฬาชนิดเดียวกัน',v_name; END IF;

   IF v_mode='tabletennis' AND (
      SELECT count(DISTINCT other.event_id) FROM public.sports_athletes a
      JOIN public.sports_entries other ON other.id=a.entry_id
      JOIN public.sports_events oe ON oe.id=other.event_id
      WHERE other.competition_id=en.competition_id AND other.school_id=en.school_id AND other.status<>'withdrawn'
        AND other.id<>en.id AND oe.event_code LIKE 'GS3-TT-%'
        AND substring(oe.event_code FROM '^GS3-TT-(13|15|U)')=substring(ev.event_code FROM '^GS3-TT-(13|15|U)')
        AND pg_catalog.regexp_replace(btrim(a.full_name),'[[:space:]]+','','g')=v_normalized
   )>=2 THEN RAISE EXCEPTION 'ปิงปอง: นักกีฬาลงรุ่นเดียวกันได้ไม่เกิน 2 รายการ'; END IF;

   v_jersey:=NULL; v_birth:=NULL;
   IF v_mode IN ('football','futsal','basketball','volleyball','takraw') THEN
     IF coalesce(p->>'jersey_number','') !~ '^[0-9]{1,3}$' THEN RAISE EXCEPTION 'ระบุหมายเลขเสื้อนักกีฬา %',v_name; END IF;
     v_jersey:=(p->>'jersey_number')::int;
     IF (v_mode IN ('football','futsal','basketball') AND v_jersey>99) OR
        (v_mode='takraw' AND v_jersey NOT BETWEEN 1 AND 36) THEN RAISE EXCEPTION 'หมายเลขเสื้ออยู่นอกช่วงที่อนุญาต'; END IF;
     IF EXISTS(SELECT 1 FROM public.sports_football_player_details d WHERE d.entry_id=en.id AND d.jersey_number=v_jersey) OR
        (v_mode='volleyball' AND EXISTS(SELECT 1 FROM public.sports_volleyball_player_forms f JOIN public.sports_athletes a ON a.id=f.athlete_id WHERE a.entry_id=en.id AND f.jersey_number::int=v_jersey)) OR
        (v_mode='takraw' AND EXISTS(SELECT 1 FROM public.sports_takraw_player_forms f JOIN public.sports_athletes a ON a.id=f.athlete_id WHERE a.entry_id=en.id AND f.jersey_number=v_jersey)) THEN
       RAISE EXCEPTION 'หมายเลขเสื้อ % ซ้ำในใบสมัครเดิม',v_jersey; END IF;
     IF (SELECT count(*) FROM jsonb_array_elements(p_players) q WHERE (q->>'jersey_number') ~ '^[0-9]{1,3}$' AND (q->>'jersey_number')::int=v_jersey)>1 THEN
       RAISE EXCEPTION 'หมายเลขเสื้อซ้ำในรายชื่อที่จะเพิ่ม'; END IF;
   END IF;
   IF v_mode IN ('football','futsal','volleyball','takraw','tabletennis') OR
      (v_mode='basketball' AND nullif(p->>'birth_date','') IS NOT NULL) THEN
     IF coalesce(p->>'birth_date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
       RAISE EXCEPTION 'กรุณาระบุวันเกิด (ค.ศ. YYYY-MM-DD) ให้ %',v_name; END IF;
     v_birth:=(p->>'birth_date')::date;
     IF v_birth<'1900-01-01' OR v_birth>(now() at time zone 'Asia/Bangkok')::date THEN RAISE EXCEPTION 'วันเกิดไม่ถูกต้อง'; END IF;
   END IF;
   IF v_mode='volleyball' AND (
        coalesce(p->>'weight_kg','') !~ '^[0-9]{1,3}(\.[0-9]{1,2})?$' OR
        coalesce(p->>'height_cm','') !~ '^[0-9]{1,3}(\.[0-9]{1,2})?$' OR
        (p->>'weight_kg')::numeric<=0 OR (p->>'height_cm')::numeric<=0 OR
        length(coalesce(p->>'note',''))>200) THEN RAISE EXCEPTION 'กรุณาระบุน้ำหนักและส่วนสูงของ %',v_name; END IF;
   -- Respect the same published age cutoff used by the existing 15-year-old basketball/futsal registrations.
   IF ev.event_code IN ('GS3-BB-15M','GS3-BB-15F','GS3-FS-15M','GS3-VB-15M','GS3-VB-15F','GS3-FB-15M')
      AND v_birth IS NOT NULL AND v_birth < DATE '2011-01-01' THEN
       RAISE EXCEPTION 'นักกีฬา % ไม่ผ่านเกณฑ์รุ่นอายุไม่เกิน 15 ปี',v_name; END IF;
   IF ev.event_code='GS3-FB-13M' AND v_birth IS NOT NULL AND v_birth < DATE '2013-01-01' THEN
       RAISE EXCEPTION 'นักกีฬา % ไม่ผ่านเกณฑ์รุ่นอายุไม่เกิน 13 ปี',v_name; END IF;
   v_position:=v_position+1;
   INSERT INTO public.sports_athletes(entry_id,student_code,full_name,grade_level,gender,roster_position,ign,team_role,play_position)
     VALUES(en.id,v_student,v_name,nullif(p->>'grade_level',''),NULL,v_position,
       CASE WHEN v_mode='esports' THEN nullif(btrim(coalesce(p->>'ign','')),'') ELSE NULL END,
       CASE WHEN v_mode='esports' THEN nullif(btrim(coalesce(p->>'team_role','')),'') ELSE NULL END,
       CASE WHEN v_mode='esports' THEN nullif(btrim(coalesce(p->>'play_position','')),'') ELSE NULL END)
     RETURNING id INTO v_aid;
   IF v_mode IN ('football','futsal','basketball') THEN
     INSERT INTO public.sports_football_player_details(entry_id,roster_position,birth_date,jersey_number,player_role,player_note)
       VALUES(en.id,v_position,v_birth,v_jersey,left(coalesce(p->>'player_role',''),59),left(coalesce(p->>'player_note',''),299));
   ELSIF v_mode='volleyball' THEN
     INSERT INTO public.sports_volleyball_player_forms(athlete_id,jersey_number,birth_date,weight_kg,height_cm,note)
       VALUES(v_aid,v_jersey::text,v_birth,(p->>'weight_kg')::numeric,(p->>'height_cm')::numeric,coalesce(p->>'note',''));
   ELSIF v_mode='takraw' THEN
     INSERT INTO public.sports_takraw_player_forms(athlete_id,birth_date,jersey_number)
       VALUES(v_aid,v_birth,v_jersey);
   ELSIF v_mode='tabletennis' THEN
     INSERT INTO public.sports_tt_player_forms(athlete_id,birth_date) VALUES(v_aid,v_birth);
   END IF;
   INSERT INTO public.sports_school_roster_addition_audit_v1(athlete_id,entry_id,event_id,school_id,actor_id,previous_count,new_count)
     VALUES(v_aid,en.id,ev.id,en.school_id,auth.uid(),v_count,v_count+v_new);
   v_added_ids:=array_append(v_added_ids,v_aid);
 END LOOP;
 RETURN jsonb_build_object('entry_id',en.id,'added',array_length(v_added_ids,1),'total',v_count+v_new,'maximum',v_max);
END $fn$;
REVOKE ALL ON FUNCTION public.sports_school_append_roster_v1(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sports_school_append_roster_v1(uuid,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
