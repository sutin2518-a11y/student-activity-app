-- Emergency recovery only AFTER 09C AND restore-banned. No automatic unban.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
LOCK TABLE public.profiles, public.volunteer_records, public.sa_volunteer_student_links_24b1, public.enrollments IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE public.student_database, public.club_activities, public.sa39g_club_requests, public.sa_teacher_directory_22b, public.sa40c_link_events IN SHARE MODE;
DO $restore$
DECLARE rec record; cols text; n bigint; bad boolean;
BEGIN
 IF (SELECT count(*) FROM sa40_reset8.targets)<>8 OR EXISTS(
 SELECT FROM sa40_reset8.targets t WHERE
 NOT EXISTS(SELECT FROM auth.users u WHERE u.id=t.id AND lower(u.email)=t.code||'@chiangkham.ac.th'
 AND (to_jsonb(u)->>'banned_until')::timestamptz>now()+interval '1 year')
 OR EXISTS(SELECT FROM auth.users u WHERE u.id<>t.id AND lower(u.email)=t.code||'@chiangkham.ac.th')
 OR (SELECT count(*) FROM auth.identities i WHERE i.user_id=t.id)<>1
 OR NOT EXISTS(SELECT FROM auth.identities i WHERE i.user_id=t.id AND i.provider='email' AND lower(i.identity_data->>'email')=t.code||'@chiangkham.ac.th')
 OR EXISTS(SELECT FROM public.profiles p WHERE p.id=t.id OR btrim(p.student_id_card)=t.code)
 OR EXISTS(SELECT FROM public.enrollments e WHERE e.student_id=t.id)
 OR EXISTS(SELECT FROM public.volunteer_records v WHERE v.student_id::text=t.id::text)
 OR EXISTS(SELECT FROM public.sa39g_club_requests q WHERE q.requester=t.id OR q.student_code=t.code)
 OR EXISTS(SELECT FROM public.sa40c_link_events e WHERE t.id IN(e.actor,e.subject_id))
 ) THEN RAISE EXCEPTION 'STOP_RESTORE_CONFLICT'; END IF;
 IF EXISTS(SELECT FROM public.sa_volunteer_student_links_24b1 l JOIN sa40_reset8.saved_volunteer v ON v.id=l.volunteer_record_id)
 OR EXISTS(SELECT FROM sa40_reset8.saved_profiles p LEFT JOIN sa40_reset8.targets t ON t.id=p.id WHERE t.id IS NULL OR p.role::text IS DISTINCT FROM 'student' OR btrim(p.student_id_card) IS DISTINCT FROM t.code)
 THEN RAISE EXCEPTION 'STOP_RESTORE_LINK'; END IF;
 IF (SELECT count(*) FROM sa40_reset8.saved_links l JOIN sa40_reset8.saved_volunteer v ON v.id=l.volunteer_record_id
 JOIN sa40_reset8.targets t ON t.id::text=v.student_id::text JOIN public.student_database s ON s.id=l.student_master_id AND btrim(s.student_id_card)=t.code AND s.is_active)<>2
 THEN RAISE EXCEPTION 'STOP_MASTER_LINK'; END IF;

 FOR rec IN SELECT * FROM (VALUES (1,'profiles','saved_profiles',5),(2,'enrollments','saved_enrollments',4),(3,'volunteer_records','saved_volunteer',2),(4,'sa_volunteer_student_links_24b1','saved_links',2)) x(ord,dest,src,expected) ORDER BY ord LOOP
 IF EXISTS(SELECT FROM pg_trigger WHERE tgrelid=to_regclass('public.'||rec.dest) AND NOT tgisinternal AND tgenabled IN ('O','A') AND (tgtype & 4)<>0) THEN RAISE EXCEPTION 'STOP_REVIEW_INSERT_TRIGGER'; END IF;
 SELECT string_agg(quote_ident(attname),',' ORDER BY attnum) INTO cols FROM pg_attribute WHERE attrelid=to_regclass('public.'||rec.dest) AND attnum>0 AND NOT attisdropped AND attgenerated='';
 EXECUTE format('INSERT INTO public.%I (%s) OVERRIDING SYSTEM VALUE SELECT %s FROM sa40_reset8.%I',rec.dest,cols,cols,rec.src);
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>rec.expected THEN RAISE EXCEPTION 'STOP_RESTORE_COUNT'; END IF;
 END LOOP;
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
END $restore$;
COMMIT;
SELECT 'APP_RESTORED_AUTH_STILL_BANNED' AS result;
