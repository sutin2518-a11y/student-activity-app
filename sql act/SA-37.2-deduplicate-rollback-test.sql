-- SA-37.2: deduplicate current-year uniform roster; retain one row per eligible student.
-- Run in Supabase SQL Editor as database owner. No attendance/master/club/sports writes.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '90s';
LOCK TABLE public.system_settings, public.student_database, public.attendance_records, public.sa_uniform_student_move_audit_24b IN SHARE MODE;
LOCK TABLE public.uniform_activities IN SHARE ROW EXCLUSIVE MODE;
DO $guard$
BEGIN
 IF (SELECT count(*) FROM public.system_settings)<>1 OR (SELECT min(academic_year) FROM public.system_settings) IS DISTINCT FROM '2569' THEN RAISE EXCEPTION 'SA37_2_WRONG_YEAR'; END IF;
 -- Unknown inbound FKs or DELETE triggers/rules may have side effects. Fail closed.
 IF EXISTS(SELECT 1 FROM pg_constraint WHERE contype='f' AND confrelid='public.uniform_activities'::regclass) THEN RAISE EXCEPTION 'SA37_2_INBOUND_FK_REVIEW_REQUIRED'; END IF;
 IF EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.uniform_activities'::regclass AND NOT tgisinternal AND tgenabled<>'D' AND (tgtype::integer & 8)<>0) OR EXISTS(SELECT 1 FROM pg_rewrite WHERE ev_class='public.uniform_activities'::regclass AND ev_type='4' AND ev_enabled<>'D') THEN RAISE EXCEPTION 'SA37_2_DELETE_TRIGGER_REVIEW_REQUIRED'; END IF;
END;$guard$;
CREATE TEMP TABLE sa372_before ON COMMIT DROP AS
SELECT count(*) AS rows_all,count(*) FILTER(WHERE academic_year='2569') AS rows_2569,
 count(DISTINCT btrim(student_id_card)) FILTER(WHERE academic_year='2569') AS students_2569
FROM public.uniform_activities;
CREATE TEMP TABLE sa372_groups ON COMMIT DROP AS
WITH master AS (
 SELECT btrim(student_id_card) AS card, min(id) AS master_id, min(grade_level) AS grade, min(classroom) AS room
 FROM public.student_database WHERE is_active AND coalesce(btrim(student_id_card),'')<>''
 GROUP BY btrim(student_id_card) HAVING count(*)=1
), rows AS (
 SELECT u.id, m.card,m.master_id, to_jsonb(u) AS original,
 (to_jsonb(u)-ARRAY['id','created_at','updated_at','attendance','total_present','evaluation_result']) AS core,
 jsonb_build_array(u.attendance,u.total_present,u.evaluation_result) AS history,
 ((u.attendance IS NOT NULL AND u.attendance NOT IN ('{}'::jsonb,'[]'::jsonb,'null'::jsonb)) OR coalesce(u.total_present,0)<>0 OR coalesce(btrim(u.evaluation_result),'')<>'') AS has_history,
 (u.student_id_card=m.card AND regexp_replace(btrim(u.grade_level),'^ม[.]?\s*','')=regexp_replace(btrim(m.grade),'^ม[.]?\s*','') AND btrim(u.classroom)=btrim(m.room) AND coalesce(btrim(m.room),'')<>'' AND u.activity_name IN ('ลูกเสือ','เนตรนารี','ยุวกาชาด','ผู้บำเพ็ญประโยชน์')) IS TRUE AS matches_master
 FROM public.uniform_activities u JOIN master m ON btrim(u.student_id_card)=m.card
 WHERE u.academic_year='2569' AND regexp_replace(btrim(m.grade),'^ม[.]?\s*','') IN ('1','2','3')
), grouped AS (
 SELECT card,master_id,count(*) AS row_count,count(DISTINCT core) AS core_count,
 count(DISTINCT history) FILTER(WHERE has_history) AS nonempty_history_count,
 bool_and(matches_master) AS master_ok,
 (array_agg(id ORDER BY has_history DESC,id))[1] AS keep_id
 FROM rows GROUP BY card,master_id HAVING count(*)>1
)
SELECT g.*, CASE WHEN NOT master_ok THEN 'MASTER_MISMATCH' WHEN core_count<>1 THEN 'DIFFERENT_ROSTER_DATA' WHEN nonempty_history_count>1 THEN 'DIFFERENT_HISTORY' ELSE 'SAFE' END AS decision FROM grouped g;
-- Preserve any row referenced by existing move audit or attendance identifiers.
UPDATE sa372_groups g SET decision='ROW_REFERENCED' WHERE decision='SAFE' AND EXISTS(
 SELECT 1 FROM public.uniform_activities u WHERE u.academic_year='2569' AND btrim(u.student_id_card)=g.card AND u.id<>g.keep_id AND (
 EXISTS(SELECT 1 FROM public.sa_uniform_student_move_audit_24b a WHERE a.roster_id=u.id)
 OR EXISTS(SELECT 1 FROM public.attendance_records h WHERE h.activity_id::text=u.id::text OR h.student_key::text=u.id::text OR h.student_id_card::text=u.id::text)
 ));
CREATE TEMP TABLE sa372_delete ON COMMIT DROP AS
SELECT u.id,g.keep_id,g.master_id,to_jsonb(u) AS deleted_row,to_jsonb(k) AS retained_row
FROM sa372_groups g JOIN public.uniform_activities u ON u.academic_year='2569' AND btrim(u.student_id_card)=g.card AND u.id<>g.keep_id
JOIN public.uniform_activities k ON k.id=g.keep_id WHERE g.decision='SAFE';
-- Backup all removed rows, including old history and retained row snapshot, in a private audit table.
CREATE TABLE IF NOT EXISTS public.sa_uniform_duplicate_archive_2569 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), batch_id uuid NOT NULL, deleted_roster_id uuid NOT NULL UNIQUE,
 retained_roster_id uuid NOT NULL, student_master_id bigint NOT NULL, deleted_row jsonb NOT NULL, retained_row jsonb NOT NULL,
 archived_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.sa_uniform_duplicate_archive_2569 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sa_uniform_duplicate_archive_2569 FROM PUBLIC,anon,authenticated,service_role;
CREATE TEMP TABLE sa372_batch ON COMMIT DROP AS SELECT gen_random_uuid() AS batch_id;
INSERT INTO public.sa_uniform_duplicate_archive_2569(batch_id,deleted_roster_id,retained_roster_id,student_master_id,deleted_row,retained_row)
SELECT b.batch_id,d.id,d.keep_id,d.master_id,d.deleted_row,d.retained_row FROM sa372_delete d CROSS JOIN sa372_batch b;
DELETE FROM public.uniform_activities u USING sa372_delete d WHERE u.id=d.id AND u.academic_year='2569' AND to_jsonb(u)=d.deleted_row;
DO $verify$
BEGIN
 IF (SELECT count(*) FROM public.uniform_activities)<>(SELECT rows_all FROM sa372_before)-(SELECT count(*) FROM sa372_delete)
 OR (SELECT count(*) FROM public.uniform_activities WHERE academic_year='2569')<>(SELECT rows_2569 FROM sa372_before)-(SELECT count(*) FROM sa372_delete)
 OR (SELECT count(DISTINCT btrim(student_id_card)) FROM public.uniform_activities WHERE academic_year='2569')<>(SELECT students_2569 FROM sa372_before)
 OR EXISTS(SELECT 1 FROM sa372_delete d JOIN public.uniform_activities u ON u.id=d.id)
 OR EXISTS(SELECT 1 FROM sa372_delete d LEFT JOIN public.uniform_activities k ON k.id=d.keep_id WHERE k.id IS NULL OR to_jsonb(k) IS DISTINCT FROM d.retained_row)
 OR EXISTS(SELECT 1 FROM sa372_groups g WHERE g.decision='SAFE' AND (SELECT count(*) FROM public.uniform_activities u WHERE u.academic_year='2569' AND btrim(u.student_id_card)=g.card)<>1)
 OR (SELECT count(*) FROM public.sa_uniform_duplicate_archive_2569 a JOIN sa372_batch b USING(batch_id))<>(SELECT count(*) FROM sa372_delete)
 THEN RAISE EXCEPTION 'SA37_2_VERIFICATION_FAILED'; END IF;
END;$verify$;
SELECT 'PASS_SA37_2_DUPLICATE_ROLLBACK' AS status,
 (SELECT count(*) FROM sa372_groups) AS duplicate_students_before,
 (SELECT count(*) FROM sa372_groups WHERE decision='SAFE') AS resolved_students,
 (SELECT count(*) FROM sa372_delete) AS removed_rows,
 (SELECT count(*) FROM sa372_groups WHERE decision<>'SAFE') AS pending_students,
 (SELECT students_2569 FROM sa372_before) AS unique_students_before,
 (SELECT count(DISTINCT btrim(student_id_card)) FROM public.uniform_activities WHERE academic_year='2569') AS unique_students_after,
 (SELECT coalesce(jsonb_object_agg(decision,n),'{}'::jsonb) FROM (SELECT decision,count(*) n FROM sa372_groups GROUP BY decision) s) AS breakdown;
ROLLBACK;
