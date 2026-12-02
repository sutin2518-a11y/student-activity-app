-- READ ONLY. Run before and after deployment, export each result as CSV.
-- Use the same project and similar observation windows; do not reset counters.
-- These are cumulative SQL execution counts, NOT bytes of logs/egress.
SELECT now() AS captured_at,
       queryid::text AS query_id,
       calls,
       round(total_exec_time::numeric,2) AS total_ms,
       rows AS total_rows,
       CASE
         WHEN query ILIKE '%sports_cert_context%' THEN 'certificate_context'
         WHEN query ILIKE '%sports_central_cert_my_access%' THEN 'central_certificate_access'
         WHEN query ILIKE '%sports_ath_menu_my_access_v1%' THEN 'athletics_menu_access'
         WHEN query ILIKE '%sports_school_information_menus%' THEN 'information_menus'
         WHEN query ILIKE '%sports_live_board_v1%' THEN 'live_board'
         WHEN query ILIKE '%sports_ath_private%' THEN 'athletics_private'
         WHEN query ILIKE '%sports_ath_public_results%' THEN 'athletics_results'
         WHEN query ILIKE '%sports_ath_sync_registered_v1%' THEN 'athletics_sync'
         WHEN query ILIKE '%sports_ath_registered_counts_v1%' THEN 'athletics_counts'
         WHEN query ILIKE '%sports_ath_registration_gaps_v1%' THEN 'athletics_gaps'
         WHEN query ILIKE '%sports_ath_public%' THEN 'athletics_public'
         ELSE 'other_sports_or_parade'
       END AS category
FROM extensions.pg_stat_statements
WHERE (query ILIKE '%sports_%' OR query ILIKE '%ckw_parade%')
  AND query NOT ILIKE '%pg_stat_statements%'
ORDER BY category, calls DESC, query_id;
