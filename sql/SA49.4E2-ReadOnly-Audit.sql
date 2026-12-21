-- SA-49.4E2 Read-only audit: safe to run after schema installation.
-- Returns aggregate numbers ONLY. Does not change year or student data.
SELECT c.academic_year AS active_year,
       (SELECT count(*) FROM public.student_database WHERE is_active IS TRUE) AS master_active_students,
       (SELECT count(*) FROM public.sa49_student_year_draft_batches) AS draft_batches,
       (SELECT count(*) FROM public.sa49_student_year_roster_drafts) AS draft_students
FROM public.sa_central_academic_year_config c WHERE c.id = 1;

SELECT b.source_year, b.target_year, b.source_count,
       b.continuing_count, b.graduating_count, b.status,
       (SELECT count(*) FROM public.sa49_student_year_roster_drafts r
         WHERE r.batch_id = b.id) AS roster_rows
FROM public.sa49_student_year_draft_batches b ORDER BY b.created_at DESC;

-- The current master is never updated by SA-49.4E2.
-- Actual annual promotion and class/room assignment remain disabled.
