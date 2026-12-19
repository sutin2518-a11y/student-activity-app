-- GS 9.15.1  •  ตรวจค่าก่อนติดตั้งจาก CSV วันที่ 18 ธันวาคม 2569
-- อ่านอย่างเดียวในฐานข้อมูลเดิม ใช้คำสั่งนี้ทั้งไฟล์ใน Supabase SQL Editor
-- MATCH_17_OF_17 หมายถึงจำนวนแถวและค่าตรวจสอบตรงกันทุกตาราง
-- REVIEW_CHANGES ให้ดูรายการที่ต่างกัน ตรวจงานอื่นในช่วงเดียวกันก่อนสรุปสาเหตุ
-- ไฟล์นี้มีเฉพาะค่าตรวจสอบ ไม่สามารถใช้คืนข้อมูลได้
WITH baseline(table_name, row_count, fingerprint) AS (
  VALUES
    ('sports_ath_people', 482::bigint, '5d0e8d60a1f80dd5c143590ec9cd1970'),
    ('sports_ath_rounds', 84::bigint, 'd94e63cd7f2df8bcdc0766013450c8d6'),
    ('sports_boxing_bouts', 0::bigint, 'd41d8cd98f00b204e9800998ecf8427e'),
    ('sports_boxing_draws', 0::bigint, 'd41d8cd98f00b204e9800998ecf8427e'),
    ('sports_cert_number_ranges', 1::bigint, 'a0dcc9ca4d9fcc3adb38d7e9bc4c84ed'),
    ('sports_cert_official_numbers', 3773::bigint, '08685650d5c8047f58d3666b87512db8'),
    ('sports_certificate_event_settings', 112::bigint, '5b369a4f5f8ca86503cd19042a05e710'),
    ('sports_certificate_placements', 289::bigint, '89f3c73eaaa5b6c499d7e908d5b46458'),
    ('sports_certificate_results', 86::bigint, 'e925a29d7298f6f0bd7d640ab9724630'),
    ('sports_certificates_issued', 3782::bigint, '870acf852f5cd93668977fd7c839a4f2'),
    ('sports_esports_matches', 67::bigint, 'e63ab1b52baf77214a0740f7955c0039'),
    ('sports_event_results', 289::bigint, 'f0f44b934dd414f68a1ec9fcf74493b9'),
    ('sports_events', 120::bigint, 'c8511b542e2adac410ae2356d539f784'),
    ('sports_football_matches', 489::bigint, 'ebe07d180e7c6c78783ebc1f05c19364'),
    ('sports_match_results', 0::bigint, 'd41d8cd98f00b204e9800998ecf8427e'),
    ('sports_matches', 0::bigint, 'd41d8cd98f00b204e9800998ecf8427e'),
    ('sports_medals', 289::bigint, 'c12013ffbbedd1555fe5a3f8d10f5571')
), current_state AS (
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
), verification AS (
  SELECT coalesce(b.table_name,c.table_name) AS table_name,
         b.row_count AS original_rows, c.row_count AS current_rows,
         CASE WHEN b.table_name IS NULL THEN 'UNEXPECTED_TABLE'
              WHEN c.table_name IS NULL THEN 'MISSING_TABLE'
              WHEN b.row_count IS DISTINCT FROM c.row_count THEN 'ROW_COUNT_CHANGED'
              WHEN b.fingerprint IS DISTINCT FROM c.fingerprint THEN 'CONTENT_CHANGED'
              ELSE 'MATCH' END AS comparison
    FROM baseline b FULL JOIN current_state c USING (table_name)
)
SELECT CASE WHEN count(*) OVER ()=17 AND bool_and(comparison='MATCH') OVER ()
            THEN 'MATCH_17_OF_17' ELSE 'REVIEW_CHANGES' END AS overall_status,
       table_name, comparison, original_rows, current_rows
FROM verification
ORDER BY (comparison='MATCH'),table_name;
