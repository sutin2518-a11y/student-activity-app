-- Run ALL only after AUTH_QUARANTINED=8. Deletes only verified application test rows.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
LOCK TABLE public.profiles, public.volunteer_records, public.sa_volunteer_student_links_24b1, public.enrollments IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE public.student_database, public.club_activities, public.sa39g_club_requests, public.sa_teacher_directory_22b, public.sa40c_link_events IN SHARE MODE;
DO $check$
DECLARE f record; dashboard jsonb; hit boolean; n bigint; after_view jsonb;
BEGIN
 dashboard:=public.sa40c_accounts((SELECT id FROM public.profiles WHERE role::text='admin' LIMIT 1));
 IF (SELECT count(*) FROM sa40_reset8.targets)<>8 OR EXISTS(
 SELECT FROM sa40_reset8.targets t WHERE
 NOT EXISTS(SELECT FROM auth.users u WHERE u.id=t.id AND lower(u.email)='sa40-'||t.id::text||'@example.invalid'
 AND (to_jsonb(u)->>'banned_until')::timestamptz>now()+interval '1 year'
 AND to_jsonb(u)->>'deleted_at' IS NULL AND coalesce(to_jsonb(u)->>'email_change','')='' AND coalesce(to_jsonb(u)->>'phone','')='')
 OR EXISTS(SELECT FROM auth.users u WHERE lower(btrim(u.email))=t.code||'@chiangkham.ac.th')
 OR EXISTS(SELECT FROM auth.identities i WHERE lower(btrim(i.identity_data->>'email'))=t.code||'@chiangkham.ac.th')
 OR (SELECT count(*) FROM auth.identities i WHERE i.user_id=t.id)<>1
 OR NOT EXISTS(SELECT FROM auth.identities i WHERE i.user_id=t.id AND i.provider='email'
 AND lower(i.identity_data->>'email')='sa40-'||t.id::text||'@example.invalid')
 ) THEN RAISE EXCEPTION 'STOP_AUTH_NOT_QUARANTINED_OR_NEW_LOGIN'; END IF;
 IF EXISTS(SELECT FROM sa40_reset8.targets t WHERE
 (SELECT count(*) FROM jsonb_array_elements(dashboard) a WHERE a->>'code'=t.code AND a->>'state'=CASE WHEN EXISTS(SELECT FROM sa40_reset8.saved_profiles p WHERE p.id=t.id) THEN 'LEGACY' ELSE 'WAIT' END)<>1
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
 IF EXISTS(SELECT FROM auth.users u JOIN sa40_reset8.targets t ON u.id=t.id WHERE
 coalesce(to_jsonb(u)->>'role','authenticated')<>'authenticated' OR coalesce(to_jsonb(u)->>'is_super_admin','false')='true'
 OR coalesce(to_jsonb(u)->>'is_sso_user','false')='true' OR coalesce(to_jsonb(u)->>'phone_change','')<>'')
 THEN RAISE EXCEPTION 'STOP_PRIVILEGED_OR_CHANGED'; END IF;
 DELETE FROM public.sa_volunteer_student_links_24b1 l USING sa40_reset8.saved_volunteer v WHERE l.volunteer_record_id=v.id;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>2 THEN RAISE EXCEPTION 'STOP_LINK_COUNT'; END IF;
 DELETE FROM public.volunteer_records v USING sa40_reset8.targets t WHERE v.student_id::text=t.id::text;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>2 THEN RAISE EXCEPTION 'STOP_VOLUNTEER_COUNT'; END IF;
 DELETE FROM public.enrollments e USING sa40_reset8.targets t WHERE e.student_id=t.id;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>4 THEN RAISE EXCEPTION 'STOP_ENROLLMENT_COUNT'; END IF;
 DELETE FROM public.profiles p USING sa40_reset8.targets t WHERE p.id=t.id AND p.role::text='student' AND btrim(p.student_id_card)=t.code;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>5 THEN RAISE EXCEPTION 'STOP_PROFILE_COUNT'; END IF;
 SET CONSTRAINTS ALL IMMEDIATE;
 after_view:=public.sa40c_accounts((SELECT id FROM public.profiles WHERE role::text='admin' LIMIT 1));
 IF (SELECT count(*) FROM jsonb_array_elements(after_view) a JOIN sa40_reset8.targets t ON a->>'code'=t.code WHERE a->>'state'='WAIT')<>8
 OR EXISTS(WITH prev AS (SELECT a FROM jsonb_array_elements(dashboard) a WHERE NOT EXISTS(SELECT FROM sa40_reset8.targets t WHERE t.code=a->>'code')),
 curr AS (SELECT a FROM jsonb_array_elements(after_view) a WHERE NOT EXISTS(SELECT FROM sa40_reset8.targets t WHERE t.code=a->>'code'))
 (TABLE prev EXCEPT ALL TABLE curr) UNION ALL (TABLE curr EXCEPT ALL TABLE prev))
 THEN RAISE EXCEPTION 'STOP_DASHBOARD'; END IF;
 IF (SELECT count(*) FROM sa40_reset8.targets)<>8 OR EXISTS(
 SELECT FROM sa40_reset8.targets t WHERE
 NOT EXISTS(SELECT FROM auth.users u WHERE u.id=t.id AND lower(u.email)='sa40-'||t.id::text||'@example.invalid'
 AND (to_jsonb(u)->>'banned_until')::timestamptz>now()+interval '1 year'
 AND to_jsonb(u)->>'deleted_at' IS NULL AND coalesce(to_jsonb(u)->>'email_change','')='' AND coalesce(to_jsonb(u)->>'phone','')='')
 OR EXISTS(SELECT FROM auth.users u WHERE lower(btrim(u.email))=t.code||'@chiangkham.ac.th')
 OR EXISTS(SELECT FROM auth.identities i WHERE lower(btrim(i.identity_data->>'email'))=t.code||'@chiangkham.ac.th')
 OR (SELECT count(*) FROM auth.identities i WHERE i.user_id=t.id)<>1
 OR NOT EXISTS(SELECT FROM auth.identities i WHERE i.user_id=t.id AND i.provider='email'
 AND lower(i.identity_data->>'email')='sa40-'||t.id::text||'@example.invalid')
 ) THEN RAISE EXCEPTION 'STOP_AUTH_NOT_QUARANTINED_OR_NEW_LOGIN'; END IF;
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
END $check$;
COMMIT;
SELECT 'SA40_09_APPLIED' AS result,count(*) FILTER(WHERE a->>'state'='WAIT') AS waiting_total,
 count(*) FILTER(WHERE a->>'state'='READY') AS ready_total,
 count(*) FILTER(WHERE a->>'state'='WAIT' AND t.id IS NOT NULL) AS waiting_targets,
 (SELECT count(*) FROM public.club_activities c JOIN sa40_reset8.targets x ON btrim(c.student_id::text)=x.code) AS clubs_kept
 FROM jsonb_array_elements(public.sa40c_accounts((SELECT id FROM public.profiles WHERE role::text='admin' LIMIT 1))) a
 LEFT JOIN sa40_reset8.targets t ON t.code=a->>'code';
