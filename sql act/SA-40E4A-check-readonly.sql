-- Aggregates only. No student identity in the output.
WITH m AS (
 SELECT btrim(student_id_card) AS code,count(*) AS n FROM public.student_database WHERE is_active GROUP BY 1
), p AS (
 SELECT id,btrim(student_id_card) AS code FROM public.profiles WHERE role::text='student'
), g AS (
 SELECT u.id,lower(btrim(u.email)) AS mail,split_part(lower(btrim(u.email)),'@',1) AS code
 FROM auth.users u WHERE u.email_confirmed_at IS NOT NULL AND lower(btrim(u.email)) ~ '^[0-9]{4,12}@chiangkham[.]ac[.]th$'
 AND EXISTS(SELECT FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google'
 AND lower(btrim(i.identity_data->>'email'))=lower(btrim(u.email)) AND i.identity_data->>'email_verified'='true')
)
SELECT (SELECT coalesce(sum(n),0) FROM m) AS active_students,
 (SELECT coalesce(sum(n),0) FROM m WHERE code IS NULL OR code !~ '^[0-9]{4,12}$') AS invalid_codes,
 (SELECT count(*) FROM m WHERE n>1) AS duplicate_codes,
 (SELECT count(*) FROM g JOIN m USING(code) WHERE m.n=1) AS verified_google_matches,
 (SELECT count(*) FROM p JOIN m USING(code) JOIN g USING(id,code) WHERE m.n=1) AS linked_verified,
 (SELECT count(*) FROM p JOIN m USING(code) LEFT JOIN g USING(id,code) WHERE g.id IS NULL) AS linked_to_review,
 (SELECT count(*) FROM public.sa39g_club_requests WHERE status='PENDING' AND academic_year='2569') AS pending_requests,
 (SELECT bool_and(relrowsecurity) FROM pg_class WHERE oid IN ('public.profiles'::regclass,'public.student_database'::regclass)) AS both_rls_enabled,
 (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename IN ('profiles','student_database') AND cmd IN ('INSERT','UPDATE','ALL') AND roles && ARRAY['public','anon','authenticated']::name[]) AS write_policies_to_review;
