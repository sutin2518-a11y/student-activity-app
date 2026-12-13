-- 61 | Rename E-Sport display titles only (apply after successful SQL 60).
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
SELECT pg_advisory_xact_lock(259107,2569);
LOCK TABLE public.sports_events, public.sports_certificates_issued,
 public.sports_cert_official_numbers IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE rov_title_target ON COMMIT DROP AS
SELECT e.id, e.event_code, e.competition_id, e.sport_name AS old_title,
       CASE e.event_code WHEN 'GS3-ES-SM' THEN 'E-Sport (RoV) ประเภท ชาย'
                        WHEN 'GS3-ES-SF' THEN 'E-Sport (RoV) ประเภท หญิง' END AS new_title,
       to_jsonb(e) AS before_row
FROM public.sports_events e
JOIN public.sports_competitions c ON c.id=e.competition_id
WHERE c.slug='phayao-secondary-group-sports-2569'
AND e.event_code IN ('GS3-ES-SM','GS3-ES-SF');
DO $$ BEGIN
 IF (SELECT count(*) FROM rov_title_target)<>2 OR
    (SELECT count(DISTINCT event_code) FROM rov_title_target)<>2 THEN
   RAISE EXCEPTION 'STOP: expected exactly two RoV events';
 END IF;
 IF EXISTS(SELECT 1 FROM rov_title_target WHERE old_title IS DISTINCT FROM new_title AND old_title IS DISTINCT FROM replace(new_title,'ประเภท ','ประเภทโรงเรียน ')) THEN
   RAISE EXCEPTION 'STOP: unexpected current event title';
 END IF;
END $$;
-- Snapshot all existing certificates and official numbers in this competition.
CREATE TEMP TABLE rov_cert_before ON COMMIT DROP AS
SELECT i.id, i.event_id, i.event_name, i.is_active, i.revoked_at, to_jsonb(i) AS before_row
FROM public.sports_certificates_issued i
WHERE i.competition_id IN (SELECT competition_id FROM rov_title_target);
CREATE TEMP TABLE rov_numbers_before ON COMMIT DROP AS
SELECT to_jsonb(n) AS before_row
FROM public.sports_cert_official_numbers n;
-- Only current, non-revoked certificates of the two event IDs are edited.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM rov_cert_before b JOIN rov_title_target t ON t.id=b.event_id
    WHERE b.is_active AND b.revoked_at IS NULL
      AND b.event_name IS DISTINCT FROM t.new_title
      AND b.event_name IS DISTINCT FROM replace(t.new_title,'ประเภท ','ประเภทโรงเรียน ')) THEN
   RAISE EXCEPTION 'STOP: unexpected certificate title';
 END IF;
END $$;
UPDATE public.sports_events e SET sport_name=t.new_title
FROM rov_title_target t WHERE e.id=t.id AND e.sport_name IS DISTINCT FROM t.new_title;
UPDATE public.sports_certificates_issued i SET event_name=t.new_title
FROM rov_title_target t WHERE i.event_id=t.id AND i.competition_id=t.competition_id
 AND i.is_active AND i.revoked_at IS NULL AND i.event_name IS DISTINCT FROM t.new_title;
-- Fail closed if any certificate or official number was inserted, removed or unexpectedly changed.
DO $$ BEGIN
 IF EXISTS(
 SELECT 1 FROM rov_cert_before b FULL JOIN
 (SELECT i.* FROM public.sports_certificates_issued i WHERE i.competition_id IN (SELECT competition_id FROM rov_title_target)) i ON i.id=b.id
 LEFT JOIN rov_title_target t ON t.id=b.event_id
 WHERE b.id IS NULL OR i.id IS NULL OR
 CASE WHEN t.id IS NOT NULL AND b.is_active AND b.revoked_at IS NULL THEN
   i.event_name IS DISTINCT FROM t.new_title OR (to_jsonb(i)-'event_name'-'updated_at') IS DISTINCT FROM (b.before_row-'event_name'-'updated_at')
 ELSE to_jsonb(i) IS DISTINCT FROM b.before_row END
 ) THEN RAISE EXCEPTION 'STOP: unexpected certificate changes'; END IF;
 IF EXISTS(SELECT 1 FROM rov_title_target t JOIN public.sports_events e ON e.id=t.id
  WHERE e.sport_name IS DISTINCT FROM t.new_title OR (to_jsonb(e)-'sport_name'-'updated_at') IS DISTINCT FROM (t.before_row-'sport_name'-'updated_at')) THEN
  RAISE EXCEPTION 'STOP: unexpected event changes'; END IF;
 IF (SELECT count(*) FROM public.sports_events e JOIN rov_title_target t ON t.id=e.id)<>2 THEN RAISE EXCEPTION 'STOP: missing event'; END IF;
 IF EXISTS((SELECT before_row FROM rov_numbers_before EXCEPT ALL SELECT to_jsonb(n) FROM public.sports_cert_official_numbers n)
 UNION ALL (SELECT to_jsonb(n) FROM public.sports_cert_official_numbers n EXCEPT ALL SELECT before_row FROM rov_numbers_before)) THEN
   RAISE EXCEPTION 'STOP: official numbers changed';
 END IF;
END $$;
SELECT 'READY_ROV_TITLE_ONLY_594L9' AS status, t.event_code, t.old_title, t.new_title,
 count(b.id) FILTER(WHERE b.is_active AND b.revoked_at IS NULL AND b.event_name IS DISTINCT FROM t.new_title) AS corrected_certificates,
 0 AS changed_official_numbers
FROM rov_title_target t LEFT JOIN rov_cert_before b ON b.event_id=t.id
GROUP BY t.event_code,t.old_title,t.new_title ORDER BY t.event_code DESC;
COMMIT;
