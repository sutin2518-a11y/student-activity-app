-- SA-39-PERF.4.2: registry diagnostic, academic year 2569.
-- Read only; no student names, codes or teacher emails in output.
-- One row per source-title key from group review / current membership,
-- plus registry orders with no linked source-title key.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '60s';
WITH
c AS (
  SELECT order_no, title, transcription_reviewed, is_active
  FROM public.sa_club_order_registry_24b WHERE academic_year='2569'
), g AS (
  SELECT source_title, suggested_order_no, suggestion_type, approved
  FROM public.sa_club_group_review_24b WHERE academic_year='2569'
), a AS (
  SELECT order_no, count(*) AS adviser_rows,
    count(*) FILTER (WHERE approved IS TRUE AND is_active IS TRUE) AS approved_active_adviser_rows,
    count(*) FILTER (WHERE approved IS TRUE AND is_active IS TRUE AND candidate_master_teacher_id IS NOT NULL) AS approved_linked_adviser_rows
  FROM public.sa_club_adviser_registry_24b WHERE academic_year='2569' GROUP BY order_no
), r AS (
  SELECT btrim(club_name::text) AS source_key, count(*) AS roster_rows,
    count(DISTINCT nullif(btrim(student_id::text),'')) AS distinct_student_codes
  FROM public.club_activities WHERE academic_year='2569' GROUP BY 1
), k AS (
  SELECT DISTINCT btrim(source_title::text) AS source_key FROM g
  UNION SELECT source_key FROM r
), d AS (
 SELECT k.source_key, g.source_title::text AS registered_source_title,
  g.suggested_order_no, g.suggestion_type::text AS suggestion_type,
  g.approved AS mapping_approved, c.order_no AS registry_order, c.title::text AS registry_title,
  c.transcription_reviewed, c.is_active AS club_active,
  coalesce(a.adviser_rows,0) AS adviser_rows,
  coalesce(a.approved_active_adviser_rows,0) AS approved_active_adviser_rows,
  coalesce(a.approved_linked_adviser_rows,0) AS approved_linked_adviser_rows,
  coalesce(r.roster_rows,0) AS roster_rows, coalesce(r.distinct_student_codes,0) AS distinct_student_codes,
  concat_ws('; ',
    CASE WHEN nullif(k.source_key,'') IS NULL THEN 'EMPTY_SOURCE_TITLE' END,
    CASE WHEN g.source_title IS NULL THEN 'NO_GROUP_REVIEW' END,
    CASE WHEN g.source_title IS NOT NULL AND g.approved IS DISTINCT FROM TRUE THEN 'MAPPING_NOT_APPROVED' END,
    CASE WHEN g.source_title IS NOT NULL AND g.suggested_order_no IS NULL THEN 'NO_SUGGESTED_ORDER' END,
    CASE WHEN g.suggested_order_no IS NOT NULL AND c.order_no IS NULL THEN 'ORDER_NOT_FOUND' END,
    CASE WHEN c.order_no IS NOT NULL AND c.is_active IS DISTINCT FROM TRUE THEN 'CLUB_INACTIVE' END,
    CASE WHEN c.order_no IS NOT NULL AND c.transcription_reviewed IS DISTINCT FROM TRUE THEN 'TITLE_NOT_REVIEWED' END,
    CASE WHEN c.order_no IS NOT NULL AND coalesce(a.approved_linked_adviser_rows,0)=0 THEN 'NO_APPROVED_LINKED_ADVISER' END,
    CASE WHEN coalesce(r.roster_rows,0)=0 THEN 'NO_CURRENT_ROSTER' END,
    CASE WHEN coalesce(r.roster_rows,0)>coalesce(r.distinct_student_codes,0) THEN 'DUPLICATE_OR_EMPTY_STUDENT_CODE' END,
    CASE WHEN (SELECT count(*) FROM g g2 WHERE btrim(g2.source_title::text) IS NOT DISTINCT FROM k.source_key)>1 THEN 'MULTIPLE_REVIEW_ROWS_FOR_SOURCE' END
  ) AS diagnostic_flags
 FROM k LEFT JOIN g ON btrim(g.source_title::text) IS NOT DISTINCT FROM k.source_key
 LEFT JOIN c ON c.order_no=g.suggested_order_no LEFT JOIN a ON a.order_no=c.order_no
 LEFT JOIN r ON r.source_key IS NOT DISTINCT FROM k.source_key
 UNION ALL
 SELECT NULL::text,NULL::text,NULL,NULL::text,NULL,c.order_no,c.title::text,c.transcription_reviewed,c.is_active,
 coalesce(a.adviser_rows,0),coalesce(a.approved_active_adviser_rows,0),coalesce(a.approved_linked_adviser_rows,0),0::bigint,0::bigint,
 'NO_GROUP_LINKED_TO_ORDER'::text
 FROM c LEFT JOIN a ON a.order_no=c.order_no WHERE NOT EXISTS (SELECT 1 FROM g WHERE g.suggested_order_no=c.order_no)
)
SELECT *, CASE WHEN diagnostic_flags='' THEN 'NO_FLAG_IN_THIS_AUDIT' ELSE 'REVIEW_REQUIRED' END AS audit_status
FROM d ORDER BY (diagnostic_flags=''), registry_order NULLS LAST, source_key NULLS LAST;
COMMIT;
