-- v33.59.3b: one event assignment, scoped ROV score entry, athletics field duty.
-- Installation changes functions only; no existing assignments/results are rewritten.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$
BEGIN
 IF to_regprocedure('public.sports_officials_center_assign_v1(uuid[],text,text,text,boolean)') IS NULL
 OR to_regprocedure('public.sports_unified_referee_v1(uuid)') IS NULL
 OR to_regprocedure('public.sports_award_is_published(uuid)') IS NULL
 OR to_regprocedure('public.sports_cert_can_record(uuid)') IS NULL
 OR to_regclass('public.sports_esports_matches') IS NULL
 OR to_regclass('public.sports_ath_rounds') IS NULL THEN
  RAISE EXCEPTION 'STOP: missing migrations 064, 085 or 093 prerequisites';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_proc WHERE oid=to_regprocedure('public.sports_cert_can_record(uuid)') AND prosrc LIKE '%sports_stage3_admin%') THEN
  RAISE EXCEPTION 'STOP: apply and verify SQL 093 first';
 END IF;
END $$;

-- Reuse audited legacy assignment routines. Managed athletics results additionally
-- enable field duty (preserve an existing call-room duty). Do not grant global ROV admin.
CREATE OR REPLACE FUNCTION public.sports_officials_center_assign_v2(p_events uuid[],p_email text,p_scope text,p_duty text,p_active boolean)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid; ath uuid[]; n integer; v uuid;
BEGIN
 SELECT id INTO c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 IF c IS NULL OR auth.uid() IS NULL OR public.sports_stage3_admin(c) IS DISTINCT FROM true THEN RAISE EXCEPTION 'เฉพาะแม่แอดมินเท่านั้น' USING ERRCODE='42501'; END IF;
 IF p_scope IS DISTINCT FROM 'results' OR p_active IS DISTINCT FROM true THEN
  RETURN public.sports_officials_center_assign_v1(p_events,p_email,p_scope,p_duty,p_active);
 END IF;
 -- Validate bounded input and acquire athletics locks before changing referee rows.
 IF p_events IS NULL OR cardinality(p_events) NOT BETWEEN 1 AND 500 OR array_position(p_events,NULL::uuid) IS NOT NULL THEN RAISE EXCEPTION 'เลือกรายการ 1–500 รายการ'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(p_events) x(id) WHERE NOT EXISTS(SELECT 1 FROM public.sports_events e WHERE e.id=x.id AND e.competition_id=c)) THEN RAISE EXCEPTION 'พบรายการนอกการแข่งขัน'; END IF;
 IF EXISTS(SELECT 1 FROM public.sports_events e WHERE e.id=ANY(p_events) AND e.competition_id=c AND (e.event_code LIKE 'GS3-AT-%' OR e.event_type='athletics') AND (SELECT count(DISTINCT r.kind) FROM public.sports_ath_rounds r JOIN public.sports_schedule_sessions s ON s.id=r.session_id AND s.event_id=r.event_id AND s.competition_id=c WHERE r.event_id=e.id)<>1) THEN
  RAISE EXCEPTION 'พบรายการกรีฑาที่ไม่มีรอบพร้อมใช้งาน กรุณาตรวจสอบโปรแกรมก่อนมอบหมาย';
 END IF;
 SELECT array_agg(DISTINCT e.id ORDER BY e.id) INTO ath FROM public.sports_events e WHERE e.id=ANY(p_events) AND e.competition_id=c AND (e.event_code LIKE 'GS3-AT-%' OR e.event_type='athletics');
 IF coalesce(cardinality(ath),0)>0 THEN
  FOREACH v IN ARRAY ath LOOP
   PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v::text),94723);
  END LOOP;
 END IF;
 -- All writes are in one transaction; any failure rolls back everything.
 n:=public.sports_officials_center_assign_v1(p_events,p_email,'results',p_duty,true);
 IF coalesce(cardinality(ath),0)>0 THEN
  PERFORM public.sports_officials_center_assign_v1(ath,p_email,'athletics','field',true);
 END IF;
 RETURN n;
END $$;

-- New score-only entry for per-event ROV referees. Deliberately do not change
-- sports_esports_can_manage, sports_esports_can_edit_event, RLS or reset privileges.
CREATE OR REPLACE FUNCTION public.sports_rov_referee_can_score_v1(p_event uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS (
  SELECT 1 FROM public.sports_events e JOIN public.sports_competitions c ON c.id=e.competition_id
  WHERE e.id=p_event AND c.slug='phayao-secondary-group-sports-2569'
   AND e.event_code IN ('GS3-ES-SM','GS3-ES-SF')
   AND (public.sports_stage3_admin(e.competition_id) OR public.sports_unified_referee_v1(e.id))
 );
$$;
CREATE OR REPLACE FUNCTION public.sports_rov_referee_board_v1(p_event uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF public.sports_rov_referee_can_score_v1(p_event) IS DISTINCT FROM true THEN RAISE EXCEPTION 'ไม่มีสิทธิ์บันทึกผล RoV รายการนี้' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('name',e.sport_name,'code',e.event_code,'published',public.sports_award_is_published(e.id),'event_status',e.status,
  'matches',coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.id,'no',m.match_no,'stage',m.stage,'team1',a.school_name,'team2',b.school_name,'status',m.match_status,'score1',m.score1,'score2',m.score2,'version',m.updated_at,'ready',e.status<>'draft' AND m.match_status IN ('draft','scheduled') AND a.id IS NOT NULL AND b.id IS NOT NULL AND a.id<>b.id) ORDER BY m.play_order NULLS LAST,m.match_no,m.id)
   FROM public.sports_esports_matches m
   LEFT JOIN public.sports_esports_group_teams a ON a.id=m.team1_id AND a.event_id=e.id AND a.competition_id=e.competition_id
   LEFT JOIN public.sports_esports_group_teams b ON b.id=m.team2_id AND b.event_id=e.id AND b.competition_id=e.competition_id
   WHERE m.event_id=e.id AND m.competition_id=e.competition_id),'[]'::jsonb)) INTO result
 FROM public.sports_events e WHERE e.id=p_event;
 RETURN result;
END $$;

-- First result only: preserves schedule and registration, never clears an existing result.
-- Propagates winner/loser to the existing next slot only when safe. Corrections remain
-- in the established admin path. Locks match existing award transaction order.
CREATE OR REPLACE FUNCTION public.sports_rov_referee_score_v1(p_event uuid,p_match uuid,p_expected timestamptz,p_score1 integer,p_score2 integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE m public.sports_esports_matches%rowtype; child public.sports_esports_matches%rowtype; route record; winner uuid; loser uuid; target_team uuid;
BEGIN
 IF public.sports_rov_referee_can_score_v1(p_event) IS DISTINCT FROM true THEN RAISE EXCEPTION 'ไม่มีสิทธิ์บันทึกผล RoV รายการนี้' USING ERRCODE='42501'; END IF;
 IF p_score1 IS NULL OR p_score2 IS NULL OR NOT ((p_score1=2 AND p_score2 IN (0,1)) OR (p_score2=2 AND p_score1 IN (0,1))) THEN RAISE EXCEPTION 'ผล Best of Three ต้องเป็น 2–0, 2–1, 0–2 หรือ 1–2'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
 PERFORM 1 FROM public.sports_esports_matches WHERE event_id=p_event ORDER BY id FOR UPDATE;
 SELECT * INTO m FROM public.sports_esports_matches WHERE id=p_match AND event_id=p_event;
 IF NOT FOUND OR public.sports_rov_referee_can_score_v1(p_event) IS DISTINCT FROM true THEN RAISE EXCEPTION 'ไม่พบคู่หรือไม่มีสิทธิ์' USING ERRCODE='42501'; END IF;
 IF p_expected IS NULL OR m.updated_at IS DISTINCT FROM p_expected OR m.match_status NOT IN ('draft','scheduled') OR public.sports_award_is_published(p_event) IS DISTINCT FROM false OR NOT EXISTS(SELECT 1 FROM public.sports_events e WHERE e.id=p_event AND e.competition_id=m.competition_id AND e.status<>'draft') THEN RAISE EXCEPTION 'คู่ไม่พร้อม ประกาศผลแล้ว หรือข้อมูลเปลี่ยน กรุณาโหลดใหม่'; END IF;
 IF m.team1_id IS NULL OR m.team2_id IS NULL OR m.team1_id=m.team2_id OR (SELECT count(*) FROM public.sports_esports_group_teams t WHERE t.event_id=p_event AND t.competition_id=m.competition_id AND t.id IN (m.team1_id,m.team2_id))<>2 THEN RAISE EXCEPTION 'คู่แข่งขันยังไม่พร้อม'; END IF;
 winner:=CASE WHEN p_score1>p_score2 THEN m.team1_id ELSE m.team2_id END;
 loser:=CASE WHEN p_score1>p_score2 THEN m.team2_id ELSE m.team1_id END;
 IF m.stage='group' AND (m.winner_next_match_id IS NOT NULL OR m.loser_next_match_id IS NOT NULL) THEN RAISE EXCEPTION 'เส้นทางรอบแบ่งกลุ่มผิดปกติ ให้ผู้ดูแลตรวจสอบ'; END IF;
 PERFORM pg_catalog.set_config('app.esports_reason','บันทึกผลครั้งแรกโดยกรรมการประจำรายการ v33.59.3b',true);
 FOR route IN SELECT * FROM (VALUES (m.winner_next_match_id,m.winner_next_slot,winner),(m.loser_next_match_id,m.loser_next_slot,loser)) AS v(id,slot,team) WHERE id IS NOT NULL LOOP
  SELECT * INTO child FROM public.sports_esports_matches WHERE id=route.id AND event_id=p_event AND competition_id=m.competition_id;
  IF NOT FOUND OR child.id=m.id OR route.slot IS NULL OR route.slot NOT IN (1,2) OR NOT ((m.stage='knockout' AND child.stage='semifinal') OR (m.stage='semifinal' AND child.stage IN ('final','third_place'))) OR child.match_status NOT IN ('draft','scheduled') THEN RAISE EXCEPTION 'สายรอบถัดไปไม่พร้อม ให้ผู้ดูแลตรวจสอบ'; END IF;
  IF (SELECT count(*) FROM public.sports_esports_matches x WHERE x.event_id=p_event AND x.competition_id=m.competition_id AND ((x.winner_next_match_id=route.id AND x.winner_next_slot=route.slot) OR (x.loser_next_match_id=route.id AND x.loser_next_slot=route.slot)))<>1 OR (m.winner_next_match_id=m.loser_next_match_id AND m.winner_next_slot=m.loser_next_slot) THEN RAISE EXCEPTION 'พบสายรอบถัดไปซ้ำ'; END IF;
  target_team:=CASE WHEN route.slot=1 THEN child.team1_id ELSE child.team2_id END;
  IF (target_team IS NOT NULL AND target_team<>route.team) OR (CASE WHEN route.slot=1 THEN child.team2_id ELSE child.team1_id END)=route.team THEN RAISE EXCEPTION 'ทีมรอบถัดไปไม่ตรงสาย ให้ผู้ดูแลตรวจสอบ'; END IF;
  UPDATE public.sports_esports_matches SET team1_id=CASE WHEN route.slot=1 THEN route.team ELSE team1_id END,team2_id=CASE WHEN route.slot=2 THEN route.team ELSE team2_id END WHERE id=child.id AND target_team IS DISTINCT FROM route.team;
 END LOOP;
 UPDATE public.sports_esports_matches SET match_status='completed',score1=p_score1,score2=p_score2 WHERE id=m.id;
END $$;
REVOKE ALL ON FUNCTION public.sports_officials_center_assign_v2(uuid[],text,text,text,boolean),public.sports_rov_referee_can_score_v1(uuid),public.sports_rov_referee_board_v1(uuid),public.sports_rov_referee_score_v1(uuid,uuid,timestamptz,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_officials_center_assign_v2(uuid[],text,text,text,boolean),public.sports_rov_referee_board_v1(uuid),public.sports_rov_referee_score_v1(uuid,uuid,timestamptz,integer,integer) TO authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
