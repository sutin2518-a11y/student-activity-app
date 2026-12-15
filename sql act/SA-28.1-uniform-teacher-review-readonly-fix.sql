BEGIN READ ONLY;
-- SA-28.1: targeted review of 18 unresolved uniform assignments (READ ONLY).
-- Fix: classroom_advisors.teacher_id is auth.users UUID, not teachers.id BIGINT.
-- Directory email is the bridge. Name-only advisor evidence is for manual review only.
-- No email inference, no role grants, no changes. Candidates require administrator verification.
WITH pending(source_code,source_name,activity_name,grade,previous_status) AS (
 VALUES
  ('1190', 'นางสาวเฉลิมขวัญ รวมสุข', 'ยุวกาชาด', '', 'GRADE_REQUIRED'),
  ('1192', 'นางสาวธัญญารัตน์ พวงมาลา', 'ผู้บำเพ็ญประโยชน์', '', 'GRADE_REQUIRED'),
  ('1191', 'นายธัญพิศิษฐ์ ชิดสนิท', 'เนตรนารี', '', 'GRADE_REQUIRED'),
  ('1193', 'นางสาวฐานมาศ หอมนาน', 'ยุวกาชาด', '', 'GRADE_REQUIRED'),
  ('1141', 'นางสาวกนกลักษณ์ กาติ๊บ', 'ลูกเสือ', '1', 'NO_MASTER_MATCH'),
  ('1016', 'นางสาวกานดา พงศ์นภารักษ์', 'ยุวกาชาด', '1', 'NO_MASTER_MATCH'),
  ('1076', 'นางสาวนิภาวรรณ กันทเนตร์', 'ผู้บำเพ็ญประโยชน์', '1', 'NO_MASTER_MATCH'),
  ('1182', 'นางสาวสุมิตรา มลิวัลย์', 'ยุวกาชาด', '1', 'NO_MASTER_MATCH'),
  ('1027', 'นางสาวยลภัทร มั่นคง', 'ยุวกาชาด', '2', 'NO_DIRECTORY_EMAIL'),
  ('1064', 'นางประวินวรรณ ธรรมโม', 'ผู้บำเพ็ญประโยชน์', '2', 'NO_MASTER_MATCH'),
  ('1092', 'นางสาวกษิรา ศศิภาศุภสิน', 'ลูกเสือ', '2', 'NO_MASTER_MATCH'),
  ('1189', 'นายกันต์ศักดิ์ สมคำ', 'เนตรนารี', '3', 'NO_DIRECTORY_EMAIL'),
  ('1108', 'นางเรืองอุไร เวียงคำ', 'เนตรนารี', '3', 'NO_MASTER_MATCH'),
  ('1160', 'นางสาวพีรยา เกเย็น', 'ยุวกาชาด', '3', 'NO_MASTER_MATCH'),
  ('1060', 'นางสาวรุ่งรัตน์ พลรัตน์', 'ลูกเสือ', '3', 'NO_MASTER_MATCH'),
  ('1168', 'นายธัญพิสิษฐ์ ธุระ', 'ยุวกาชาด', '3', 'NO_MASTER_MATCH'),
  ('1045', 'นายศุภเมธา ธาดาชลวัฒน์', 'ยุวกาชาด', '3', 'NO_MASTER_MATCH'),
  ('1167', 'ว่าที่ ร.ต.หญิงดวงฤทัย มุ่งเหมือย', 'ลูกเสือ', '3', 'NO_MASTER_MATCH')
), names AS (
 SELECT *, regexp_replace(btrim(source_name),'^(ว่าที่\s*)?(ร[.]\s*[ตอท][.]\s*(หญิง)?|นางสาว|นาย|นาง|ครู)\s*','','i') AS clean_name FROM pending
), teachers_clean AS (
 SELECT id,full_name,department,regexp_replace(btrim(full_name),'^(ว่าที่\s*)?(ร[.]\s*[ตอท][.]\s*(หญิง)?|นางสาว|นาย|นาง|ครู)\s*','','i') AS clean_name
 FROM public.teachers
), candidates AS (
 SELECT n.source_code,n.source_name,n.activity_name,n.grade,n.previous_status,t.id AS teacher_id,t.full_name AS master_name,t.department,
 CASE WHEN regexp_replace(n.clean_name,'\s+','','g')=regexp_replace(t.clean_name,'\s+','','g') THEN 'NORMALIZED_EXACT'
 WHEN regexp_replace(n.clean_name,'^.*\s+','')=regexp_replace(t.clean_name,'^.*\s+','') AND n.clean_name ~ '\s' AND t.clean_name ~ '\s' THEN 'SAME_SURNAME'
 ELSE 'SAME_FIRST_NAME' END AS candidate_reason,
 d.directory_email IS NOT NULL AS has_directory_email,
 (SELECT count(DISTINCT lower(btrim(a.teacher_email)))
  FROM public.classroom_advisors a
  WHERE btrim(a.academic_year::text)='2569'
    AND lower(btrim(a.teacher_email)) ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$'
    AND lower(btrim(a.teacher_email))=d.directory_email
    AND (a.teacher_id IS NULL OR EXISTS (
      SELECT 1 FROM auth.users u WHERE u.id=a.teacher_id
        AND lower(btrim(u.email))=d.directory_email
        AND u.email_confirmed_at IS NOT NULL
        AND EXISTS (SELECT 1 FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google')
    ))) AS advisor_email_count,
 (SELECT count(DISTINCT lower(btrim(a.teacher_email)))
  FROM public.classroom_advisors a
  WHERE btrim(a.academic_year::text)='2569'
    AND lower(btrim(a.teacher_email)) ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$'
    AND regexp_replace(regexp_replace(btrim(a.teacher_name),'^(ว่าที่\s*)?(ร[.]\s*[ตอท][.]\s*(หญิง)?|นางสาว|นาย|นาง|ครู)\s*','','i'),'\s+','','g')
       =regexp_replace(t.clean_name,'\s+','','g')
 ) AS advisor_name_email_count_review_only
 FROM names n JOIN teachers_clean t ON (
 regexp_replace(n.clean_name,'\s+','','g')=regexp_replace(t.clean_name,'\s+','','g') OR
 (n.clean_name ~ '\s' AND t.clean_name ~ '\s' AND regexp_replace(n.clean_name,'^.*\s+','')=regexp_replace(t.clean_name,'^.*\s+','')) OR
 (n.clean_name ~ '\s' AND t.clean_name ~ '\s' AND split_part(regexp_replace(n.clean_name,'\s+',' ','g'),' ',1)=split_part(regexp_replace(t.clean_name,'\s+',' ','g'),' ',1))
 ) LEFT JOIN public.sa_teacher_directory_22b d ON d.teacher_id=t.id
), result AS (
 SELECT n.source_code,n.source_name,n.activity_name,n.grade,n.previous_status,
 (SELECT count(*) FROM candidates c WHERE c.source_code=n.source_code) AS candidate_count,
 coalesce((SELECT jsonb_agg(to_jsonb(c)-'source_code'-'source_name'-'activity_name'-'grade'-'previous_status' ORDER BY CASE c.candidate_reason WHEN 'NORMALIZED_EXACT' THEN 0 WHEN 'SAME_SURNAME' THEN 1 ELSE 2 END,c.master_name,c.teacher_id) FROM candidates c WHERE c.source_code=n.source_code),'[]'::jsonb) AS candidates
 FROM names n
)
SELECT '00_SUMMARY' AS section,jsonb_build_object('review_total',count(*),'with_candidates',count(*) FILTER(WHERE candidate_count>0),'without_candidates',count(*) FILTER(WHERE candidate_count=0),'grade_required',count(*) FILTER(WHERE previous_status='GRADE_REQUIRED')) AS detail FROM result
UNION ALL
SELECT '01_REVIEW',to_jsonb(r) FROM result r ORDER BY 1,2;

COMMIT;
