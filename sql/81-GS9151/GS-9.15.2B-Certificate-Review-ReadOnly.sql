-- GS 9.15.2B | ตรวจเกียรติบัตรและทะเบียนเลข เทียบข้อมูล 18 ธันวาคม 2569
-- รันทั้งไฟล์ใน Supabase SQL Editor โครงการเดิม เป็นคำสั่ง SELECT เดียว
-- ไม่เปลี่ยนแปลงข้อมูล ไม่จัดสรรเลข และไม่แสดงชื่อผู้รับ อีเมล หรือ QR
-- สามแถวแรกแสดงเกียรติบัตร เลขทะเบียน และช่วงเลข อีก 14 แถวตรวจข้อมูลการแข่งขัน
-- MATCH ตรงกับข้อมูลเดิมทั้งหมด
-- OLD_SET_MATCH ข้อมูลชุดเดิมตรงกัน พบแถวเพิ่ม
-- END_EXTENDED ค่าชุดเดิมตรงกันเมื่อเทียบโดยใช้เลขปลายช่วงก่อนเลขใหม่ชุดแรก
-- REVIEW ยังยืนยันไม่ได้ว่าข้อมูลเดิมครบ อาจเกิดจากลำดับแถวหรือการตั้งค่าเวลาที่ต่างกัน
-- FEWER_ROWS จำนวนแถวลดลง ต้องตรวจสอบก่อนดำเนินการ
-- เวลาแสดงเป็นเวลาประเทศไทย ไม่ใช้เวลาเพื่อตัดสินว่าแถวไหนเป็นข้อมูลเดิม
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

), docs AS (
 SELECT i.id, i.issued_at, i.is_active, i.revoked_at, i.replaces_id,
        row_number() OVER (ORDER BY i.id) AS pos,
        md5(to_jsonb(i)::text) AS digest
 FROM public.sports_certificates_issued AS i
), nums AS (
 SELECT n.certificate_id,n.range_id,n.year_be,n.number_no,n.allocated_at,
        row_number() OVER (ORDER BY n.year_be,n.number_no,n.certificate_id) AS pos,
        row_number() OVER (ORDER BY n.allocated_at,n.year_be,n.number_no,n.certificate_id) AS time_pos,
        md5(to_jsonb(n)::text) AS digest
 FROM public.sports_cert_official_numbers AS n
), spans AS (
 SELECT r.id,r.first_no,r.last_no,r.created_at,r.year_be,r.competition_id,
        row_number() OVER (ORDER BY r.id) AS pos,
        md5(to_jsonb(r)::text) AS digest
 FROM public.sports_cert_number_ranges r
), bounds AS (
 SELECT max(row_count) FILTER (WHERE table_name='sports_certificates_issued') AS d,
        max(row_count) FILTER (WHERE table_name='sports_cert_official_numbers') AS n,
        max(row_count) FILTER (WHERE table_name='sports_cert_number_ranges') AS r
 FROM baseline
), prior AS (
 SELECT 'sports_certificates_issued' AS table_name,
   md5(coalesce(string_agg(digest,'' ORDER BY digest) FILTER (WHERE pos<=b.d),'')) AS old_digest,
   min(issued_at) FILTER (WHERE pos>b.d) AS tail_start, max(issued_at) AS latest
 FROM docs CROSS JOIN bounds b
 UNION ALL
 SELECT 'sports_cert_official_numbers',
   md5(coalesce(string_agg(digest,'' ORDER BY digest) FILTER (WHERE pos<=b.n),'')),
   min(allocated_at) FILTER (WHERE pos>b.n), max(allocated_at)
 FROM nums CROSS JOIN bounds b
 UNION ALL
 SELECT 'sports_cert_number_ranges',
   md5(coalesce(string_agg(digest,'' ORDER BY digest) FILTER (WHERE pos<=b.r),'')),
   min(created_at) FILTER (WHERE pos>b.r), max(created_at)
 FROM spans CROSS JOIN bounds b
), verified_numbers AS (
 SELECT b.fingerprint=p.old_digest AS old_by_number,
    b.fingerprint=(SELECT md5(coalesce(string_agg(digest,'' ORDER BY digest) FILTER (WHERE time_pos<=k.n),'')) FROM nums CROSS JOIN bounds k) AS old_by_time
 FROM baseline b JOIN prior p USING(table_name)
 WHERE b.table_name='sports_cert_official_numbers'
), boundary AS (
 SELECT s.id,min(n.number_no)-1 AS previous_end
 FROM spans s JOIN nums n ON n.range_id=s.id AND n.year_be=s.year_be
 CROSS JOIN bounds k CROSS JOIN verified_numbers v
 WHERE k.r=1 AND v.old_by_number AND n.pos>k.n AND s.pos=1
 GROUP BY s.id,s.first_no,s.last_no
 HAVING min(n.number_no)-1 BETWEEN s.first_no AND s.last_no-1
), end_check AS (
 -- ทดสอบขอบเขตที่คำนวณจากเลขแรกที่เพิ่มมาในหน่วยความจำของ SELECT เท่านั้น
 SELECT x.previous_end FROM public.sports_cert_number_ranges r
 JOIN boundary x ON x.id=r.id
 JOIN baseline b ON b.table_name='sports_cert_number_ranges'
 WHERE (SELECT count(*) FROM spans)=1
   AND md5(md5((to_jsonb(r) || jsonb_build_object('last_no',x.previous_end))::text))=b.fingerprint
), audit AS (
 SELECT b.table_name,b.row_count AS original_rows,c.row_count AS current_rows,c.fingerprint,
    CASE WHEN b.row_count=c.row_count AND b.fingerprint=c.fingerprint THEN 'MATCH'
         WHEN c.row_count<b.row_count THEN 'FEWER_ROWS'
         WHEN c.row_count>b.row_count AND b.fingerprint=p.old_digest THEN 'OLD_SET_MATCH'
         WHEN b.table_name='sports_cert_official_numbers' AND c.row_count>b.row_count AND v.old_by_time THEN 'OLD_SET_MATCH_BY_TIME'
         WHEN b.table_name='sports_cert_number_ranges' AND EXISTS(SELECT 1 FROM end_check) THEN 'END_EXTENDED'
         ELSE 'REVIEW' END AS finding,
    CASE WHEN b.table_name='sports_cert_official_numbers' AND NOT v.old_by_number AND v.old_by_time
         THEN (SELECT min(allocated_at) FROM nums WHERE time_pos>b.row_count)
         ELSE p.tail_start END AS tail_start,p.latest
 FROM baseline b JOIN current_state c USING(table_name) LEFT JOIN prior p USING(table_name)
 CROSS JOIN verified_numbers v
), checks AS (
 SELECT 'sports_certificates_issued' AS table_name,
   jsonb_build_object(
     'active',count(*) FILTER(WHERE is_active AND revoked_at IS NULL),
     'revoked',count(*) FILTER(WHERE revoked_at IS NOT NULL),
     'inactive',count(*) FILTER(WHERE NOT is_active),
     'last_revoked_th', to_char(max(revoked_at) AT TIME ZONE 'Asia/Bangkok','YYYY-MM-DD HH24:MI:SS'),
     'replacement_records',count(*) FILTER(WHERE replaces_id IS NOT NULL),
     'active_without_official_number', count(*) FILTER(WHERE is_active AND revoked_at IS NULL AND n.certificate_id IS NULL)
   ) AS detail
 FROM docs d LEFT JOIN nums n ON n.certificate_id=d.id
 UNION ALL
 SELECT 'sports_cert_official_numbers',
   jsonb_build_object(
     'lowest',min(n.number_no),'highest',max(n.number_no),
     'duplicate_year_number',count(*)-count(DISTINCT(n.year_be,n.number_no)),
     'orphan_numbers',count(*) FILTER(WHERE i.id IS NULL),
     'invalid_range',count(*) FILTER(WHERE r.id IS NULL OR r.year_be<>n.year_be OR n.number_no NOT BETWEEN r.first_no AND r.last_no OR r.competition_id<>i.competition_id),
     'shared_registry_present',to_regclass('public.sports_cert_number_claims_594l8b') IS NOT NULL
   )
 FROM nums n LEFT JOIN public.sports_certificates_issued i ON i.id=n.certificate_id LEFT JOIN spans r ON r.id=n.range_id
 UNION ALL
 SELECT 'sports_cert_number_ranges',
   jsonb_build_object(
     'confirmed_previous_end',(SELECT previous_end FROM end_check),
     'current_ranges',jsonb_agg(jsonb_build_object('year',year_be,'first',first_no,'last',last_no) ORDER BY id)
   )
 FROM spans
)
SELECT CASE a.table_name
         WHEN 'sports_certificates_issued' THEN 'issued'
         WHEN 'sports_cert_official_numbers' THEN 'numbers'
         WHEN 'sports_cert_number_ranges' THEN 'ranges'
         ELSE replace(a.table_name,'sports_','') END AS item,
       a.original_rows AS before_rows, a.current_rows AS now_rows,
       a.current_rows-a.original_rows AS delta, a.finding,
       to_char(a.tail_start AT TIME ZONE 'Asia/Bangkok','YYYY-MM-DD HH24:MI:SS') AS first_extra_th,
       to_char(a.latest AT TIME ZONE 'Asia/Bangkok','YYYY-MM-DD HH24:MI:SS') AS latest_record_th,
       c.detail, a.table_name, a.fingerprint AS current_fingerprint,
       current_setting('TimeZone') AS session_timezone,
       to_char(statement_timestamp() AT TIME ZONE 'Asia/Bangkok','YYYY-MM-DD HH24:MI:SS') AS checked_th
FROM audit a LEFT JOIN checks c USING(table_name)
ORDER BY CASE a.table_name WHEN 'sports_certificates_issued' THEN 1 WHEN 'sports_cert_official_numbers' THEN 2 WHEN 'sports_cert_number_ranges' THEN 3 ELSE 4 END,
         (a.finding='MATCH'),a.table_name;
