-- v33.59.4j: read-only report RPC. No competition data writes.
BEGIN;
CREATE OR REPLACE FUNCTION public.sports_mc_awards_export_594j(p_comp uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE payload jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.sports_stage3_admin(p_comp),false) THEN
  RAISE EXCEPTION 'ไม่มีสิทธิ์ดาวน์โหลดผลรางวัล' USING ERRCODE='42501';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.sports_competitions c WHERE c.id=p_comp AND c.slug='phayao-secondary-group-sports-2569') THEN
  RAISE EXCEPTION 'ไม่พบการแข่งขันที่รองรับ';
 END IF;
 WITH published_awards AS (
  SELECT ev.id AS event_id,ev.event_code,ev.sport_name AS event_name,
   split_part(ev.event_code,'-',2) AS sport_code,p.rank,p.slot,sc.name AS school_name
  FROM public.sports_certificate_results r
  JOIN public.sports_events ev ON ev.id=r.event_id AND ev.competition_id=r.competition_id
  JOIN public.sports_certificate_placements p ON p.event_id=ev.id AND p.competition_id=ev.competition_id
  JOIN public.sports_entries en ON en.id=p.entry_id AND en.event_id=ev.id AND en.competition_id=ev.competition_id
  JOIN public.sports_schools sc ON sc.id=en.school_id
  WHERE r.competition_id=p_comp AND r.status='published' AND p.rank BETWEEN 1 AND 3
 ), report AS (
  SELECT event_id,event_code,event_name,sport_code,
   coalesce(max(school_name) FILTER (WHERE rank=1 AND slot=1),'') AS first_school,
   coalesce(max(school_name) FILTER (WHERE rank=2 AND slot=1),'') AS second_school,
   coalesce(max(school_name) FILTER (WHERE rank=3 AND slot=1),'') AS third_school,
   coalesce(max(school_name) FILTER (WHERE rank=3 AND slot=2),'') AS joint_third_school
  FROM published_awards GROUP BY event_id,event_code,event_name,sport_code
 ) SELECT coalesce(jsonb_agg(to_jsonb(report) ORDER BY event_code,event_name,event_id),'[]'::jsonb) INTO payload FROM report;
 RETURN jsonb_build_object('exported_at',statement_timestamp(),'rows',payload);
END $fn$;
REVOKE ALL ON FUNCTION public.sports_mc_awards_export_594j(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sports_mc_awards_export_594j(uuid) TO authenticated;
SELECT 'READY_MC_AWARDS_594J' AS outcome;
COMMIT;
