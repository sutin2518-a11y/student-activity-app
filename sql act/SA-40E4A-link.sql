BEGIN;
SET LOCAL lock_timeout='5s';
-- No bulk update. Called only through the server after Supabase token verification.
CREATE OR REPLACE FUNCTION public.sa40e4a_link(p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
 mail text; code text; s public.student_database%ROWTYPE; old_profile public.profiles%ROWTYPE;
 outcome text:='EXISTING';
BEGIN
 SELECT lower(btrim(u.email)) INTO mail FROM auth.users u
 WHERE u.id=p_actor AND u.email_confirmed_at IS NOT NULL
 AND EXISTS (SELECT FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google'
   AND lower(btrim(i.identity_data->>'email'))=lower(btrim(u.email))
   AND i.identity_data->>'email_verified'='true') FOR SHARE OF u;
 IF mail IS NULL OR mail !~ '^[0-9]{4,12}@chiangkham[.]ac[.]th$' THEN RAISE EXCEPTION 'SA4A_ACCOUNT'; END IF;
 code:=split_part(mail,'@',1);
 IF EXISTS(SELECT FROM public.sa_teacher_directory_22b d WHERE lower(btrim(d.directory_email))=mail) THEN RAISE EXCEPTION 'SA4A_ROLE'; END IF;
 -- Existing rows are read-only if already linked. Serialize concurrent automatic links for this student code.
 PERFORM pg_advisory_xact_lock(hashtextextended('SA4A:'||code,0));
 SELECT * INTO old_profile FROM public.profiles WHERE id=p_actor FOR UPDATE;
 IF FOUND THEN
  IF old_profile.role::text IS DISTINCT FROM 'student' THEN RAISE EXCEPTION 'SA4A_ROLE'; END IF;
  IF nullif(btrim(old_profile.student_id_card),'') IS NOT NULL AND btrim(old_profile.student_id_card)<>code THEN RAISE EXCEPTION 'SA4A_CONFLICT'; END IF;
 END IF;
 BEGIN
  SELECT * INTO STRICT s FROM public.student_database m
  WHERE m.is_active AND btrim(m.student_id_card)=code FOR SHARE;
 EXCEPTION WHEN no_data_found OR too_many_rows THEN RAISE EXCEPTION 'SA4A_MASTER';
 END;
 IF nullif(btrim(s.full_name),'') IS NULL OR nullif(btrim(s.grade_level),'') IS NULL OR nullif(btrim(s.classroom),'') IS NULL THEN RAISE EXCEPTION 'SA4A_MASTER'; END IF;
 IF EXISTS(SELECT FROM public.profiles p WHERE p.id<>p_actor AND btrim(p.student_id_card)=code) THEN RAISE EXCEPTION 'SA4A_CONFLICT'; END IF;
 IF old_profile.id IS NULL THEN
  INSERT INTO public.profiles(id,role,student_id_card,full_name,grade_level,classroom,no,gender)
  VALUES(p_actor,'student',code,s.full_name,s.grade_level,s.classroom,s.no,s.gender);
  outcome:='CREATED';
 ELSIF nullif(btrim(old_profile.student_id_card),'') IS NULL THEN
  UPDATE public.profiles SET student_id_card=code,full_name=s.full_name,grade_level=s.grade_level,
   classroom=s.classroom,no=s.no,gender=s.gender WHERE id=p_actor AND role::text='student';
  outcome:='LINKED';
 END IF;
 RETURN jsonb_build_object('status',outcome,'code',code,'name',s.full_name,'grade',s.grade_level,'room',s.classroom,'number',s.no);
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'SA4A_CONFLICT';
END $fn$;
REVOKE ALL ON FUNCTION public.sa40e4a_link(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa40e4a_link(uuid) TO service_role;
COMMIT;
SELECT 'READY_SA40E4A_LINK' AS status;
