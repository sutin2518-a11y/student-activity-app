-- Preview only. State VERIFY is NOT authorization to delete or reset an account.
-- Returns counts only. No changes, no account identifiers and no personal records.
WITH review AS (
 SELECT r->>'code' AS code FROM jsonb_array_elements(public.sa40c_accounts(
 (SELECT id FROM public.profiles WHERE role::text='admin' LIMIT 1))) r WHERE r->>'state'='VERIFY'
), targets AS (
 SELECT r.code,u.id, p.role::text AS role,p.student_id_card AS card,p.id IS NOT NULL AS has_profile,
 EXISTS(SELECT FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google') AS google,
 EXISTS(SELECT FROM auth.identities i WHERE i.user_id=u.id AND i.provider='email') AS email_login,
 EXISTS(SELECT FROM auth.identities i WHERE i.user_id=u.id AND i.provider NOT IN ('email','google')) AS other_login,
 EXISTS(SELECT FROM public.profiles q WHERE btrim(q.student_id_card)=r.code AND q.id<>u.id) AS conflict
 FROM review r JOIN auth.users u ON lower(btrim(u.email))=r.code||'@chiangkham.ac.th'
 LEFT JOIN public.profiles p ON p.id=u.id
), metrics AS (
 SELECT '01_accounts' section, count(*) AS candidates,
 count(*) FILTER(WHERE has_profile) AS profiles,
 count(*) FILTER(WHERE google) AS google_identity,
 count(*) FILTER(WHERE email_login AND NOT google AND NOT other_login) AS email_only,
 count(*) FILTER(WHERE other_login OR conflict OR (has_profile AND (role IS DISTINCT FROM 'student' OR btrim(card) IS DISTINCT FROM code))) AS conflicts
 FROM targets
), counts AS (
 SELECT section,m.key AS item,m.value AS result FROM metrics CROSS JOIN LATERAL jsonb_each_text(to_jsonb(metrics)-'section') m
 UNION ALL SELECT '02_activity','volunteer_records',count(*)::text FROM public.volunteer_records v WHERE v.student_id::text IN (SELECT id::text FROM targets)
 UNION ALL SELECT '02_activity','club_requests',count(*)::text FROM public.sa39g_club_requests q WHERE q.requester IN (SELECT id FROM targets) OR q.student_code IN (SELECT code FROM targets)
 UNION ALL SELECT '02_activity','club_roster_keep',count(*)::text FROM public.club_activities c WHERE btrim(c.student_id::text) IN (SELECT code FROM targets)
 UNION ALL SELECT '02_activity','club_assignment_audit_keep',count(*)::text FROM public.sa39g_club_assignment_audit a WHERE a.student_code IN (SELECT code FROM targets)
 UNION ALL SELECT '02_activity','account_log_keep',count(*)::text FROM public.sa40c_link_events e WHERE e.subject_id IN (SELECT id FROM targets)
 UNION ALL SELECT '03_references',conrelid::regclass::text||' -> '||confrelid::regclass::text,
 CASE confdeltype WHEN 'c' THEN 'CASCADE' WHEN 'n' THEN 'SET NULL' WHEN 'r' THEN 'RESTRICT' WHEN 'd' THEN 'SET DEFAULT' ELSE 'NO ACTION' END
 FROM pg_constraint WHERE contype='f' AND confrelid IN ('public.profiles'::regclass,'auth.users'::regclass)
 AND connamespace NOT IN ('auth'::regnamespace,'pg_catalog'::regnamespace)
)
SELECT * FROM counts ORDER BY 1,2;
