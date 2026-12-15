-- SA Phase 2.4B.2 preflight. SELECT only. Run in Supabase SQL Editor.
-- Reports teacher names and aggregate student counts, not student identifiers or emails.
-- Yearless assignments are reported separately, never assumed to belong to the current year.
WITH
settings AS (
 SELECT count(DISTINCT nullif(btrim(academic_year),'')) AS year_count,
        min(nullif(btrim(academic_year),'')) AS academic_year
 FROM public.system_settings
), yr AS (SELECT academic_year FROM settings WHERE year_count=1),
master AS (
 SELECT id, btrim(student_id_card) AS card,
 regexp_replace(btrim(coalesce(grade_level,'')),'^ม[.]?\s*','') AS grade,
 btrim(coalesce(classroom,'')) AS room
 FROM public.student_database WHERE is_active IS TRUE
),
u AS (
 SELECT id, btrim(student_id_card) AS card, btrim(activity_name) AS activity,
 regexp_replace(btrim(coalesce(grade_level,'')),'^ม[.]?\s*','') AS grade,
 btrim(coalesce(classroom,'')) AS room,
 coalesce(nullif(btrim(academic_year),''),'(ไม่ระบุปี)') AS year_label,
 coalesce(nullif(btrim(level_1),''),'') AS l1, coalesce(nullif(btrim(level_2),''),'') AS l2,
 coalesce(nullif(btrim(level_3),''),'') AS l3
 FROM public.uniform_activities
), c AS (
 SELECT id, btrim(coalesce(student_id,'')) AS card, btrim(club_name) AS club,
 regexp_replace(btrim(coalesce(grade_level,'')),'^ม[.]?\s*','') AS grade,
 btrim(coalesce(classroom,'')) AS room,
 coalesce(nullif(btrim(academic_year),''),'(ไม่ระบุปี)') AS year_label
 FROM public.club_activities
), a AS (
 SELECT id,btrim(title) AS club,coalesce(nullif(btrim(academic_year),''),'(ไม่ระบุปี)') AS year_label,
 btrim(coalesce(teacher_name,'')) AS teacher_name
 FROM public.activities WHERE category::text='CLUB'
), ct AS (
 SELECT id,btrim(club_name) AS club,btrim(teacher_name) AS teacher_name FROM public.club_teachers
), ut AS (
 SELECT id,btrim(activity_name) AS activity,
 regexp_replace(btrim(coalesce(grade_level,'')),'^ม[.]?\s*','') AS grade,
 btrim(coalesce(group_no,'')) AS group_no,btrim(coalesce(division_no,'')) AS division_no,
 btrim(teacher_name) AS teacher_name FROM public.uniform_teachers
),
-- This is an audit key only: no fuzzy match and no permission is granted by this query.
t AS (
 SELECT id, full_name,
 lower(regexp_replace(regexp_replace(btrim(full_name),'^(ครู\s*)?(นางสาว|นาย|นาง|ครู)\s*',''), '\s+','','g')) AS name_key
 FROM public.teachers
), names AS (
 SELECT 'activities' AS source,id::text AS row_id,club AS activity,year_label, ''::text AS grade,''::text AS group_no,''::text AS division_no,teacher_name FROM a
 UNION ALL SELECT 'club_teachers',id::text,club,'(ไม่ระบุปี)','','','',teacher_name FROM ct
 UNION ALL SELECT 'uniform_teachers',id::text,activity,'(ไม่ระบุปี)',grade,group_no,division_no,teacher_name FROM ut
), tokens AS (
 SELECT n.*,btrim(token) AS candidate,
 lower(regexp_replace(regexp_replace(btrim(btrim(token),'"“”''‘’'),'^(ครู\s*)?(นางสาว|นาย|นาง|ครู)\s*',''),'\s+','','g')) AS name_key
 FROM names n CROSS JOIN LATERAL regexp_split_to_table(n.teacher_name,E'[,;\n]+') AS x(token)
), teacher_audit AS (
 SELECT n.*,m.matches,m.has_directory_email,
 CASE WHEN n.name_key='' THEN 'EMPTY_NAME' WHEN m.matches=0 THEN 'NO_MASTER_MATCH'
 WHEN m.matches>1 THEN 'AMBIGUOUS_MASTER' WHEN NOT m.has_directory_email THEN 'NO_DIRECTORY_EMAIL'
 ELSE 'CANDIDATE_MATCH' END AS identity_status
 FROM tokens n CROSS JOIN LATERAL (
 SELECT count(*) AS matches,coalesce(bool_or(EXISTS(SELECT 1 FROM public.sa_teacher_directory_22b d WHERE d.teacher_id=t.id AND lower(btrim(d.directory_email)) ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$')),false) AS has_directory_email
 FROM t WHERE n.name_key<>'' AND t.name_key=n.name_key
 ) m
), club_keys AS (
 SELECT club FROM a UNION SELECT club FROM c UNION SELECT club FROM ct
), club_audit AS (
 SELECT k.club,y.academic_year,
 (SELECT count(*) FROM a WHERE a.club=k.club AND a.year_label=y.academic_year) AS current_activity_rows,
 (SELECT count(*) FROM a WHERE a.club=k.club) AS all_activity_rows,
 (SELECT jsonb_agg(DISTINCT teacher_name) FROM a WHERE a.club=k.club AND a.year_label=y.academic_year) AS current_activity_teachers,
 (SELECT jsonb_agg(DISTINCT teacher_name) FROM ct WHERE ct.club=k.club) AS legacy_club_teachers,
 (SELECT count(*) FROM c WHERE c.club=k.club AND c.year_label=y.academic_year) AS current_roster_rows,
 (SELECT count(*) FROM c WHERE c.club=k.club AND c.year_label='(ไม่ระบุปี)') AS yearless_roster_rows,
 (SELECT count(*) FROM c WHERE c.club=k.club AND c.year_label=y.academic_year AND NOT EXISTS (SELECT 1 FROM master m WHERE m.card=c.card AND m.grade=c.grade AND m.room=c.room AND c.card<>'')) AS unmatched_current_rows
 FROM club_keys k CROSS JOIN yr y
), uniform_units AS (
 SELECT year_label,activity,grade,l1,l2,l3,count(*) AS roster_rows,
 count(DISTINCT nullif(card,'')) AS distinct_cards,
 count(*) FILTER (WHERE EXISTS (SELECT 1 FROM master m WHERE m.card=u.card AND m.grade=u.grade AND m.room=u.room AND u.card<>'')) AS active_class_matches
 FROM u GROUP BY 1,2,3,4,5,6
), uniform_summary AS (
 SELECT year_label,activity,grade,count(*) AS roster_rows,count(DISTINCT nullif(card,'')) AS distinct_cards,
 count(*) FILTER (WHERE lower(l1) IN ('','-','empty','null')) AS empty_level_1,
 count(*) FILTER (WHERE lower(l2) IN ('','-','empty','null')) AS empty_level_2,
 count(*) FILTER (WHERE lower(l3) IN ('','-','empty','null')) AS empty_level_3
 FROM u GROUP BY 1,2,3
), coverage AS (
 SELECT m.grade,y.academic_year,count(*) AS active_students,
 count(*) FILTER (WHERE q.n=0) AS no_current_uniform_row,
 count(*) FILTER (WHERE q.n=1) AS one_current_uniform_row,
 count(*) FILTER (WHERE q.n>1) AS multiple_current_uniform_rows,
 count(*) FILTER (WHERE q.n=0 AND q.unknown_year>0) AS only_yearless_or_other_year_needs_review
 FROM master m CROSS JOIN yr y CROSS JOIN LATERAL (
 SELECT count(*) FILTER (WHERE u.year_label=y.academic_year) AS n,
 count(*) FILTER (WHERE u.year_label<>y.academic_year) AS unknown_year
 FROM u WHERE m.card<>'' AND u.card=m.card AND u.grade=m.grade AND u.room=m.room
 ) q WHERE m.grade IN ('1','2','3') GROUP BY 1,2
), club_coverage AS (
 SELECT m.grade,y.academic_year,count(*) AS active_students,
 count(*) FILTER (WHERE q.n=0) AS no_current_club_row,
 count(*) FILTER (WHERE q.n=1) AS one_current_club_row,
 count(*) FILTER (WHERE q.n>1) AS multiple_current_club_rows
 FROM master m CROSS JOIN yr y CROSS JOIN LATERAL (
 SELECT count(*) AS n FROM c WHERE m.card<>'' AND c.card=m.card AND c.grade=m.grade AND c.room=m.room AND c.year_label=y.academic_year
 ) q GROUP BY 1,2
)
SELECT '00_SETTINGS' AS section,to_jsonb(s) AS detail FROM settings s
UNION ALL SELECT '01_UNIFORM_SUMMARY',to_jsonb(s) FROM uniform_summary s
UNION ALL SELECT '02_UNIFORM_UNITS',to_jsonb(s) FROM uniform_units s
UNION ALL SELECT '03_UNIFORM_COVERAGE',to_jsonb(s) FROM coverage s
UNION ALL SELECT '04_CLUBS',to_jsonb(s) FROM club_audit s
UNION ALL SELECT '05_CLUB_COVERAGE',to_jsonb(s) FROM club_coverage s
UNION ALL SELECT '06_TEACHER_ASSIGNMENT',to_jsonb(s)-'name_key' FROM teacher_audit s
ORDER BY 1,2;
