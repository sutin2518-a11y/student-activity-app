-- SA-23: read-only roster year / scope reconciliation. No changes to data or privileges.
-- Output aggregate counts and unit labels only; no student names, cards, emails or profile identifiers.
WITH settings AS (
 SELECT count(DISTINCT nullif(btrim(academic_year),'')) AS year_count,
        min(nullif(btrim(academic_year),'')) AS academic_year
 FROM public.system_settings
), yr AS (SELECT academic_year FROM settings WHERE year_count=1),
m AS (
 SELECT id, btrim(coalesce(student_id_card,'')) AS card,
 regexp_replace(btrim(coalesce(grade_level,'')),'^ม[.]?\s*','') AS grade,
 btrim(coalesce(classroom,'')) AS room
 FROM public.student_database WHERE is_active IS TRUE
), c AS (
 SELECT id,btrim(coalesce(student_id,'')) AS card,btrim(coalesce(club_name,'')) AS club,
 regexp_replace(btrim(coalesce(grade_level,'')),'^ม[.]?\s*','') AS grade,
 btrim(coalesce(classroom,'')) AS room,
 coalesce(nullif(btrim(academic_year),''),'(ไม่ระบุปี)') AS year_label
 FROM public.club_activities
), a AS (
 SELECT id,btrim(coalesce(title,'')) AS club,
 coalesce(nullif(btrim(academic_year),''),'(ไม่ระบุปี)') AS year_label
 FROM public.activities WHERE category::text='CLUB'
), c_checked AS (
 SELECT c.*, 
 (SELECT count(*) FROM m WHERE c.card<>'' AND m.card=c.card) AS master_matches,
 (SELECT count(*) FROM m WHERE c.card<>'' AND m.card=c.card AND m.grade=c.grade AND m.room=c.room) AS class_matches,
 (SELECT count(*) FROM a,yr WHERE a.club=c.club AND a.year_label=yr.academic_year) AS current_catalog_matches
 FROM c
), c_years AS (
 SELECT year_label,count(*) AS roster_rows,count(DISTINCT nullif(card,'')) AS distinct_cards,
 count(*) FILTER(WHERE master_matches=1 AND class_matches=1) AS unique_master_class_rows,
 count(*) FILTER(WHERE master_matches=0) AS missing_master_rows,
 count(*) FILTER(WHERE master_matches>1) AS ambiguous_master_rows,
 count(*) FILTER(WHERE master_matches=1 AND class_matches<>1) AS class_mismatch_rows,
 count(*) FILTER(WHERE current_catalog_matches=1) AS unique_current_catalog_rows
 FROM c_checked GROUP BY 1
), c_clubs AS (
 SELECT year_label,club,count(*) AS roster_rows,count(DISTINCT nullif(card,'')) AS distinct_cards,
 count(*) FILTER(WHERE master_matches=1 AND class_matches=1) AS unique_master_class_rows,
 max(current_catalog_matches) AS current_catalog_matches
 FROM c_checked GROUP BY 1,2
), c_coverage AS (
 SELECT m.grade,c.year_label,count(DISTINCT m.id) AS active_master_students_with_row
 FROM m JOIN c ON m.card<>'' AND m.card=c.card AND m.grade=c.grade AND m.room=c.room
 GROUP BY 1,2
), u AS (
 SELECT id,btrim(coalesce(student_id_card,'')) AS card,btrim(coalesce(activity_name,'')) AS activity,
 regexp_replace(btrim(coalesce(grade_level,'')),'^ม[.]?\s*','') AS grade,
 btrim(coalesce(classroom,'')) AS room,
 coalesce(nullif(btrim(academic_year),''),'(ไม่ระบุปี)') AS year_label,
 btrim(coalesce(level_1,'')) AS l1,btrim(coalesce(level_2,'')) AS l2,btrim(coalesce(level_3,'')) AS l3
 FROM public.uniform_activities
), u_per_student AS (
 SELECT m.id,m.grade,m.room,count(u.id) AS roster_rows,
 count(DISTINCT jsonb_build_array(u.activity,u.l1,u.l2,u.l3)) FILTER(WHERE u.id IS NOT NULL) AS distinct_scopes,
 count(DISTINCT u.activity) FILTER(WHERE u.id IS NOT NULL) AS distinct_activities
 FROM m CROSS JOIN yr
 LEFT JOIN u ON m.card<>'' AND m.card=u.card AND m.grade=u.grade AND m.room=u.room AND u.year_label=yr.academic_year
 WHERE m.grade IN ('1','2','3')
 GROUP BY 1,2,3
), u_class_review AS (
 SELECT grade,room,count(*) AS active_students,
 count(*) FILTER(WHERE roster_rows=0) AS missing_roster,
 count(*) FILTER(WHERE roster_rows>1) AS multiple_roster,
 count(*) FILTER(WHERE roster_rows>1 AND distinct_scopes=1) AS multiple_same_raw_scope,
 count(*) FILTER(WHERE distinct_scopes>1 AND distinct_activities=1) AS multiple_raw_units_same_activity,
 count(*) FILTER(WHERE distinct_activities>1) AS multiple_activities
 FROM u_per_student GROUP BY 1,2
), teacher_scopes AS (
 SELECT btrim(coalesce(activity_name,'')) AS activity,
 regexp_replace(btrim(coalesce(grade_level,'')),'^ม[.]?\s*','') AS grade,
 btrim(coalesce(group_no,'')) AS group_no,btrim(coalesce(division_no,'')) AS division_no,
 count(*) AS assignment_rows
 FROM public.uniform_teachers GROUP BY 1,2,3,4
), a_years AS (
 SELECT year_label,count(*) AS catalog_rows,count(DISTINCT nullif(club,'')) AS distinct_titles,
 count(*) FILTER(WHERE club='') AS missing_title_rows
 FROM a GROUP BY 1
)
SELECT '00_SETTINGS' AS section,to_jsonb(s) AS detail FROM settings s
UNION ALL SELECT '01_CLUB_ROSTER_YEARS',to_jsonb(s) FROM c_years s
UNION ALL SELECT '02_CLUB_ROSTER_BY_TITLE_YEAR',to_jsonb(s) FROM c_clubs s
UNION ALL SELECT '03_CLUB_COVERAGE_BY_YEAR',to_jsonb(s) FROM c_coverage s
UNION ALL SELECT '04_UNIFORM_CLASS_REVIEW',to_jsonb(s) FROM u_class_review s
UNION ALL SELECT '05_UNIFORM_TEACHER_SCOPES_YEAR_UNSPECIFIED',to_jsonb(s) FROM teacher_scopes s
UNION ALL SELECT '06_CLUB_CATALOG_YEARS',to_jsonb(s) FROM a_years s
ORDER BY 1,2;
