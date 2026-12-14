-- SA 2.4A Hotfix 2. Read-only aggregate diagnostic; no names, emails, student IDs or UUIDs in output.
-- Run in Supabase SQL Editor only if roster matching still needs investigation.
WITH uniform_roster AS (
 SELECT btrim(activity_name::text) AS activity,
        regexp_replace(btrim(grade_level::text),'^ม[.]?\s*','') AS grade,
        btrim(level_1::text) AS group_label,btrim(level_2::text) AS division_label,
        btrim(student_id_card::text) AS card,btrim(classroom::text) AS room
 FROM public.uniform_activities
), uniform_audit AS (
 SELECT u.activity,u.grade,u.group_label,u.division_label,count(*) AS total,
 count(*) FILTER (WHERE EXISTS (SELECT 1 FROM public.student_database s WHERE s.is_active IS TRUE AND btrim(s.student_id_card::text)=u.card)) AS active_id_matches,
 count(*) FILTER (WHERE EXISTS (SELECT 1 FROM public.student_database s WHERE s.is_active IS TRUE AND btrim(s.student_id_card::text)=u.card AND regexp_replace(btrim(s.grade_level::text),'^ม[.]?\s*','')=u.grade AND btrim(s.classroom::text)=u.room)) AS active_class_matches
 FROM uniform_roster u GROUP BY 1,2,3,4
), student_roster AS (
 SELECT btrim(student_id_card::text) AS card,regexp_replace(btrim(grade_level::text),'^ม[.]?\s*','') AS grade,btrim(classroom::text) AS room
 FROM public.student_database WHERE is_active IS TRUE
), profile_audit AS (
 SELECT s.grade,s.room,count(*) AS total,
 count(*) FILTER (WHERE p.n=0) AS missing_profile,
 count(*) FILTER (WHERE p.n>1) AS duplicate_profile,
 count(*) FILTER (WHERE p.n=1 AND p.valid=0) AS role_or_room_mismatch,
 count(*) FILTER (WHERE p.n=1 AND p.valid=1) AS matching_profile
 FROM student_roster s CROSS JOIN LATERAL (
 SELECT count(*) AS n,count(*) FILTER (WHERE lower(btrim(p.role::text))='student' AND regexp_replace(btrim(p.grade_level::text),'^ม[.]?\s*','')=s.grade AND btrim(p.classroom::text)=s.room) AS valid
 FROM public.profiles p WHERE s.card<>'' AND btrim(p.student_id_card::text)=s.card
 ) p GROUP BY 1,2
)
SELECT 'UNIFORM_ROSTER' AS section,to_jsonb(u) AS detail FROM uniform_audit u
UNION ALL
SELECT 'UNIFORM_ASSIGNMENTS',jsonb_build_object('activity',btrim(activity_name::text),'grade',btrim(grade_level::text),'group_label',btrim(group_no::text),'division_label',btrim(division_no::text),'total',count(*)) FROM public.uniform_teachers GROUP BY btrim(activity_name::text),btrim(grade_level::text),btrim(group_no::text),btrim(division_no::text)
UNION ALL SELECT 'VOLUNTEER_PROFILE',to_jsonb(p) FROM profile_audit p
ORDER BY 1,2;
