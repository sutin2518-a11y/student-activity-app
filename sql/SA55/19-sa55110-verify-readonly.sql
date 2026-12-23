-- SA55.10.10: read-only verification, never modifies data
SELECT 'audience_type' AS item, EXISTS(
 SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='sa_rotc_activities' AND column_name='audience_type'
) AS ok
UNION ALL SELECT 'audience_company', EXISTS(
 SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='sa_rotc_activities' AND column_name='audience_company')
UNION ALL SELECT 'audience_platoon', EXISTS(
 SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='sa_rotc_activities' AND column_name='audience_platoon')
UNION ALL SELECT 'audience_squad', EXISTS(
 SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='sa_rotc_activities' AND column_name='audience_squad')
UNION ALL SELECT 'audience_student_codes', EXISTS(
 SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='sa_rotc_activities' AND column_name='audience_student_codes')
UNION ALL SELECT 'eligibility_rpc', to_regprocedure('public.sa_rotc_activity_is_eligible(public.sa_rotc_activities,public.sa_rotc_students)') IS NOT NULL
UNION ALL SELECT 'signup_rpc', to_regprocedure('public.sa_rotc_signup(text,text,uuid)') IS NOT NULL
UNION ALL SELECT 'update_rpc', to_regprocedure('public.sa_rotc_update_published_activity(text,uuid,jsonb)') IS NOT NULL
UNION ALL SELECT 'audit_table', to_regclass('public.sa_rotc_activity_change_audit') IS NOT NULL;

-- Legacy scoped announcements should remain company-only after migration.
SELECT audience_type,COALESCE(audience_company,'-') AS audience_company,
       COUNT(*) AS activities
FROM public.sa_rotc_activities
GROUP BY audience_type,audience_company
ORDER BY audience_type,audience_company;

-- Both signup and published-activity editor must remain inaccessible to clients directly.
SELECT
  has_function_privilege('anon','public.sa_rotc_signup(text,text,uuid)','EXECUTE') AS anon_can_signup_directly,
  has_function_privilege('authenticated','public.sa_rotc_signup(text,text,uuid)','EXECUTE') AS user_can_signup_directly,
  has_function_privilege('authenticated','public.sa_rotc_update_published_activity(text,uuid,jsonb)','EXECUTE') AS user_can_edit_directly;
-- Expected last 3 columns: false, false, false.
