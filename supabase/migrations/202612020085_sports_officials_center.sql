-- v33.57.13 | One administrator center. Additive RPCs; no data changes on installation.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF to_regclass('public.sports_ath_duties') IS NULL OR to_regclass('public.sports_ath_rounds') IS NULL OR to_regclass('public.sports_ath_audit') IS NULL OR to_regclass('public.sports_event_referees') IS NULL OR to_regclass('public.sports_certificate_officials') IS NULL OR to_regclass('public.sports_esports_admins') IS NULL OR to_regclass('public.sports_central_certificate_officials') IS NULL OR to_regprocedure('public.sports_event_referee_assign(uuid,text,boolean)') IS NULL OR to_regprocedure('public.sports_cert_set_official(uuid,text,boolean)') IS NULL OR to_regprocedure('public.sports_esports_set_admin(uuid,text,boolean)') IS NULL OR to_regprocedure('public.sports_central_cert_assign(text,boolean)') IS NULL THEN
  RAISE EXCEPTION 'STOP: required officials/athletics migrations missing';
 END IF;
END $$;
CREATE OR REPLACE FUNCTION public.sports_officials_center_v1(p_email text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid; mail text:=lower(btrim(coalesce(p_email,''))); events jsonb; accounts jsonb; login_status text;
BEGIN
 SELECT id INTO c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 IF c IS NULL OR auth.uid() IS NULL OR public.sports_stage3_admin(c) IS DISTINCT FROM true THEN RAISE EXCEPTION 'เฉพาะแม่แอดมินเท่านั้น' USING ERRCODE='42501'; END IF;
 IF length(mail)>254 THEN RAISE EXCEPTION 'อีเมลยาวเกินกำหนด'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',e.id,'name',e.sport_name,'code',e.event_code,'event_type',e.event_type,'kind',a.kind,'rounds',coalesce(a.n,0),'results',r.is_active,'certificate',o.is_active,'duty',d.duty) ORDER BY e.event_code NULLS LAST,e.sport_name,e.id),'[]'::jsonb) INTO events
 FROM public.sports_events e
 LEFT JOIN LATERAL (SELECT CASE WHEN count(DISTINCT ar.kind)=1 THEN min(ar.kind) ELSE NULL END AS kind,count(*) AS n FROM public.sports_ath_rounds ar JOIN public.sports_schedule_sessions ss ON ss.id=ar.session_id AND ss.event_id=ar.event_id AND ss.competition_id=c WHERE ar.event_id=e.id) a ON true
 LEFT JOIN public.sports_event_referees r ON r.event_id=e.id AND r.competition_id=c AND r.email=mail
 LEFT JOIN public.sports_certificate_officials o ON o.event_id=e.id AND o.competition_id=c AND o.email=mail
 LEFT JOIN public.sports_ath_duties d ON d.event_id=e.id AND d.email=mail
 WHERE e.competition_id=c;
 SELECT coalesce(jsonb_agg(x.email ORDER BY x.email),'[]'::jsonb) INTO accounts FROM (
 SELECT email FROM public.sports_event_referees WHERE competition_id=c UNION
 SELECT email FROM public.sports_certificate_officials WHERE competition_id=c UNION
 SELECT d.email FROM public.sports_ath_duties d JOIN public.sports_events e ON e.id=d.event_id WHERE e.competition_id=c UNION
 SELECT email FROM public.sports_esports_admins WHERE competition_id=c UNION
 SELECT email FROM public.sports_central_certificate_officials WHERE competition_id=c) x;
 SELECT CASE WHEN u.email_confirmed_at IS NULL THEN 'unconfirmed_email' WHEN EXISTS(SELECT 1 FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google') THEN 'ready' ELSE 'not_google' END INTO login_status FROM auth.users u WHERE lower(btrim(u.email))=mail ORDER BY u.id LIMIT 1;
 RETURN jsonb_build_object('events',events,'accounts',accounts,'email',mail,'login_status',coalesce(login_status,'not_signed_in'),
 'esports',(SELECT is_active FROM public.sports_esports_admins WHERE competition_id=c AND email=mail),
 'print',(SELECT is_active FROM public.sports_central_certificate_officials WHERE competition_id=c AND email=mail));
END $$;
CREATE OR REPLACE FUNCTION public.sports_officials_center_assign_v1(p_events uuid[],p_email text,p_scope text,p_duty text,p_active boolean)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid; mail text:=lower(btrim(coalesce(p_email,''))); v uuid; n int:=0; old_duty text; new_duty text; sess uuid;
BEGIN
 SELECT id INTO c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 IF c IS NULL OR auth.uid() IS NULL OR public.sports_stage3_admin(c) IS DISTINCT FROM true THEN RAISE EXCEPTION 'เฉพาะแม่แอดมินเท่านั้น' USING ERRCODE='42501'; END IF;
 IF p_active IS NULL OR length(mail)>254 OR mail !~ '^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$' OR p_scope IS NULL OR p_scope NOT IN ('results','certificate','athletics','esports','print') THEN RAISE EXCEPTION 'อีเมลหรือประเภทสิทธิ์ไม่ถูกต้อง'; END IF;
 IF p_scope IN ('esports','print') THEN
  IF coalesce(cardinality(p_events),0)<>0 OR p_duty IS NOT NULL THEN RAISE EXCEPTION 'สิทธิ์ส่วนกลางไม่ต้องเลือกรายการ'; END IF;
  IF p_scope='esports' THEN PERFORM public.sports_esports_set_admin(c,mail,p_active); ELSE PERFORM public.sports_central_cert_assign(mail,p_active); END IF;
  RETURN 1;
 END IF;
 IF p_events IS NULL OR cardinality(p_events) NOT BETWEEN 1 AND 500 OR array_position(p_events,NULL::uuid) IS NOT NULL THEN RAISE EXCEPTION 'เลือกรายการ 1–500 รายการ'; END IF;
 IF p_scope='athletics' THEN
  IF p_duty IS NULL OR p_duty NOT IN ('call','field','both') THEN RAISE EXCEPTION 'เลือกหน้าที่กรีฑา'; END IF;
 ELSIF p_duty IS NOT NULL THEN RAISE EXCEPTION 'หน้าที่กรีฑาใช้เฉพาะสิทธิ์กรีฑา'; END IF;
 -- Validate the whole selection before any mutation. A schedule-less event is not a managed athletics event.
 IF EXISTS(SELECT 1 FROM unnest(p_events) x(id) WHERE NOT EXISTS(SELECT 1 FROM public.sports_events e WHERE e.id=x.id AND e.competition_id=c)) THEN RAISE EXCEPTION 'พบรายการนอกการแข่งขัน'; END IF;
 IF p_scope='athletics' AND EXISTS(SELECT 1 FROM unnest(p_events) x(id) WHERE (SELECT count(DISTINCT r.kind) FROM public.sports_ath_rounds r JOIN public.sports_schedule_sessions s ON s.id=r.session_id AND s.event_id=r.event_id AND s.competition_id=c WHERE r.event_id=x.id)<>1) THEN RAISE EXCEPTION 'พบรายการที่ไม่มีรอบกรีฑาหรือชนิดรอบไม่สอดคล้องกัน'; END IF;
 FOR v IN SELECT DISTINCT x.id FROM unnest(p_events) x(id) ORDER BY x.id LOOP
  IF p_scope='results' THEN PERFORM public.sports_event_referee_assign(v,mail,p_active);
  ELSIF p_scope='certificate' THEN PERFORM public.sports_cert_set_official(v,mail,p_active);
  ELSE
   -- Serialize duty edits with athletics actions, and preserve any other duty.
   PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v::text),94723);
   SELECT d.duty INTO old_duty FROM public.sports_ath_duties d WHERE d.event_id=v AND d.email=mail FOR UPDATE;
   IF p_active THEN
    PERFORM public.sports_event_referee_assign(v,mail,true);
    new_duty:=CASE WHEN old_duty IS NULL OR old_duty=p_duty THEN p_duty ELSE 'both' END;
   ELSE
    new_duty:=CASE WHEN old_duty IS NULL OR p_duty='both' OR old_duty=p_duty THEN NULL WHEN old_duty='both' AND p_duty='call' THEN 'field' WHEN old_duty='both' AND p_duty='field' THEN 'call' ELSE old_duty END;
   END IF;
   IF new_duty IS DISTINCT FROM old_duty THEN
    IF new_duty IS NULL THEN DELETE FROM public.sports_ath_duties WHERE event_id=v AND email=mail;
    ELSE INSERT INTO public.sports_ath_duties(event_id,email,duty) VALUES(v,mail,new_duty) ON CONFLICT(event_id,email) DO UPDATE SET duty=excluded.duty; END IF;
    SELECT r.session_id INTO sess FROM public.sports_ath_rounds r JOIN public.sports_schedule_sessions s ON s.id=r.session_id AND s.event_id=r.event_id AND s.competition_id=c WHERE r.event_id=v ORDER BY (r.phase='final') DESC,r.session_id LIMIT 1;
    INSERT INTO public.sports_ath_audit(session_id,actor,action,detail) VALUES(sess,auth.uid(),'duty',jsonb_build_object('source','officials_center_v1','event_id',v,'email',mail,'old_duty',old_duty,'duty',new_duty,'requested',p_duty,'active',p_active));
   END IF;
  END IF;
  n:=n+1;
 END LOOP;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.sports_officials_center_v1(text),public.sports_officials_center_assign_v1(uuid[],text,text,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_officials_center_v1(text),public.sports_officials_center_assign_v1(uuid[],text,text,text,boolean) TO authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
