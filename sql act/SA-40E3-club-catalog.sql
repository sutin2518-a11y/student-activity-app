-- Read-only reporting RPC; no change to enrollment, rules or existing actions.
BEGIN;
CREATE OR REPLACE FUNCTION public.sa40e3_catalog()
RETURNS TABLE(order_no integer, club_name text, adviser_count bigint, member_count bigint, capacity integer, vacancy integer, condition_text text, confirmed boolean, mapping_pending boolean, choices jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
WITH clubs AS (
 SELECT c.order_no,c.title,c.transcription_reviewed FROM public.sa_club_order_registry_24b c WHERE c.academic_year='2569' AND c.is_active
), groups AS (
 SELECT g.suggested_order_no AS ord,g.source_title, (g.approved AND c.transcription_reviewed AND btrim(g.source_title)<>'' AND (g.suggestion_type='REVIEW_ALIAS' OR (g.suggestion_type='EXACT_TITLE' AND lower(regexp_replace(btrim(g.source_title),'[[:space:]]+',' ','g'))=lower(regexp_replace(btrim(c.title),'[[:space:]]+',' ','g'))))) AS ready
 FROM public.sa_club_group_review_24b g JOIN clubs c ON c.order_no=g.suggested_order_no WHERE g.academic_year='2569'
), advisers AS (
 SELECT a.order_no,count(DISTINCT a.candidate_master_teacher_id) AS n FROM public.sa_club_adviser_registry_24b a WHERE a.academic_year='2569' AND a.is_active AND a.approved AND a.review_status='ADMIN_CONFIRMED' AND a.candidate_master_teacher_id IS NOT NULL GROUP BY a.order_no
), members AS (
 SELECT g.ord,count(DISTINCT nullif(btrim(r.student_id::text),'')) AS n FROM groups g JOIN public.club_activities r ON btrim(r.club_name)=g.source_title AND r.academic_year='2569' WHERE g.ready GROUP BY g.ord
), catalog AS (SELECT * FROM public.sa39g_club_catalog()), base AS (
 SELECT c.order_no,c.title,coalesce(a.n,0) AS teachers,coalesce(m.n,0) AS members,
 (CASE WHEN coalesce(r.confirmed,false) AND r.registry_title=c.title AND r.capacity_override IS NOT NULL THEN r.capacity_override ELSE coalesce(a.n,0)*20 END)::integer AS cap,
 CASE WHEN r.confirmed AND r.registry_title=c.title THEN r.condition_text ELSE NULL END AS rule,
 coalesce(r.confirmed AND r.registry_title=c.title,false) AS verified,
 (NOT c.transcription_reviewed OR NOT EXISTS(SELECT 1 FROM groups g WHERE g.ord=c.order_no AND g.ready) OR EXISTS(SELECT 1 FROM groups g WHERE g.ord=c.order_no AND g.ready IS NOT TRUE)) AS pending,
 coalesce((SELECT jsonb_agg(jsonb_build_object('order_no',k.order_no,'source_title',k.source_title,'club_name',k.club_name) ORDER BY k.source_title) FROM catalog k WHERE k.order_no=c.order_no),'[]'::jsonb) AS opts
 FROM clubs c LEFT JOIN advisers a ON a.order_no=c.order_no LEFT JOIN members m ON m.ord=c.order_no LEFT JOIN public.sa40e2_club_rules r ON r.academic_year='2569' AND r.order_no=c.order_no
)
SELECT b.order_no::integer,b.title::text,b.teachers,b.members,b.cap,CASE WHEN b.pending OR b.teachers=0 THEN NULL ELSE greatest(0,b.cap-b.members)::integer END,b.rule,b.verified,b.pending,b.opts FROM base b ORDER BY b.title,b.order_no;
$$;
REVOKE ALL ON FUNCTION public.sa40e3_catalog() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa40e3_catalog() TO service_role;
COMMIT;
SELECT 'READY_SA40E3_CATALOG' AS status;
