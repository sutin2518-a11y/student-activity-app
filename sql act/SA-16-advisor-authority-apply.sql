-- SA Phase 2.3B.1: protect the two authoritative assignment inputs.
-- No record mutation. Execute in student-activity-app only.
BEGIN;
DO $$ BEGIN
 IF to_regclass('public.classroom_advisors') IS NULL OR to_regclass('public.system_settings') IS NULL OR to_regclass('public.profiles') IS NULL
 OR to_regprocedure('public.sa_advisor_crud_22c(text,bigint,text,text,text,text,text,jsonb,uuid)') IS NULL
 OR to_regprocedure('public.sa_advisor_my_class_23a()') IS NULL THEN
  RAISE EXCEPTION 'SA23B_PREREQUISITES: install SA-12 and SA-13 first';
 END IF;
 IF (SELECT count(*) FROM public.system_settings WHERE id=1 AND academic_year ~ '^25[0-9]{2}$')<>1 THEN
  RAISE EXCEPTION 'SA23B_SETTINGS';
 END IF;
END $$;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.classroom_advisors, public.system_settings FROM PUBLIC, anon, authenticated;
-- Removing profiles may cascade into classroom_advisors / volunteer_records.
REVOKE DELETE, TRUNCATE ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
DO $$
DECLARE r text; t text; p text;
BEGIN
 FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
  FOREACH t IN ARRAY ARRAY['public.classroom_advisors','public.system_settings'] LOOP
   FOREACH p IN ARRAY ARRAY['INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] LOOP
    IF has_table_privilege(r,t,p) THEN RAISE EXCEPTION 'SA23B_REMAINING_GRANT % % %',r,t,p; END IF;
   END LOOP;
   IF has_any_column_privilege(r,t,'INSERT') OR has_any_column_privilege(r,t,'UPDATE') OR has_any_column_privilege(r,t,'REFERENCES') THEN
    RAISE EXCEPTION 'SA23B_REMAINING_COLUMN_GRANT % %',r,t;
   END IF;
  END LOOP;
  IF has_table_privilege(r,'public.profiles','DELETE') OR has_table_privilege(r,'public.profiles','TRUNCATE') THEN RAISE EXCEPTION 'SA23B_PROFILE_GRANT %',r; END IF;
 END LOOP;
 IF NOT has_table_privilege('service_role','public.classroom_advisors','SELECT') OR NOT has_table_privilege('service_role','public.system_settings','SELECT') OR NOT has_table_privilege('service_role','public.system_settings','UPDATE') OR NOT has_function_privilege('service_role','public.sa_advisor_crud_22c(text,bigint,text,text,text,text,text,jsonb,uuid)','EXECUTE') THEN
  RAISE EXCEPTION 'SA23B_ADMIN_ACCESS';
 END IF;
 IF has_function_privilege('anon','public.sa_advisor_crud_22c(text,bigint,text,text,text,text,text,jsonb,uuid)','EXECUTE') OR has_function_privilege('authenticated','public.sa_advisor_crud_22c(text,bigint,text,text,text,text,text,jsonb,uuid)','EXECUTE') THEN
  RAISE EXCEPTION 'SA23B_UNSAFE_CRUD_GRANT';
 END IF;
END $$;
SELECT 'READY_SA_ADVISOR_AUTHORITY_23B1' AS status,
 (SELECT count(*) FROM public.classroom_advisors a JOIN public.system_settings s ON s.id=1 AND a.academic_year=s.academic_year) AS positions,
 (SELECT count(DISTINCT (a.grade_level,a.classroom)) FROM public.classroom_advisors a JOIN public.system_settings s ON s.id=1 AND a.academic_year=s.academic_year) AS rooms;
COMMIT;
NOTIFY pgrst, 'reload schema';
