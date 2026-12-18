-- One aggregate row. Read-only, no names, emails or student IDs returned.
WITH roster AS (
 SELECT btrim(student_id_card) AS card, count(*) OVER (PARTITION BY btrim(student_id_card)) AS copies
 FROM public.student_database
 WHERE is_active AND regexp_replace(btrim(grade_level),'^ม[.]?\s*','')='4' AND btrim(classroom)='1'
), matches AS (
 SELECT r.*,
 (SELECT count(*) FROM public.profiles p WHERE btrim(p.student_id_card)=r.card) AS n,
 EXISTS(SELECT FROM public.profiles p WHERE p.student_id_card=r.card AND lower(btrim(p.role::text))='student'
 AND regexp_replace(btrim(p.grade_level),'^ม[.]?\s*','')='4' AND btrim(p.classroom)='1' AND p.id IS NOT NULL) AS fits
 FROM roster r
), checks AS (
 SELECT CASE WHEN coalesce(card,'')='' OR copies>1 THEN 'roster'
 WHEN n=0 THEN 'missing' WHEN n>1 THEN 'duplicate' WHEN NOT fits THEN 'conflict' ELSE 'matched' END AS result FROM matches
)
SELECT (SELECT relrowsecurity FROM pg_class WHERE oid='public.profiles'::regclass) AS profiles_rls,
 (SELECT relrowsecurity FROM pg_class WHERE oid='public.student_database'::regclass) AS master_rls,
 EXISTS(SELECT FROM pg_policy WHERE polrelid='public.profiles'::regclass AND polname='sa40e4b_self') AS self_policy_present,
 count(*) AS room_total,count(*) FILTER(WHERE result='matched') AS matched,
 count(*) FILTER(WHERE result='missing') AS no_profile_for_code,
 count(*) FILTER(WHERE result='duplicate') AS duplicate_profiles,
 count(*) FILTER(WHERE result='conflict') AS profile_mismatch,
 count(*) FILTER(WHERE result='roster') AS roster_issue
FROM checks;
