-- 070: Publish table-tennis knockout fixtures before match times and winners are known.
-- Matches remain separate from results. Other sports, applications, and recorded scores are untouched.
-- Requires migrations 045, 061 and 069. Install SQL before deploying the new UI.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $check$
BEGIN
  IF to_regprocedure('public.sports_tt_expected(uuid)') IS NULL
     OR to_regprocedure('public.sports_stage3_admin(uuid)') IS NULL
     OR to_regprocedure('public.sports_award_is_published(uuid)') IS NULL
     OR to_regprocedure('public.sports_tt_save(uuid,timestamp with time zone,jsonb)') IS NULL
  THEN RAISE EXCEPTION 'Missing table-tennis dependencies; no data changed'; END IF;
END;
$check$;

-- Publicly announce the existing bracket, not fictitious start times or winners.
-- This is an administrator-only, per-event operation. It does not touch completed games.
CREATE OR REPLACE FUNCTION public.sports_tt_publish_bracket_v33_40(p_event uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $$
DECLARE
  comp uuid;
  ev public.sports_events%rowtype;
  n integer;
  expected integer;
BEGIN
  SELECT id INTO STRICT comp FROM public.sports_competitions
   WHERE slug='phayao-secondary-group-sports-2569';
  IF auth.uid() IS NULL OR NOT public.sports_stage3_admin(comp) THEN
    RAISE EXCEPTION 'เฉพาะแม่แอดมินจัดการเผยแพร่โปรแกรม' USING errcode='42501';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(comp::text),252541);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
  SELECT * INTO STRICT ev FROM public.sports_events
   WHERE id=p_event AND competition_id=comp FOR SHARE;
  IF ev.event_code !~ '^GS3-TT-' OR ev.status NOT IN ('registration','scheduled','closed')
     OR public.sports_award_is_published(p_event) THEN
    RAISE EXCEPTION 'สถานะการแข่งขันหรือชนิดกีฬาไม่รองรับ';
  END IF;
  PERFORM 1 FROM public.sports_football_matches
   WHERE event_id=p_event AND competition_id=comp ORDER BY id FOR UPDATE;
  expected:=public.sports_tt_expected(p_event);
  IF expected IS NULL OR expected<=0 OR
     (SELECT count(*) FROM public.sports_football_matches
       WHERE event_id=p_event AND competition_id=comp AND status<>'cancelled')<>expected OR
     (SELECT count(DISTINCT match_no) FROM public.sports_football_matches
       WHERE event_id=p_event AND competition_id=comp AND status<>'cancelled')<>expected THEN
    RAISE EXCEPTION 'จำนวนคู่หรือเลขคู่ไม่ตรงโปรแกรมเดิม กรุณาตรวจสอบก่อนเผยแพร่';
  END IF;
  -- A day, bracket slot and both displayed competitors must exist; start/end
  -- times, table number and yet-undecided winning school are NOT required.
  IF EXISTS (
    SELECT 1 FROM public.sports_football_matches m
    WHERE m.event_id=p_event AND m.competition_id=comp AND m.status='draft'
      AND (m.scheduled_date IS NULL OR m.match_no IS NULL OR m.match_no<1
        OR NULLIF(btrim(coalesce(m.source_participants,'')),'') IS NULL
        OR NULLIF(btrim(coalesce(m.team1_name,'')),'') IS NULL
        OR NULLIF(btrim(coalesce(m.team2_name,'')),'') IS NULL)
  ) THEN
    RAISE EXCEPTION 'โปรแกรมยังไม่มีวันที่ เลขคู่ หรือข้อมูลสายการแข่งขัน';
  END IF;
  UPDATE public.sports_football_matches
     SET status='published',
         tt_reviewed=(tt_reviewed AND start_time IS NOT NULL AND
           tt_end_time IS NOT NULL AND tt_end_time>start_time AND
           coalesce(tt_best_of IN (3,5,7),false) AND
           btrim(coalesce(venue_name,''))<>'')
   WHERE competition_id=comp AND event_id=p_event AND status='draft';
  GET DIAGNOSTICS n=ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.sports_tt_publish_bracket_v33_40(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sports_tt_publish_bracket_v33_40(uuid) TO authenticated;

-- Allow the administrator to fill in time, table and rules *after* announcing
-- a bracket. Preserve the status, bracket sources and all actual scores.
CREATE OR REPLACE FUNCTION public.sports_tt_update_schedule_v33_40(
  p_match uuid, p_expected timestamptz, p_data jsonb
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $$
DECLARE
  m public.sports_football_matches%rowtype;
  e public.sports_events%rowtype;
  comp uuid;
  v_event uuid;
  da date;
  st time;
  et time;
  best integer;
  venue text;
  table_number text;
  wants_review boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบ' USING errcode='42501'; END IF;
  SELECT id INTO STRICT comp FROM public.sports_competitions
   WHERE slug='phayao-secondary-group-sports-2569';
  IF NOT public.sports_stage3_admin(comp) THEN
    RAISE EXCEPTION 'เฉพาะแม่แอดมินแก้ไขกำหนดการแข่งขัน' USING errcode='42501';
  END IF;
  IF jsonb_typeof(p_data) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'ข้อมูลโปรแกรมไม่ถูกต้อง';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(comp::text),252541);
  SELECT event_id INTO STRICT v_event FROM public.sports_football_matches
    WHERE id=p_match AND competition_id=comp;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_event::text),94723);
  SELECT * INTO STRICT e FROM public.sports_events
    WHERE id=v_event AND competition_id=comp FOR SHARE;
  IF e.event_code !~ '^GS3-TT-' OR e.status NOT IN ('registration','scheduled','closed')
     OR public.sports_award_is_published(e.id) THEN
    RAISE EXCEPTION 'ไม่อนุญาตให้แก้กำหนดการแข่งขันในสถานะนี้';
  END IF;
  SELECT * INTO STRICT m FROM public.sports_football_matches
   WHERE id=p_match AND event_id=e.id AND competition_id=comp FOR UPDATE;
  IF m.status NOT IN ('draft','published') OR m.updated_at IS DISTINCT FROM p_expected
     OR m.score1 IS NOT NULL OR m.score2 IS NOT NULL THEN
    RAISE EXCEPTION 'ข้อมูลคู่นี้เปลี่ยนแล้วหรือมีผลการแข่งขัน กรุณาโหลดใหม่';
  END IF;
  da:=NULLIF(p_data->>'date','')::date;
  st:=NULLIF(p_data->>'time','')::time;
  et:=NULLIF(p_data->>'end','')::time;
  best:=NULLIF(p_data->>'best','')::integer;
  table_number:=coalesce(p_data->>'table','');
  wants_review:=coalesce((p_data->>'reviewed')::boolean,false);
  IF da IS NULL OR da NOT BETWEEN DATE '2026-12-02' AND DATE '2026-12-03'
     OR (st IS NULL)<>(et IS NULL) OR (st IS NOT NULL AND et<=st)
     OR (best IS NOT NULL AND best NOT IN (3,5,7)) THEN
    RAISE EXCEPTION 'ตรวจวันที่ เวลาเริ่ม–สิ้นสุด และจำนวนเกม (ว่างได้ถ้ายังไม่กำหนด)';
  END IF;
  IF table_number<>'' THEN
    IF table_number !~ '^[1-9][0-9]?$' OR coalesce(p_data->>'venue','') NOT IN ('golden','huen') THEN
      RAISE EXCEPTION 'กรุณาระบุสถานที่และหมายเลขโต๊ะที่ถูกต้อง';
    END IF;
    venue:=(CASE WHEN p_data->>'venue'='golden'
      THEN 'ห้องประชุม Golden Pagoda โรงเรียนเชียงคำวิทยาคม'
      ELSE 'ห้องประชุมเฮือนคำ อาคาร 6 โรงเรียนพะเยาพิทยาคม' END)
      ||' โต๊ะ '||table_number;
  ELSE
    venue:=coalesce(m.venue_name,'');
  END IF;
  IF st IS NOT NULL AND btrim(venue)='' THEN
    RAISE EXCEPTION 'กำหนดหมายเลขโต๊ะก่อนบันทึกเวลาแข่งขัน';
  END IF;
  IF st IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.sports_football_matches n
    WHERE n.id<>m.id AND n.competition_id=comp
      AND public.sports_is_tabletennis(n.event_id)
      AND n.status<>'cancelled' AND n.scheduled_date=da
      AND btrim(n.venue_name)=btrim(venue)
      AND n.start_time IS NOT NULL AND n.tt_end_time IS NOT NULL
      AND st<n.tt_end_time AND n.start_time<et
  ) THEN
    RAISE EXCEPTION 'โต๊ะแข่งขันมีเวลาซ้อนกัน';
  END IF;
  -- Even if user checks the box, an untimed fixture remains NOT ready for scoring.
  UPDATE public.sports_football_matches
    SET scheduled_date=da,start_time=st,tt_end_time=et,
        venue_name=venue,tt_best_of=best,
        tt_reviewed=(wants_review AND st IS NOT NULL AND et IS NOT NULL
          AND coalesce(best IN (3,5,7),false) AND btrim(venue)<>'')
    WHERE id=m.id AND event_id=e.id AND competition_id=comp;
END $$;
REVOKE ALL ON FUNCTION public.sports_tt_update_schedule_v33_40(uuid,timestamptz,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sports_tt_update_schedule_v33_40(uuid,timestamptz,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'READY - table tennis can publish brackets without times' AS tabletennis_publish_v33_40;
