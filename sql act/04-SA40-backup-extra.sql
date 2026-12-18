-- Run ONCE after checking 03 locally. Private archive, no change to original rows.
BEGIN ISOLATION LEVEL REPEATABLE READ;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
DO $check$
BEGIN
 IF (SELECT count(*) FROM sa40_reset8.targets)<>8 OR
 (SELECT count(*) FROM sa40_reset8.targets t JOIN auth.users u ON u.id=t.id
 WHERE lower(btrim(u.email))=t.code||'@chiangkham.ac.th'
 AND EXISTS(SELECT FROM auth.identities i WHERE i.user_id=t.id AND i.provider='email')
 AND NOT EXISTS(SELECT FROM auth.identities i WHERE i.user_id=t.id AND i.provider IS DISTINCT FROM 'email')
 AND EXISTS(SELECT FROM public.student_database s WHERE s.is_active AND btrim(s.student_id_card)=t.code))<>8
 OR EXISTS(SELECT FROM public.profiles p JOIN sa40_reset8.targets t ON p.id=t.id OR btrim(p.student_id_card)=t.code
 WHERE p.id<>t.id OR p.role::text IS DISTINCT FROM 'student' OR btrim(p.student_id_card) IS DISTINCT FROM t.code)
 OR EXISTS(SELECT FROM public.sa39g_club_requests q JOIN sa40_reset8.targets t ON q.requester=t.id OR q.student_code=t.code)
 THEN RAISE EXCEPTION 'STOP_ACCOUNT_CHANGED'; END IF;
 IF EXISTS(WITH live AS (SELECT to_jsonb(p) j FROM public.profiles p JOIN sa40_reset8.targets t ON p.id=t.id),
 old AS (SELECT to_jsonb(p) j FROM sa40_reset8.saved_profiles p)
 (TABLE live EXCEPT ALL TABLE old) UNION ALL (TABLE old EXCEPT ALL TABLE live))
 OR EXISTS(WITH live AS (SELECT to_jsonb(v) j FROM public.volunteer_records v JOIN sa40_reset8.targets t ON v.student_id::text=t.id::text),
 old AS (SELECT to_jsonb(v) j FROM sa40_reset8.saved_volunteer v)
 (TABLE live EXCEPT ALL TABLE old) UNION ALL (TABLE old EXCEPT ALL TABLE live))
 OR EXISTS(WITH live AS (SELECT to_jsonb(c) j FROM public.club_activities c JOIN sa40_reset8.targets t ON btrim(c.student_id::text)=t.code),
 old AS (SELECT to_jsonb(c) j FROM sa40_reset8.saved_clubs c)
 (TABLE live EXCEPT ALL TABLE old) UNION ALL (TABLE old EXCEPT ALL TABLE live))
 THEN RAISE EXCEPTION 'STOP_DATA_CHANGED'; END IF;
END $check$;
CREATE TABLE sa40_reset8.saved_enrollments AS SELECT e.* FROM public.enrollments e JOIN sa40_reset8.targets t ON t.id=e.student_id;
CREATE TABLE sa40_reset8.saved_links AS SELECT l.* FROM public.sa_volunteer_student_links_24b1 l JOIN sa40_reset8.saved_volunteer v ON v.id=l.volunteer_record_id;
CREATE TABLE sa40_reset8.storage_manifest AS
 SELECT o.id,o.bucket_id,o.name,o.metadata,o.updated_at,t.id AS account_id
 FROM storage.objects o JOIN sa40_reset8.targets t ON t.id::text IN (to_jsonb(o)->>'owner_id',to_jsonb(o)->>'owner');
ALTER TABLE sa40_reset8.storage_manifest ADD PRIMARY KEY(id);
ALTER TABLE sa40_reset8.saved_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE sa40_reset8.saved_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE sa40_reset8.storage_manifest ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA sa40_reset8 FROM PUBLIC,anon,authenticated,service_role;
DO $verify$
BEGIN
 IF (SELECT count(*) FROM sa40_reset8.saved_enrollments)<>4 OR
 (SELECT count(*) FROM sa40_reset8.saved_links)<>2 OR
 (SELECT count(*) FROM sa40_reset8.storage_manifest)<>10 OR
 (SELECT count(*) FROM sa40_reset8.saved_links l JOIN sa40_reset8.saved_volunteer v ON v.id=l.volunteer_record_id
 JOIN sa40_reset8.targets t ON t.id::text=v.student_id::text JOIN public.student_database s ON s.id=l.student_master_id AND btrim(s.student_id_card)=t.code)<>2
 THEN RAISE EXCEPTION 'STOP_REVIEW_DEPENDENCIES'; END IF;
END $verify$;
COMMIT;
SELECT 'EXTRA_BACKUP_DONE' AS status,(SELECT count(*) FROM sa40_reset8.saved_enrollments) AS enrollments,
(SELECT count(*) FROM sa40_reset8.saved_links) AS volunteer_links,
(SELECT count(*) FROM sa40_reset8.storage_manifest) AS files_listed,
(SELECT count(DISTINCT bucket_id) FROM sa40_reset8.storage_manifest) AS buckets,
(SELECT count(*) FROM sa40_reset8.saved_clubs) AS clubs_kept;
