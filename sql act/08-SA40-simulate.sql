-- SA40 08 | Read-only projection. Run all. No writes, no Auth calls.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='60s';
SET LOCAL lock_timeout='3s';
DO $check$
DECLARE f record; dashboard jsonb; hit boolean;
BEGIN
 dashboard:=public.sa40c_accounts((SELECT id FROM public.profiles WHERE role::text='admin' LIMIT 1));
 IF (SELECT count(*) FROM sa40_reset8.targets)<>8 OR EXISTS (
 SELECT FROM sa40_reset8.targets t WHERE
 (SELECT count(*) FROM jsonb_array_elements(dashboard) a WHERE a->>'code'=t.code AND a->>'state'='VERIFY')<>1
 OR NOT EXISTS(SELECT FROM auth.users u WHERE u.id=t.id AND lower(btrim(u.email))=t.code||'@chiangkham.ac.th'
 AND nullif(to_jsonb(u)->>'deleted_at','') IS NULL AND coalesce(to_jsonb(u)->>'email_change','')=''
 AND coalesce(to_jsonb(u)->>'phone','')='')
 OR (SELECT count(*) FROM auth.identities i WHERE i.user_id=t.id)<>1
 OR NOT EXISTS(SELECT FROM auth.identities i WHERE i.user_id=t.id AND i.provider='email'
 AND lower(btrim(coalesce(i.identity_data->>'email',t.code||'@chiangkham.ac.th')))=t.code||'@chiangkham.ac.th')
 OR EXISTS(SELECT FROM public.profiles p WHERE (p.id=t.id OR btrim(p.student_id_card)=t.code)
 AND (p.id<>t.id OR p.role::text IS DISTINCT FROM 'student' OR btrim(p.student_id_card) IS DISTINCT FROM t.code))
 OR EXISTS(SELECT FROM public.sa39g_club_requests q WHERE q.requester=t.id OR q.student_code=t.code)
 OR EXISTS(SELECT FROM public.sa40c_link_events e WHERE t.id IN(e.actor,e.subject_id))
 ) THEN RAISE EXCEPTION 'STOP_ACCOUNT_CHANGED'; END IF;
 IF (SELECT count(*) FROM sa40_reset8.saved_links l JOIN sa40_reset8.saved_volunteer v ON v.id=l.volunteer_record_id
 JOIN sa40_reset8.targets t ON t.id::text=v.student_id::text JOIN public.student_database s ON s.id=l.student_master_id AND btrim(s.student_id_card)=t.code AND s.is_active)<>2
 THEN RAISE EXCEPTION 'STOP_MASTER_LINK'; END IF;
 IF (SELECT count(*) FROM sa40_reset8.saved_profiles)<>5 OR EXISTS (
 WITH live AS (SELECT to_jsonb(p) j FROM public.profiles p JOIN sa40_reset8.targets t ON p.id=t.id),
 saved AS (SELECT to_jsonb(x) j FROM sa40_reset8.saved_profiles x)
 (TABLE live EXCEPT ALL TABLE saved) UNION ALL (TABLE saved EXCEPT ALL TABLE live))
 THEN RAISE EXCEPTION 'STOP_CHANGED_saved_profiles'; END IF;
 IF (SELECT count(*) FROM sa40_reset8.saved_volunteer)<>2 OR EXISTS (
 WITH live AS (SELECT to_jsonb(v) j FROM public.volunteer_records v JOIN sa40_reset8.targets t ON v.student_id::text=t.id::text),
 saved AS (SELECT to_jsonb(x) j FROM sa40_reset8.saved_volunteer x)
 (TABLE live EXCEPT ALL TABLE saved) UNION ALL (TABLE saved EXCEPT ALL TABLE live))
 THEN RAISE EXCEPTION 'STOP_CHANGED_saved_volunteer'; END IF;
 IF (SELECT count(*) FROM sa40_reset8.saved_links)<>2 OR EXISTS (
 WITH live AS (SELECT to_jsonb(l) j FROM public.sa_volunteer_student_links_24b1 l JOIN sa40_reset8.saved_volunteer v ON v.id=l.volunteer_record_id),
 saved AS (SELECT to_jsonb(x) j FROM sa40_reset8.saved_links x)
 (TABLE live EXCEPT ALL TABLE saved) UNION ALL (TABLE saved EXCEPT ALL TABLE live))
 THEN RAISE EXCEPTION 'STOP_CHANGED_saved_links'; END IF;
 IF (SELECT count(*) FROM sa40_reset8.saved_enrollments)<>4 OR EXISTS (
 WITH live AS (SELECT to_jsonb(e) j FROM public.enrollments e JOIN sa40_reset8.targets t ON e.student_id=t.id),
 saved AS (SELECT to_jsonb(x) j FROM sa40_reset8.saved_enrollments x)
 (TABLE live EXCEPT ALL TABLE saved) UNION ALL (TABLE saved EXCEPT ALL TABLE live))
 THEN RAISE EXCEPTION 'STOP_CHANGED_saved_enrollments'; END IF;
 IF (SELECT count(*) FROM sa40_reset8.saved_clubs)<>8 OR EXISTS (
 WITH live AS (SELECT to_jsonb(c) j FROM public.club_activities c JOIN sa40_reset8.targets t ON btrim(c.student_id::text)=t.code),
 saved AS (SELECT to_jsonb(x) j FROM sa40_reset8.saved_clubs x)
 (TABLE live EXCEPT ALL TABLE saved) UNION ALL (TABLE saved EXCEPT ALL TABLE live))
 THEN RAISE EXCEPTION 'STOP_CHANGED_saved_clubs'; END IF;
 IF (SELECT count(*) FROM sa40_reset8.storage_manifest)<>10 OR EXISTS (
 WITH live AS (SELECT to_jsonb((SELECT r FROM (SELECT o.id,o.bucket_id,o.name,o.metadata,o.updated_at,t.id AS account_id) r)) j FROM storage.objects o JOIN sa40_reset8.targets t ON t.id::text IN (to_jsonb(o)->>'owner_id',to_jsonb(o)->>'owner')),
 saved AS (SELECT to_jsonb(x) j FROM sa40_reset8.storage_manifest x)
 (TABLE live EXCEPT ALL TABLE saved) UNION ALL (TABLE saved EXCEPT ALL TABLE live))
 THEN RAISE EXCEPTION 'STOP_CHANGED_storage_manifest'; END IF;
 -- Check for other child rows, including cascade paths below enrollment and volunteer links.
 FOR f IN SELECT k.conrelid child,k.confrelid parent,a.attname col,b.attname pcol,cardinality(k.conkey) width
 FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace ns ON ns.oid=c.relnamespace
 JOIN pg_attribute a ON a.attrelid=k.conrelid AND a.attnum=k.conkey[1]
 JOIN pg_attribute b ON b.attrelid=k.confrelid AND b.attnum=k.confkey[1]
 WHERE k.contype='f' AND k.confrelid IN ('auth.users'::regclass,'public.profiles'::regclass,'public.volunteer_records'::regclass,
 'public.enrollments'::regclass,'public.sa_volunteer_student_links_24b1'::regclass)
 AND ns.nspname NOT IN ('auth','pg_catalog')
 LOOP
 IF f.width<>1 THEN RAISE EXCEPTION 'STOP_COMPOSITE_FK'; END IF;
 IF f.pcol='id' AND (
 (f.child='public.profiles'::regclass AND f.col='id' AND f.parent='auth.users'::regclass)
 OR (f.child='public.enrollments'::regclass AND f.col='student_id' AND f.parent='auth.users'::regclass)
 OR (f.child='public.volunteer_records'::regclass AND f.col='student_id' AND f.parent='public.profiles'::regclass)
 OR (f.child='public.sa_volunteer_student_links_24b1'::regclass AND f.col='volunteer_record_id' AND f.parent='public.volunteer_records'::regclass)
 ) THEN CONTINUE; END IF;
 IF f.parent='auth.users'::regclass AND f.pcol<>'id' THEN RAISE EXCEPTION 'STOP_AUTH_KEY'; END IF;
 EXECUTE format('SELECT EXISTS(SELECT FROM %s c JOIN sa40_reset8.%I p ON c.%I=p.%I)', f.child::regclass,
 CASE f.parent WHEN 'auth.users'::regclass THEN 'targets' WHEN 'public.profiles'::regclass THEN 'saved_profiles'
 WHEN 'public.volunteer_records'::regclass THEN 'saved_volunteer' WHEN 'public.enrollments'::regclass THEN 'saved_enrollments'
 ELSE 'saved_links' END,f.col,f.pcol) INTO hit;
 IF hit THEN RAISE EXCEPTION 'STOP_OTHER_REFERENCE %.%',f.child::regclass,f.col; END IF;
 END LOOP;

 IF EXISTS(SELECT FROM pg_trigger WHERE NOT tgisinternal AND tgenabled IN ('O','A') AND (tgtype & 8)<>0
 AND tgrelid IN ('public.profiles'::regclass,'public.volunteer_records'::regclass,'public.enrollments'::regclass,
 'public.sa_volunteer_student_links_24b1'::regclass)) THEN RAISE EXCEPTION 'STOP_TRIGGER'; END IF;
END $check$;

-- Compare current dashboard with 3 hypothetical changes. New Google IDs are synthetic.
WITH scenarios(step) AS (VALUES (0),(1),(2),(3)),
baseline AS (SELECT a->>'code' code,a->>'state' state FROM jsonb_array_elements(public.sa40c_accounts(
 (SELECT id FROM public.profiles WHERE role::text='admin' LIMIT 1))) a),
projected AS (
 SELECT step, simulated.* FROM scenarios sc CROSS JOIN LATERAL (
 WITH visible_profiles AS (
 SELECT p.* FROM public.profiles p WHERE sc.step<2 OR NOT EXISTS(SELECT FROM sa40_reset8.targets t WHERE t.id=p.id)
 ),
 master AS (
 SELECT btrim(student_id_card) AS code, full_name,grade_level,classroom,no,
 count(*) OVER(PARTITION BY btrim(student_id_card)) AS copies
 FROM public.student_database WHERE is_active
 ), accounts AS (
 SELECT u.id,lower(btrim(u.email)) AS mail,
 count(*) OVER(PARTITION BY lower(btrim(u.email))) AS copies,
 u.email_confirmed_at IS NOT NULL AND EXISTS(SELECT FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google'
 AND lower(btrim(i.identity_data->>'email'))=lower(btrim(u.email)) AND i.identity_data->>'email_verified'='true') AS verified
 FROM auth.users u WHERE lower(btrim(u.email)) ~ '^[0-9]{4,12}@chiangkham[.]ac[.]th$'
 AND (sc.step=0 OR NOT EXISTS(SELECT FROM sa40_reset8.targets t WHERE t.id=u.id))
 UNION ALL SELECT gen_random_uuid(),t.code||'@chiangkham.ac.th',1::bigint,true FROM sa40_reset8.targets t WHERE sc.step=3
 ), owners AS (
 SELECT btrim(student_id_card) AS code,count(*) AS n,min(id::text) AS uid FROM visible_profiles GROUP BY 1
 ), rows AS (
 SELECT m.*, CASE
 WHEN coalesce(m.code,'') !~ '^[0-9]{4,12}$' OR m.copies<>1 OR nullif(btrim(m.full_name),'') IS NULL OR nullif(btrim(m.grade_level),'') IS NULL OR nullif(btrim(m.classroom),'') IS NULL THEN 'MASTER'
 WHEN o.n>1 OR a.copies>1 THEN 'DUPLICATE'
 WHEN EXISTS(SELECT FROM public.sa_teacher_directory_22b d WHERE lower(btrim(d.directory_email))=m.code||'@chiangkham.ac.th') THEN 'STAFF'
 WHEN a.id IS NULL THEN CASE WHEN o.n>0 THEN 'LEGACY' ELSE 'WAIT' END
 WHEN NOT a.verified THEN 'VERIFY'
 WHEN p.id IS NOT NULL AND p.role::text IS DISTINCT FROM 'student' THEN 'STAFF'
 WHEN o.uid IS NOT NULL AND o.uid<>a.id::text OR (nullif(btrim(p.student_id_card),'') IS NOT NULL AND btrim(p.student_id_card)<>m.code) THEN 'CONFLICT'
 WHEN p.id IS NULL OR nullif(btrim(p.student_id_card),'') IS NULL THEN 'READY'
 WHEN (p.full_name,p.grade_level,p.classroom,p.no,p.student_id_card) IS DISTINCT FROM (m.full_name,m.grade_level,m.classroom,m.no,m.code) THEN 'STALE'
 ELSE 'LINKED' END AS state
 FROM master m LEFT JOIN owners o USING(code)
 LEFT JOIN (SELECT DISTINCT ON(mail) * FROM accounts ORDER BY mail,id) a ON a.mail=m.code||'@chiangkham.ac.th'
 LEFT JOIN visible_profiles p ON p.id=a.id
 )

 SELECT code,state FROM rows
 ) simulated
), diffs AS (
 SELECT p.step,p.code,p.state,t.id IS NOT NULL AS target, b.state original FROM projected p
 LEFT JOIN sa40_reset8.targets t USING(code)
 LEFT JOIN baseline b USING(code)
), stats AS (
 SELECT count(*) FILTER(WHERE step=0 AND original IS DISTINCT FROM state) AS drift,
 count(*) FILTER(WHERE step=1 AND target AND state='LEGACY') AS email_only_blocked,
 count(*) FILTER(WHERE step=2 AND target AND state='WAIT') AS waiting_after,
 count(*) FILTER(WHERE step=3 AND target AND state='READY') AS google_ready,
 count(*) FILTER(WHERE step>0 AND NOT target AND state IS DISTINCT FROM original) AS other_changes,
 count(*) FILTER(WHERE step=2 AND state='WAIT') AS total_wait_after
 FROM diffs
)
SELECT CASE WHEN drift=0 AND waiting_after=8 AND google_ready=8 AND other_changes=0 AND email_only_blocked=5
 THEN 'SA40_08_PASS' ELSE 'STOP_REVIEW' END AS result, stats.*,
 (SELECT count(*) FROM public.club_activities c JOIN sa40_reset8.targets t ON btrim(c.student_id::text)=t.code) AS club_rows_now
FROM stats;
COMMIT;
