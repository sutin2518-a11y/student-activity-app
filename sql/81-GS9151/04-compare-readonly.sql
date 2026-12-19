-- GS 9.15. Read-only comparison across this database. No personal information returned.
-- Compare results at two quiet points. A concurrent legitimate publication can also change a digest.
-- Compare both row_count and fingerprint for each table. No permanent snapshot is saved.
SELECT 'sports_events' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_events AS r) AS q
UNION ALL
SELECT 'sports_matches' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_matches AS r) AS q
UNION ALL
SELECT 'sports_match_results' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_match_results AS r) AS q
UNION ALL
SELECT 'sports_football_matches' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_football_matches AS r) AS q
UNION ALL
SELECT 'sports_esports_matches' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_esports_matches AS r) AS q
UNION ALL
SELECT 'sports_boxing_draws' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_boxing_draws AS r) AS q
UNION ALL
SELECT 'sports_boxing_bouts' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_boxing_bouts AS r) AS q
UNION ALL
SELECT 'sports_ath_rounds' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_ath_rounds AS r) AS q
UNION ALL
SELECT 'sports_ath_people' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_ath_people AS r) AS q
UNION ALL
SELECT 'sports_event_results' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_event_results AS r) AS q
UNION ALL
SELECT 'sports_medals' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_medals AS r) AS q
UNION ALL
SELECT 'sports_certificate_results' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_certificate_results AS r) AS q
UNION ALL
SELECT 'sports_certificate_placements' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_certificate_placements AS r) AS q
UNION ALL
SELECT 'sports_certificate_event_settings' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_certificate_event_settings AS r) AS q
UNION ALL
SELECT 'sports_certificates_issued' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_certificates_issued AS r) AS q
UNION ALL
SELECT 'sports_cert_official_numbers' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_cert_official_numbers AS r) AS q
UNION ALL
SELECT 'sports_cert_number_ranges' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_cert_number_ranges AS r) AS q
ORDER BY table_name;
