BEGIN;
CREATE OR REPLACE FUNCTION public.sa40e3ab_import_rules(p_rows jsonb,p_actor uuid,p_email text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r jsonb; c public.sa_club_order_registry_24b%ROWTYPE; n integer:=0; skipped integer:=0;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM auth.users u JOIN public.profiles p ON p.id=u.id WHERE u.id=p_actor AND lower(u.email)=lower(p_email) AND u.email_confirmed_at IS NOT NULL AND p.role='admin') THEN RAISE EXCEPTION 'SA40E3AB_ACTOR'; END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(p_rows) ORDER BY (value->>'order_no')::integer LOOP
  SELECT * INTO c FROM public.sa_club_order_registry_24b WHERE academic_year='2569' AND order_no=(r->>'order_no')::integer FOR UPDATE;
  IF NOT FOUND OR c.title IS DISTINCT FROM r->>'title' OR NOT c.is_active OR NOT c.transcription_reviewed OR EXISTS(SELECT 1 FROM public.sa40e2_club_rules WHERE academic_year='2569' AND order_no=c.order_no) THEN skipped:=skipped+1; CONTINUE; END IF;
  PERFORM public.sa40e2_save_rule(c.order_no,c.title,0,r->>'condition',(r->>'capacity')::integer,coalesce(r->>'reason',''),true,false,p_actor,p_email);
  n:=n+1;
 END LOOP;
 RETURN jsonb_build_object('inserted',n,'skipped',skipped);
END; $$;
-- Resolve teacher by unique verified school account and confirmed active adviser assignment.
CREATE OR REPLACE FUNCTION public.sa40e3ab_teacher_orders(p_actor uuid,p_email text) RETURNS TABLE(order_no integer,title text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 WITH identity AS (
 SELECT d.teacher_id FROM public.sa_teacher_directory_22b d JOIN public.teachers t ON t.id::text=d.teacher_id::text
 WHERE lower(btrim(d.directory_email))=lower(btrim(p_email))
 AND (SELECT count(*) FROM public.sa_teacher_directory_22b x WHERE lower(btrim(x.directory_email))=lower(btrim(p_email)))=1
 AND (SELECT count(*) FROM public.sa_teacher_directory_22b x WHERE x.teacher_id=d.teacher_id)=1
 AND EXISTS(SELECT 1 FROM auth.users u WHERE u.id=p_actor AND lower(u.email)=lower(p_email) AND u.email_confirmed_at IS NOT NULL)
 AND EXISTS(SELECT 1 FROM auth.identities i WHERE i.user_id=p_actor AND i.provider='google')
 AND NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=p_actor AND p.role NOT IN ('teacher','admin'))
 AND lower(p_email) ~ '^[a-z0-9._%+\-]+@chiangkham\.ac\.th$'
 AND (SELECT count(DISTINCT btrim(academic_year)) FROM public.system_settings)=1
 AND EXISTS(SELECT 1 FROM public.system_settings WHERE btrim(academic_year)='2569')
 ) SELECT DISTINCT c.order_no,c.title FROM public.sa_club_order_registry_24b c JOIN public.sa_club_adviser_registry_24b a ON a.academic_year=c.academic_year AND a.order_no=c.order_no JOIN identity i ON i.teacher_id::text=a.candidate_master_teacher_id::text WHERE c.academic_year='2569' AND c.is_active AND c.transcription_reviewed AND a.is_active AND a.approved AND a.review_status='ADMIN_CONFIRMED';
$$;
CREATE OR REPLACE FUNCTION public.sa40e3ab_teacher_save(p_actor uuid,p_email text,p_order integer,p_title text,p_revision integer,p_condition text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.sa_club_order_registry_24b%ROWTYPE; oldrow public.sa40e2_club_rules%ROWTYPE; newrow public.sa40e2_club_rules%ROWTYPE;
BEGIN
 SELECT * INTO c FROM public.sa_club_order_registry_24b WHERE academic_year='2569' AND order_no=p_order FOR UPDATE;
 IF NOT FOUND OR c.title IS DISTINCT FROM p_title OR NOT EXISTS(SELECT 1 FROM public.sa40e3ab_teacher_orders(p_actor,p_email) a WHERE a.order_no=p_order AND a.title=p_title) THEN RAISE EXCEPTION 'SA40E3AB_SCOPE'; END IF;
 SELECT * INTO oldrow FROM public.sa40e2_club_rules WHERE academic_year='2569' AND order_no=p_order FOR UPDATE;
 IF coalesce(oldrow.revision,0) IS DISTINCT FROM p_revision THEN RAISE EXCEPTION 'SA40E3AB_STALE'; END IF;
 IF oldrow.revision IS NOT NULL AND oldrow.registry_title IS DISTINCT FROM p_title THEN RAISE EXCEPTION 'SA40E3AB_STALE'; END IF;
 INSERT INTO public.sa40e2_club_rules(academic_year,order_no,registry_title,condition_text,confirmed,open_for_admission,revision,updated_by) VALUES('2569',p_order,p_title,btrim(p_condition),true,false,p_revision+1,p_actor)
 ON CONFLICT(academic_year,order_no) DO UPDATE SET condition_text=excluded.condition_text,confirmed=true,revision=excluded.revision,updated_by=excluded.updated_by,updated_at=now() RETURNING * INTO newrow;
 INSERT INTO public.sa40e2_club_rules_audit(academic_year,order_no,actor,actor_email,before_data,after_data) VALUES('2569',p_order,p_actor,p_email,CASE WHEN oldrow.revision IS NULL THEN NULL ELSE to_jsonb(oldrow) END,to_jsonb(newrow));
 RETURN to_jsonb(newrow);
END; $$;
REVOKE ALL ON FUNCTION public.sa40e3ab_import_rules(jsonb,uuid,text),public.sa40e3ab_teacher_orders(uuid,text),public.sa40e3ab_teacher_save(uuid,text,integer,text,integer,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa40e3ab_import_rules(jsonb,uuid,text),public.sa40e3ab_teacher_orders(uuid,text),public.sa40e3ab_teacher_save(uuid,text,integer,text,integer,text) TO service_role;
COMMIT;
SELECT 'READY_SA40E3AB' AS status;
