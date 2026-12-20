-- SA-41A.10.1 | READ-ONLY: list the real qualification-level dropdown options
-- Source: the 195 qualification records already imported into sa_teacher_qualifications_41a.
-- No INSERT, UPDATE, DELETE, DDL, or permission changes.

BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '30s';

SELECT
  activity_type AS "ประเภทกิจกรรม",
  regexp_replace(btrim(qualification_level), '[[:space:]]+', ' ', 'g') AS "ระดับ/ชั้นวุฒิ",
  count(*) AS "จำนวนรายการ",
  count(DISTINCT teacher_id) AS "จำนวนครู"
FROM public.sa_teacher_qualifications_41a
WHERE nullif(btrim(qualification_level), '') IS NOT NULL
GROUP BY
  activity_type,
  regexp_replace(btrim(qualification_level), '[[:space:]]+', ' ', 'g')
ORDER BY
  CASE activity_type
    WHEN 'ลูกเสือ' THEN 1
    WHEN 'เนตรนารี' THEN 2
    WHEN 'ยุวกาชาด' THEN 3
    WHEN 'ผู้บำเพ็ญประโยชน์' THEN 4
    ELSE 5
  END,
  "ระดับ/ชั้นวุฒิ";

-- Separate count of records where the level was not specified.
SELECT
  activity_type AS "ประเภทกิจกรรม",
  count(*) AS "จำนวนรายการที่ยังไม่ระบุระดับ"
FROM public.sa_teacher_qualifications_41a
WHERE nullif(btrim(qualification_level), '') IS NULL
GROUP BY activity_type
ORDER BY activity_type;

COMMIT;
