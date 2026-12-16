-- SA-35.2 future activation helper. Do NOT enable automatic provisioning until SA-38 is complete.
-- Install only after reviewing current schema / RLS and backing up. Does not create any profile at install.
BEGIN;
CREATE OR REPLACE FUNCTION public.sa35_provision_teacher_profile(p_user_id uuid,p_email text,p_teacher_id bigint)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $fn$
DECLARE v_name text; v_role text; v_email text;
BEGIN
  IF p_user_id IS NULL OR p_teacher_id IS NULL OR p_email IS NULL THEN RAISE EXCEPTION 'SA352_INVALID'; END IF;
  -- Necessary (not sufficient) defense against premature activation.
  IF EXISTS (SELECT 1 FROM unnest(ARRAY['profiles','student_database','club_activities','uniform_activities','attendance_records','volunteer_records']) AS r(tbl)
    WHERE NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relname=r.tbl AND c.relrowsecurity)) THEN
    RAISE EXCEPTION 'SA352_RLS_NOT_READY';
  END IF;
  v_email := lower(btrim(p_email));
  IF v_email !~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$' THEN RAISE EXCEPTION 'SA352_INVALID'; END IF;
  PERFORM 1 FROM auth.users u WHERE u.id=p_user_id AND lower(btrim(u.email))=v_email AND u.email_confirmed_at IS NOT NULL
    AND EXISTS(SELECT 1 FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google') FOR SHARE OF u;
  IF NOT FOUND THEN RAISE EXCEPTION 'SA352_AUTH_INVALID'; END IF;
  SELECT t.full_name INTO v_name FROM public.sa_teacher_directory_22b d JOIN public.teachers t ON t.id=d.teacher_id
    WHERE d.teacher_id=p_teacher_id AND d.directory_email=v_email FOR SHARE OF d,t;
  IF NOT FOUND OR nullif(btrim(v_name),'') IS NULL THEN RAISE EXCEPTION 'SA352_DIRECTORY_INVALID'; END IF;
  -- Never overwrite a role; concurrent first logins are idempotent.
  INSERT INTO public.profiles(id,full_name,role) VALUES(p_user_id,v_name,'teacher') ON CONFLICT(id) DO NOTHING;
  IF FOUND THEN RETURN 'CREATED'; END IF;
  SELECT role INTO v_role FROM public.profiles WHERE id=p_user_id;
  IF v_role='teacher' THEN RETURN 'EXISTING_TEACHER'; END IF;
  RAISE EXCEPTION 'SA352_EXISTING_ROLE';
END;
$fn$;
REVOKE ALL ON FUNCTION public.sa35_provision_teacher_profile(uuid,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa35_provision_teacher_profile(uuid,text,bigint) TO service_role;
COMMIT;
SELECT 'SA352_FUNCTION_INSTALLED_NO_PROFILES_CREATED' AS status;
