-- Emergency only. Restores original visibility, including anonymous read access!
BEGIN;
SET LOCAL lock_timeout='3s';
LOCK TABLE public.profiles,public.student_database IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF (SELECT count(*) FROM pg_policy WHERE polrelid IN ('public.profiles'::regclass,'public.student_database'::regclass))<>1 THEN RAISE EXCEPTION 'CHECK_OTHER_POLICIES'; END IF;
END $$;
DROP POLICY sa40e4b_self ON public.profiles;
ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_database DISABLE ROW LEVEL SECURITY;
COMMIT;
