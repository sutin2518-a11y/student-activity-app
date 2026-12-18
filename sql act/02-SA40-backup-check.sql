-- Execute as the database owner on the test copy. No UPDATE/DELETE on application or Auth tables.
-- Dedicated single-use archive. Do not drop it to rerun.
BEGIN ISOLATION LEVEL REPEATABLE READ;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
CREATE SCHEMA sa40_reset8;
REVOKE ALL ON SCHEMA sa40_reset8 FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE sa40_reset8.targets AS
WITH review AS (
 SELECT r->>'code' code FROM jsonb_array_elements(public.sa40c_accounts(
 (SELECT id FROM public.profiles WHERE role::text='admin' LIMIT 1))) r WHERE r->>'state'='VERIFY'
)
SELECT u.id,r.code FROM review r JOIN auth.users u ON lower(btrim(u.email))=r.code||'@chiangkham.ac.th'
WHERE EXISTS(SELECT FROM auth.identities i WHERE i.user_id=u.id AND i.provider='email')
AND NOT EXISTS(SELECT FROM auth.identities i WHERE i.user_id=u.id AND i.provider IS DISTINCT FROM 'email');
ALTER TABLE sa40_reset8.targets ADD PRIMARY KEY(id), ADD UNIQUE(code);
CREATE TABLE sa40_reset8.saved_profiles AS SELECT p.* FROM public.profiles p JOIN sa40_reset8.targets t ON p.id=t.id;
CREATE TABLE sa40_reset8.saved_volunteer AS SELECT v.* FROM public.volunteer_records v JOIN sa40_reset8.targets t ON v.student_id::text=t.id::text;
CREATE TABLE sa40_reset8.saved_clubs AS SELECT c.* FROM public.club_activities c JOIN sa40_reset8.targets t ON btrim(c.student_id::text)=t.code;
CREATE TABLE sa40_reset8.refs(source_name text, hits bigint);
REVOKE ALL ON ALL TABLES IN SCHEMA sa40_reset8 FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE sa40_reset8.targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE sa40_reset8.saved_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE sa40_reset8.saved_volunteer ENABLE ROW LEVEL SECURITY;
ALTER TABLE sa40_reset8.saved_clubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE sa40_reset8.refs ENABLE ROW LEVEL SECURITY;
DO $check$
DECLARE f record; n bigint;
BEGIN
 IF (SELECT count(*) FROM sa40_reset8.targets)<>8 OR (SELECT count(*) FROM sa40_reset8.saved_profiles)<>5
 OR (SELECT count(*) FROM sa40_reset8.saved_volunteer)<>2 OR (SELECT count(*) FROM sa40_reset8.saved_clubs)<>8
 OR EXISTS(SELECT FROM public.profiles p JOIN sa40_reset8.targets t ON p.id=t.id OR btrim(p.student_id_card)=t.code
 WHERE p.id<>t.id OR p.role::text IS DISTINCT FROM 'student' OR btrim(p.student_id_card) IS DISTINCT FROM t.code)
 OR EXISTS(SELECT FROM public.sa39g_club_requests q JOIN sa40_reset8.targets t ON q.requester=t.id OR q.student_code=t.code)
 OR EXISTS(SELECT FROM public.sa_teacher_directory_22b d JOIN sa40_reset8.targets t ON lower(btrim(d.directory_email))=t.code||'@chiangkham.ac.th')
 THEN RAISE EXCEPTION 'STOP_SNAPSHOT_CHANGED'; END IF;
 FOR f IN SELECT ns.nspname AS ns,c.relname AS tbl,a.attname AS col,b.attname AS parent_col,
 k.confrelid AS parent,cardinality(k.conkey) AS width
 FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace ns ON ns.oid=c.relnamespace
 JOIN pg_attribute a ON a.attrelid=k.conrelid AND a.attnum=k.conkey[1]
 JOIN pg_attribute b ON b.attrelid=k.confrelid AND b.attnum=k.confkey[1]
 WHERE k.contype='f' AND k.confrelid IN ('auth.users'::regclass,'public.profiles'::regclass,'public.volunteer_records'::regclass)
 AND ns.nspname NOT IN ('auth','pg_catalog')
 LOOP
 IF f.width<>1 OR f.parent_col<>'id' THEN RAISE EXCEPTION 'STOP_UNSUPPORTED_REFERENCE'; END IF;
 IF f.ns='public' AND f.tbl='volunteer_records' AND f.col='student_id' THEN CONTINUE; END IF;
 IF f.parent='public.volunteer_records'::regclass THEN
 EXECUTE format('SELECT count(*) FROM %I.%I s JOIN sa40_reset8.saved_volunteer v ON s.%I=v.id',f.ns,f.tbl,f.col) INTO n;
 ELSE
 EXECUTE format('SELECT count(*) FROM %I.%I s JOIN sa40_reset8.targets t ON s.%I=t.id',f.ns,f.tbl,f.col) INTO n;
 END IF;
 IF n>0 THEN INSERT INTO sa40_reset8.refs VALUES(f.ns||'.'||f.tbl||'.'||f.col,n); END IF;
 END LOOP;
 IF to_regclass('storage.objects') IS NULL THEN
 INSERT INTO sa40_reset8.refs VALUES('STORAGE_NOT_CHECKED',-1);
 ELSE
 IF NOT EXISTS(SELECT FROM pg_attribute WHERE attrelid='storage.objects'::regclass AND attname IN ('owner','owner_id') AND NOT attisdropped) THEN
 INSERT INTO sa40_reset8.refs VALUES('STORAGE_OWNER_UNKNOWN',-1);
 ELSE
 SELECT count(*) INTO n FROM storage.objects o JOIN sa40_reset8.targets t ON t.id::text IN (to_jsonb(o)->>'owner_id',to_jsonb(o)->>'owner');
 IF n>0 THEN INSERT INTO sa40_reset8.refs VALUES('storage.objects',n); END IF;
 END IF;
 END IF;
END $check$;
COMMIT;
SELECT 'BACKUP_DONE' AS status,(SELECT count(*) FROM sa40_reset8.targets) accounts,
 (SELECT count(*) FROM sa40_reset8.saved_profiles) profiles,
 (SELECT count(*) FROM sa40_reset8.saved_volunteer) volunteer,
 (SELECT count(*) FROM sa40_reset8.saved_clubs) club_rows_kept,
 (SELECT count(*) FROM sa40_reset8.refs) AS review_items,
 coalesce((SELECT jsonb_object_agg(source_name,hits) FROM sa40_reset8.refs),'{}'::jsonb) AS review_details;
