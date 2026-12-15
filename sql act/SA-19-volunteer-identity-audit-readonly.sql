-- Read-only aggregate audit. No student identifiers or names in output.
WITH profile_counts AS (
  SELECT btrim(student_id_card) AS card, count(*) AS n
  FROM public.profiles WHERE nullif(btrim(student_id_card),'') IS NOT NULL GROUP BY 1
), master_counts AS (
  SELECT btrim(student_id_card) AS card, count(*) AS n, min(id) AS master_id
  FROM public.student_database WHERE nullif(btrim(student_id_card),'') IS NOT NULL GROUP BY 1
), classified AS (
  SELECT v.id AS volunteer_record_id, v.student_id AS legacy_profile_id,
         s.id AS student_master_id,
         CASE
           WHEN v.student_id IS NULL THEN 'NO_LEGACY_PROFILE_ID'
           WHEN p.id IS NULL THEN 'PROFILE_NOT_FOUND'
           WHEN lower(btrim(coalesce(p.role,''))) <> 'student' THEN 'PROFILE_ROLE_NOT_STUDENT'
           WHEN nullif(btrim(p.student_id_card),'') IS NULL THEN 'PROFILE_CARD_MISSING'
           WHEN pc.n IS DISTINCT FROM 1::bigint THEN 'PROFILE_CARD_NOT_UNIQUE'
           WHEN mc.n IS NULL THEN 'MASTER_CARD_NOT_FOUND'
           WHEN mc.n <> 1 THEN 'MASTER_CARD_NOT_UNIQUE'
           WHEN nullif(btrim(p.full_name),'') IS NULL OR nullif(btrim(s.full_name),'') IS NULL
             OR regexp_replace(btrim(p.full_name),'[[:space:]]+',' ','g') IS DISTINCT FROM
                regexp_replace(btrim(s.full_name),'[[:space:]]+',' ','g') THEN 'NAME_REVIEW_REQUIRED'
           ELSE 'MATCHED'
         END AS match_status
  FROM public.volunteer_records v
  LEFT JOIN public.profiles p ON p.id=v.student_id
  LEFT JOIN profile_counts pc ON pc.card=btrim(p.student_id_card)
  LEFT JOIN master_counts mc ON mc.card=btrim(p.student_id_card)
  LEFT JOIN public.student_database s ON s.id=mc.master_id AND mc.n=1
)
SELECT 'SA24B1_BACKFILL_PREVIEW' AS status,
       count(*) AS legacy_records,
       count(*) FILTER (WHERE match_status='MATCHED') AS eligible_records,
       count(*) FILTER (WHERE match_status<>'MATCHED') AS review_records,
       coalesce((SELECT jsonb_object_agg(match_status,n) FROM
         (SELECT match_status,count(*) AS n FROM classified GROUP BY match_status) counts),'{}'::jsonb) AS breakdown
FROM classified;
