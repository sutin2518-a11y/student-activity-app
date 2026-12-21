-- SA-49.4E3: READ-ONLY summary for target 2570. Never returns student PII.
SELECT c.academic_year AS active_year, b.target_year, b.source_count,
       (SELECT count(*) FROM public.sa49_student_year_roster_drafts r WHERE r.target_year=b.target_year) AS source_draft_rows,
       (SELECT count(*) FROM public.sa49_year_placement_drafts p WHERE p.target_year=b.target_year) AS reviewed_rows,
       (SELECT count(*) FROM public.sa49_year_placement_drafts p WHERE p.target_year=b.target_year AND p.placement_status='enrolled') AS enrolled_rows,
       (SELECT count(*) FROM public.sa49_year_placement_drafts p WHERE p.target_year=b.target_year AND p.source_kind='new') AS new_entrant_rows,
       (SELECT count(*) FROM public.sa49_year_placement_drafts p WHERE p.target_year=b.target_year AND p.placement_status='transferred_out') AS transferred_out_rows,
       (SELECT count(*) FROM public.sa49_year_placement_drafts p WHERE p.target_year=b.target_year AND p.placement_status='not_continuing') AS not_continuing_rows,
       (SELECT count(*) FROM public.sa49_year_placement_drafts p WHERE p.target_year=b.target_year AND p.placement_status='graduated') AS graduated_rows,
       COALESCE((SELECT revision FROM public.sa49_year_placement_revisions r WHERE r.target_year=b.target_year),0) AS revision,
       'DRAFT_ONLY_NO_YEAR_SWITCH' AS status
FROM public.sa49_student_year_draft_batches b
CROSS JOIN public.sa_central_academic_year_config c
WHERE b.target_year = 2570 AND c.id=1;

SELECT target_grade, target_room, count(*) AS pupils,
  min(target_roll_no) AS first_roll_no, max(target_roll_no) AS last_roll_no
FROM public.sa49_year_placement_drafts
WHERE target_year=2570 AND placement_status='enrolled'
GROUP BY target_grade,target_room
ORDER BY target_grade,target_room;
