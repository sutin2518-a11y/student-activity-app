-- Read-only. Returns aggregate counts and permissions, no student identifiers.
WITH access_check AS (
SELECT c.relname::text AS item, c.relrowsecurity AS rls_enabled,
 (SELECT count(*) FROM pg_policy WHERE polrelid=c.oid) AS policies,
 (SELECT string_agg(r.rolname::text||'='||coalesce(nullif(concat_ws(',',
 CASE WHEN has_any_column_privilege(r.oid,c.oid,'SELECT') THEN 'SELECT' END,
 CASE WHEN has_any_column_privilege(r.oid,c.oid,'INSERT') THEN 'INSERT' END,
 CASE WHEN has_any_column_privilege(r.oid,c.oid,'UPDATE') THEN 'UPDATE' END,
 CASE WHEN has_table_privilege(r.oid,c.oid,'DELETE') THEN 'DELETE' END,
 CASE WHEN has_table_privilege(r.oid,c.oid,'TRUNCATE') THEN 'TRUNCATE' END
 ),''),'none'),' | ' ORDER BY r.rolname) FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role')) AS grants
FROM pg_class c WHERE c.oid IN ('public.profiles'::regclass,'public.student_database'::regclass)
), linked AS (
SELECT p.id, btrim(p.student_id_card) AS code FROM public.profiles p WHERE p.role::text='student'
AND EXISTS(SELECT FROM public.student_database s WHERE s.is_active AND btrim(s.student_id_card)=btrim(p.student_id_card))
), reasons AS (
SELECT CASE
 WHEN u.id IS NULL THEN 'NO_AUTH_USER'
 WHEN lower(btrim(u.email)) IS DISTINCT FROM l.code||'@chiangkham.ac.th' THEN 'EMAIL_CODE_MISMATCH'
 WHEN u.email_confirmed_at IS NULL THEN 'EMAIL_UNCONFIRMED'
 WHEN NOT EXISTS(SELECT FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google') THEN 'NO_GOOGLE_IDENTITY'
 WHEN NOT EXISTS(SELECT FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google' AND lower(btrim(i.identity_data->>'email'))=lower(btrim(u.email)) AND i.identity_data->>'email_verified'='true') THEN 'GOOGLE_EMAIL_NOT_VERIFIED_OR_MISMATCH'
 ELSE 'VERIFIED' END AS reason FROM linked l LEFT JOIN auth.users u ON u.id=l.id
), candidates AS (
 SELECT u.id,lower(btrim(u.email)) AS mail,split_part(lower(btrim(u.email)),'@',1) AS code
 FROM auth.users u WHERE u.email_confirmed_at IS NOT NULL AND lower(btrim(u.email)) ~ '^[0-9]{4,12}@chiangkham[.]ac[.]th$'
 AND EXISTS(SELECT FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google' AND lower(btrim(i.identity_data->>'email'))=lower(btrim(u.email)) AND i.identity_data->>'email_verified'='true')
), groups AS (
 SELECT CASE
 WHEN EXISTS(SELECT FROM public.sa_teacher_directory_22b t WHERE lower(btrim(t.directory_email))=g.mail) THEN 'TEACHER_DIRECTORY'
 WHEN p.id IS NOT NULL AND p.role::text IS DISTINCT FROM 'student' THEN 'OTHER_ROLE'
 WHEN EXISTS(SELECT FROM public.profiles q WHERE q.id<>g.id AND btrim(q.student_id_card)=g.code) THEN 'CODE_ALREADY_TAKEN'
 WHEN p.id IS NULL THEN 'NEW_PROFILE'
 WHEN nullif(btrim(p.student_id_card),'') IS NULL THEN 'BLANK_LINK'
 WHEN btrim(p.student_id_card)=g.code THEN 'ALREADY_LINKED'
 ELSE 'CONFLICT' END AS reason
 FROM candidates g LEFT JOIN public.profiles p ON p.id=g.id
 WHERE (SELECT count(*) FROM public.student_database s WHERE s.is_active AND btrim(s.student_id_card)=g.code)=1
)
SELECT '1_TABLE' AS section,item,rls_enabled,policies,grants,NULL::bigint AS total FROM access_check
UNION ALL SELECT '2_EXISTING',reason,NULL,NULL,NULL,count(*) FROM reasons GROUP BY reason
UNION ALL SELECT '3_GOOGLE',reason,NULL,NULL,NULL,count(*) FROM groups GROUP BY reason
ORDER BY 1,2;
