-- Read only: check the shared competition-wide settings; no personal data.
BEGIN READ ONLY;
WITH c AS (SELECT id FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569')
SELECT c.id AS competition_id,
       coalesce(cfg.enabled,false) AS auto_enabled,
       coalesce(cfg.include_participation,false) AS include_participation,
       cfg.template_id AS active_template_id,
       (SELECT max(t.id) FROM public.sports_cert_template_versions t WHERE t.competition_id=c.id) AS latest_template_id,
       (SELECT count(*) FROM public.sports_certificates_issued i JOIN public.sports_cert_official_numbers n ON n.certificate_id=i.id WHERE i.competition_id=c.id AND i.is_active AND i.revoked_at IS NULL) AS ready_documents,
       (SELECT count(*) FROM public.sports_certificates_issued i WHERE i.competition_id=c.id AND i.is_active AND i.revoked_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.sports_cert_official_numbers n WHERE n.certificate_id=i.id)) AS pending_documents
FROM c LEFT JOIN sports_cert_auto_594l_private.config cfg ON cfg.competition_id=c.id;
ROLLBACK;
