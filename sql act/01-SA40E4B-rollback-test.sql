BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
LOCK TABLE public.profiles,public.student_database IN ACCESS EXCLUSIVE MODE;
DO $guard$
BEGIN
 IF EXISTS(SELECT FROM pg_class WHERE oid IN ('public.profiles'::regclass,'public.student_database'::regclass) AND (relrowsecurity OR relforcerowsecurity OR relkind<>'r'))
 OR EXISTS(SELECT FROM pg_policy WHERE polrelid IN ('public.profiles'::regclass,'public.student_database'::regclass))
 THEN RAISE EXCEPTION 'SA4B_UNEXPECTED_RLS_STATE'; END IF;
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='service_role' AND rolbypassrls)
 OR EXISTS(SELECT FROM pg_roles WHERE rolname IN ('anon','authenticated') AND (rolbypassrls OR rolsuper OR oid IN (SELECT relowner FROM pg_class WHERE oid IN ('public.profiles'::regclass,'public.student_database'::regclass))))
 OR NOT has_table_privilege('service_role','public.profiles','SELECT')
 OR NOT has_table_privilege('service_role','public.student_database','SELECT')
 OR NOT has_table_privilege('authenticated','public.profiles','SELECT')
 THEN RAISE EXCEPTION 'SA4B_CHECK_ROLES'; END IF;
 IF EXISTS(SELECT FROM unnest(ARRAY['anon','authenticated']) r CROSS JOIN unnest(ARRAY['public.profiles','public.student_database']) t WHERE has_table_privilege(r,t,'TRUNCATE,DELETE') OR has_any_column_privilege(r,t,'INSERT,UPDATE')) THEN RAISE EXCEPTION 'SA4B_WRITE_GRANT'; END IF;
END $guard$;
ALTER TABLE public.student_database ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY sa40e4b_self ON public.profiles FOR SELECT TO authenticated USING (id=(SELECT auth.uid()));
-- No table grants changed. No client policy on the student master.
DO $check$
BEGIN
 IF NOT (SELECT bool_and(relrowsecurity) FROM pg_class WHERE oid IN ('public.profiles'::regclass,'public.student_database'::regclass)) THEN RAISE EXCEPTION 'SA4B_RLS_FAILED'; END IF;
END $check$;
-- Role checks use a temporary, non-persistent JWT context. No student fields returned.
DO $ctx$ BEGIN PERFORM set_config('request.jwt.claim.sub',coalesce((SELECT id::text FROM public.profiles WHERE role='student' LIMIT 1),'00000000-0000-0000-0000-000000000000'),true); END $ctx$;
SET LOCAL ROLE authenticated;
DO $self$
BEGIN
 IF (SELECT count(*) FROM public.profiles)<>1 OR EXISTS(SELECT FROM public.profiles WHERE id IS DISTINCT FROM auth.uid()) THEN RAISE EXCEPTION 'SA4B_SELF_FAILED'; END IF;
END $self$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $anon$
BEGIN
 IF EXISTS(SELECT FROM public.profiles) THEN RAISE EXCEPTION 'SA4B_ANON_FAILED'; END IF;
END $anon$;
RESET ROLE;
SET LOCAL ROLE service_role;
DO $service$
BEGIN
 IF NOT EXISTS(SELECT FROM public.profiles) OR NOT EXISTS(SELECT FROM public.student_database) THEN RAISE EXCEPTION 'SA4B_SERVICE_FAILED'; END IF;
END $service$;
RESET ROLE;
ROLLBACK;
SELECT 'SA40E4B_TEST_ROLLED_BACK' AS result, NOT bool_or(relrowsecurity) AS restored FROM pg_class WHERE oid IN ('public.profiles'::regclass,'public.student_database'::regclass);
