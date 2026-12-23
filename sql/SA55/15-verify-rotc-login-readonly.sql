-- SA55.10.4: READ ONLY. Run in Supabase SQL Editor if login still fails.
-- No changes to data, roles, RLS, or permission grants.
SELECT
  to_regclass('public.sa_rotc_config') IS NOT NULL AS config_table_exists,
  to_regclass('public.sa_rotc_instructors') IS NOT NULL AS instructor_table_exists,
  (SELECT count(*)=4 FROM information_schema.columns
   WHERE table_schema='public' AND table_name='sa_rotc_instructors'
     AND column_name IN ('email','name','company','is_active')) AS instructor_login_columns_ready,
  (SELECT count(*)=2 FROM information_schema.columns
   WHERE table_schema='public' AND table_name='sa_rotc_instructors'
     AND column_name IN ('training_years','can_view_all_evaluations')) AS sa5510_evaluation_columns_ready,
  to_regprocedure('public.sa_rotc_term_progress(text,text[])') IS NOT NULL AS evaluation_rpc_exists;

-- The main admin identity must map to a server-side profiles.role='admin'.
-- This query is only for a Supabase SQL Editor administrator.
SELECT lower(u.email) AS google_email, p.role AS profile_role,
       (p.role='admin') AS has_admin_role
FROM auth.users u
LEFT JOIN public.profiles p ON p.id=u.id
WHERE lower(u.email)='sutin@chiangkham.ac.th';
