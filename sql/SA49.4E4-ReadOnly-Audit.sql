-- SA-49.4E4 read-only audit: aggregate counts, no student PII, no database changes.
SELECT c.academic_year AS active_year, c.academic_year + 1 AS target_year
FROM public.sa_central_academic_year_config c WHERE c.id=1;

SELECT b.target_year, b.source_year, b.source_count, b.continuing_count, b.graduating_count,
  b.status AS batch_status, (SELECT count(*) FROM public.sa49_student_year_roster_drafts r WHERE r.target_year=b.target_year) AS roster_rows,
  (SELECT count(*) FROM public.sa49_year_placement_drafts p WHERE p.target_year=b.target_year) AS decisions_including_new
FROM public.sa49_student_year_draft_batches b ORDER BY b.target_year DESC LIMIT 5;

SELECT r.target_year, r.status AS review_status, r.placement_revision AS reviewed_revision,
  p.revision AS current_revision, (r.placement_revision=p.revision) AS revision_unchanged,
  (r.placement_fingerprint=public.sa49e4_placement_fingerprint(r.target_year)) AS content_unchanged,
  r.submitted_at, r.approved_at
FROM public.sa49_year_roster_reviews r
LEFT JOIN public.sa49_year_placement_revisions p ON p.target_year=r.target_year
ORDER BY r.target_year DESC LIMIT 5;

SELECT e.target_year, e.action, e.placement_revision, e.occurred_at
FROM public.sa49_year_roster_review_events e ORDER BY e.id DESC LIMIT 15;
