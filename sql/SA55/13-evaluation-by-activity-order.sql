-- SA55.10.2: นับการประเมิน นศท. ตามลำดับกิจกรรมที่ผ่านจริง ไม่ใช่วันที่แบ่งเทอม
-- Apply AFTER sql/SA55/11-semester-evaluation.sql from SA55.10.
-- No deletes, updates to records, or data reimports. Only replaces the progress function.
-- Back up the Supabase database first.
BEGIN;
CREATE OR REPLACE FUNCTION public.sa_rotc_term_progress(p_year text,p_codes text[])
RETURNS TABLE(student_code text, term1_total integer,term2_total integer,
  term1_counted integer,term2_counted integer,term1_extra integer,term2_extra integer,
  term1_minutes bigint,term2_minutes bigint,unassigned_total integer,
  term1_passed boolean,term2_passed boolean,year_passed boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
WITH codes AS (
  SELECT DISTINCT unnest(p_codes) AS student_code
), eligible AS (
  SELECT v.student_code,v.id,v.activity_id,v.activity_date,v.activity_name,v.location,v.created_at,
         coalesce(v.minutes_awarded,v.minutes_requested,0)::bigint AS earned_minutes,
         CASE WHEN v.activity_id IS NOT NULL THEN 'ACT:'||v.activity_id::text
              ELSE 'SELF:'||md5(concat_ws('|',coalesce(v.activity_date::text,''),
                lower(trim(coalesce(v.activity_name,''))),lower(trim(coalesce(v.location,''))))) END AS dedup_key
  FROM public.sa_rotc_volunteers v
  JOIN codes c ON c.student_code=v.student_code
  WHERE v.academic_year=p_year AND v.pre_status='APPROVED' AND v.post_status='PASSED'
    AND coalesce(v.minutes_awarded,v.minutes_requested,0)>0
), distinct_approved AS (
  -- Same announced activity, or identical self-reported date/name/location, is counted just once PER YEAR.
  SELECT DISTINCT ON (student_code,dedup_key) *
  FROM eligible
  ORDER BY student_code,dedup_key,activity_date NULLS LAST,created_at NULLS LAST,id
), ranked AS (
  SELECT a.*,
         row_number() OVER (PARTITION BY a.student_code
           ORDER BY a.activity_date NULLS LAST,a.created_at NULLS LAST,a.id) AS activity_no
  FROM distinct_approved a
), progress AS (
  SELECT student_code,
    count(*) FILTER (WHERE activity_no BETWEEN 1 AND 5)::integer AS first_five,
    count(*) FILTER (WHERE activity_no BETWEEN 6 AND 10)::integer AS second_five,
    count(*) FILTER (WHERE activity_no > 10)::integer AS extra_count,
    coalesce(sum(earned_minutes) FILTER (WHERE activity_no BETWEEN 1 AND 5),0)::bigint AS minutes_first,
    coalesce(sum(earned_minutes) FILTER (WHERE activity_no BETWEEN 6 AND 10),0)::bigint AS minutes_second
  FROM ranked GROUP BY student_code
)
SELECT c.student_code,
  coalesce(p.first_five,0),coalesce(p.second_five,0),
  coalesce(p.first_five,0),coalesce(p.second_five,0),
  0::integer,coalesce(p.extra_count,0),
  coalesce(p.minutes_first,0),coalesce(p.minutes_second,0),
  0::integer,
  coalesce(p.first_five,0)=5,coalesce(p.second_five,0)=5,
  (coalesce(p.first_five,0)=5 AND coalesce(p.second_five,0)=5)
FROM codes c LEFT JOIN progress p USING(student_code);
$$;
REVOKE ALL ON FUNCTION public.sa_rotc_term_progress(text,text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa_rotc_term_progress(text,text[]) TO service_role;
COMMIT;
