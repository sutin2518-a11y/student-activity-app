-- READ ONLY. Export twice, compare deltas over comparable time windows.
-- Does not reset counters; does not measure log bytes or egress directly.
SELECT now() AS captured_at, queryid::text AS query_id, calls,
       round(total_exec_time::numeric,2) AS total_ms, rows AS total_rows,
       CASE
         WHEN query ILIKE '%sports_live_board_v1%' THEN 'live_board'
         WHEN query ILIKE '%sports_public_overview_counts%' THEN 'overview_counts'
         WHEN query ILIKE '%sports_ath_public%' THEN 'athletics_public'
         WHEN query ILIKE '%sports_boxing_public%' THEN 'boxing_public'
         WHEN query ILIKE '%sports_football_group_teams%' THEN 'football_group_teams'
         WHEN query ILIKE '%sports_football_matches%' THEN 'football_matches'
         WHEN query ILIKE '%sports_esports_group_teams%' THEN 'esports_group_teams'
         WHEN query ILIKE '%sports_esports_matches%' THEN 'esports_matches'
         WHEN query ILIKE '%sports_match_results%' THEN 'match_results'
         WHEN query ILIKE '%sports_event_results%' THEN 'event_results'
         WHEN query ILIKE '%sports_medals%' THEN 'medals'
         WHEN query ILIKE '%sports_matches%' THEN 'matches'
         WHEN query ILIKE '%sports_events%' THEN 'events'
         WHEN query ILIKE '%sports_schools%' THEN 'schools'
         WHEN query ILIKE '%sports_competitions%' THEN 'competition'
         ELSE 'other_sports_or_parade'
       END AS category
FROM extensions.pg_stat_statements
WHERE (query ILIKE '%sports_%' OR query ILIKE '%ckw_parade%')
  AND query NOT ILIKE '%pg_stat_statements%'
ORDER BY category, calls DESC, query_id;
