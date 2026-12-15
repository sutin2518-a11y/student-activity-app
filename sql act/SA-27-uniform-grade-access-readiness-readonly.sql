-- SA-27: uniform teacher grade-level access readiness (READ ONLY)
-- Source: ระบบสารสนเทศกิจกรรมพัฒนาผู้เรียน CKW2021.xlsx, visible sheet ครูกิจกรรมเครื่องแบบ 22569
-- 139 source records + user-confirmed activity head, no group/division restrictions at this stage.
-- No role grants, no mutations, no individual student identifiers or teacher emails in output.
WITH roster(source_personnel_code, teacher_name, activity_name, grade, assignment_role) AS (
 VALUES
    ('1034', 'นางสาวกมลวรรณ จิตรีพล', 'เนตรนารี', '1', 'TEACHER'),
    ('1046', 'นางสาวจิราพร สมศรี', 'เนตรนารี', '1', 'TEACHER'),
    ('1047', 'นางสาวบุณยนุช พงษ์ดี', 'เนตรนารี', '1', 'TEACHER'),
    ('1050', 'นางพิชญา ยะสาดายัน', 'เนตรนารี', '1', 'TEACHER'),
    ('1053', 'นายโชติ ขันทะบุตร', 'เนตรนารี', '1', 'TEACHER'),
    ('1170', 'นายอภิญญา ศุภการกำจร', 'เนตรนารี', '1', 'TEACHER'),
    ('1154', 'นายเอกณรงค์ หอมนาน', 'เนตรนารี', '1', 'TEACHER'),
    ('1169', 'นายนพฤทธิ์ ฟักแก้ว', 'เนตรนารี', '1', 'TEACHER'),
    ('1014', 'นางสาวนุชนารถ ใจรัตน์', 'เนตรนารี', '2', 'TEACHER'),
    ('1173', 'นายอนันต์ งามดี', 'เนตรนารี', '2', 'TEACHER'),
    ('1133', 'นางญาโณทัย ถาคำวงค์', 'เนตรนารี', '2', 'TEACHER'),
    ('1142', 'นางเจนจิรา เดชวงศ์ษา', 'เนตรนารี', '2', 'TEACHER'),
    ('1153', 'นายศิวกรณ์ รอดภัย', 'เนตรนารี', '2', 'TEACHER'),
    ('1177', 'นายเสกสรร มีสุข', 'เนตรนารี', '2', 'TEACHER'),
    ('1062', 'นางนงค์ลักษณ์ ประมล', 'เนตรนารี', '2', 'TEACHER'),
    ('1063', 'นางสาววรรณวิไล ชุ่มใจ', 'เนตรนารี', '2', 'TEACHER'),
    ('1158', 'นางสาวน้ำทิพย์ คงทน', 'เนตรนารี', '2', 'TEACHER'),
    ('1165', 'นางสาวกนกพร โพธิเรือง', 'เนตรนารี', '2', 'TEACHER'),
    ('1019', 'นางอุบลรัตน์ คำแก่น', 'เนตรนารี', '3', 'TEACHER'),
    ('1037', 'นางสาวมัทนี คิดว่อง', 'เนตรนารี', '3', 'TEACHER'),
    ('1042', 'นางสาวสินิทธา ปรียาภัสกุล', 'เนตรนารี', '3', 'TEACHER'),
    ('1067', 'นางสวลี กันทาดง', 'เนตรนารี', '3', 'TEACHER'),
    ('1079', 'นายพัทธดนย์ อุดมสันติ', 'เนตรนารี', '3', 'TEACHER'),
    ('1108', 'นางเรืองอุไร เวียงคำ', 'เนตรนารี', '3', 'TEACHER'),
    ('1163', 'นายศราวุฒิ  จินดา', 'เนตรนารี', '3', 'TEACHER'),
    ('1114', 'นางพิมพ์ชนาถ คำจันทร์', 'เนตรนารี', '3', 'TEACHER'),
    ('1189', 'นายกันต์ศักดิ์ สมคำ', 'เนตรนารี', '3', 'TEACHER'),
    ('1191', 'นายธัญพิศิษฐ์ ชิดสนิท', 'เนตรนารี', '', 'TEACHER'),
    ('1022', 'นางสาวปิยาภรณ์ ปรีเปรม', 'ผู้บำเพ็ญประโยชน์', '1', 'TEACHER'),
    ('1140', 'นางสาวบงกชวรรณ มีลือกิจ', 'ผู้บำเพ็ญประโยชน์', '1', 'TEACHER'),
    ('1043', 'นางอัญชลี พรหมเสน', 'ผู้บำเพ็ญประโยชน์', '1', 'TEACHER'),
    ('1059', 'นางสาวอัจฉราณี ดาวชัย', 'ผู้บำเพ็ญประโยชน์', '1', 'TEACHER'),
    ('1076', 'นางสาวนิภาวรรณ กันทเนตร์', 'ผู้บำเพ็ญประโยชน์', '1', 'TEACHER'),
    ('1115', 'นางปาริชาติ ราษี', 'ผู้บำเพ็ญประโยชน์', '1', 'TEACHER'),
    ('1119', 'นางศรีไพร ฟ้าเลิศ', 'ผู้บำเพ็ญประโยชน์', '1', 'TEACHER'),
    ('1011', 'นางสาวภาณี จันทร์คำ', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER'),
    ('1135', 'นางสาวสาริศา สุกิน', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER'),
    ('1139', 'นางฐิฏิวรฎา เสาร์จันทร์', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER'),
    ('1040', 'นางเดือนเพ็ญ อนุตรพงศ์', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER'),
    ('1057', 'นางจิณณ์ณิชา บุญวงศ์', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER'),
    ('1058', 'นางสาวเพ็ญนภา อุดไชย', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER'),
    ('1064', 'นางประวินวรรณ ธรรมโม', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER'),
    ('1099', 'นางลัดดาวรรณ นุ่มนวล', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER'),
    ('1101', 'นางอชิรญา ป้อเฮือน', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER'),
    ('1175', 'นางสาวเพ็ญสิริ กาชัย', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER'),
    ('1010', 'นางวรรณพร กาติ๊บ', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER'),
    ('1015', 'นางสาวชนันท์ธิดา ใจคำสุข', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER'),
    ('1017', 'นางสุวรรณรักษ์ มาสุข', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER'),
    ('1174', 'นางภรณ์ทิพย์ ดวงสิงห์คำ', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER'),
    ('1048', 'นางจรัญญา บัวดี', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER'),
    ('1049', 'นางปฏิธาน ตันบูรณา', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER'),
    ('1098', 'นางพัชรธรรณ์ โหจินดารัตน์', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER'),
    ('1164', 'นางสาวศิโรรัตน์  เตชะแก้ว', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER'),
    ('1179', 'นางสาวกิติยากร สุริยกุล ณ อยุธยา', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER'),
    ('1126', 'นางสาวฤชุตา จันต๊ะคาด', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER'),
    ('1192', 'นางสาวธัญญารัตน์ พวงมาลา', 'ผู้บำเพ็ญประโยชน์', '', 'TEACHER'),
    ('1182', 'นางสาวสุมิตรา มลิวัลย์', 'ยุวกาชาด', '1', 'TEACHER'),
    ('1016', 'นางสาวกานดา พงศ์นภารักษ์', 'ยุวกาชาด', '1', 'TEACHER'),
    ('1020', 'นางปิยวรรณ จันทร์วัง', 'ยุวกาชาด', '1', 'TEACHER'),
    ('1172', 'นางสาวพัชรี ไทยใหม่', 'ยุวกาชาด', '1', 'TEACHER'),
    ('1069', 'นางรุจิรา แสงศรีจันทร์', 'ยุวกาชาด', '1', 'TEACHER'),
    ('1081', 'นางศิริขวัญ กัลยา', 'ยุวกาชาด', '1', 'TEACHER'),
    ('1102', 'นางสายรุ่ง มีหลาย', 'ยุวกาชาด', '1', 'TEACHER'),
    ('1161', 'นางสาวปาริชาต แซ่จัง', 'ยุวกาชาด', '1', 'TEACHER'),
    ('1112', 'นายวรเมศ ภัทรธาดา', 'ยุวกาชาด', '1', 'TEACHER'),
    ('1127', 'นางสาวอัจฉรา เวียงลอ', 'ยุวกาชาด', '1', 'TEACHER'),
    ('1027', 'นางสาวยลภัทร มั่นคง', 'ยุวกาชาด', '2', 'TEACHER'),
    ('1039', 'นางสิริกร สิริสุขเพิ่มพูน', 'ยุวกาชาด', '2', 'TEACHER'),
    ('1056', 'นางสาวดลปพชร ทิมคล้าย', 'ยุวกาชาด', '2', 'TEACHER'),
    ('1071', 'นางสาวกัลยาณี งามดี', 'ยุวกาชาด', '2', 'TEACHER'),
    ('1075', 'นางสาวจีราพรรณ จินโจ', 'ยุวกาชาด', '2', 'TEACHER'),
    ('1104', 'นางสาวรัตนพรรณ วังดี', 'ยุวกาชาด', '2', 'TEACHER'),
    ('1185', 'นายทินกร เผ่ากันทะ', 'ยุวกาชาด', '2', 'TEACHER'),
    ('1026', 'นางอรพินท์ ยี่สิบแสน', 'ยุวกาชาด', '3', 'TEACHER'),
    ('1029', 'นางสาวเบญจมาภรณ์ กระภูฤทธิ์', 'ยุวกาชาด', '3', 'TEACHER'),
    ('1188', 'นางสาวอุไรวรรณ สันแก้ว', 'ยุวกาชาด', '3', 'TEACHER'),
    ('1045', 'นายศุภเมธา ธาดาชลวัฒน์', 'ยุวกาชาด', '3', 'TEACHER'),
    ('1160', 'นางสาวพีรยา เกเย็น', 'ยุวกาชาด', '3', 'TEACHER'),
    ('1085', 'นางสาวทัศนา พงศาวิภาวัฒน์', 'ยุวกาชาด', '3', 'TEACHER'),
    ('1089', 'นางณอภัย พวงมะลิ', 'ยุวกาชาด', '3', 'TEACHER'),
    ('1090', 'นางรุ่งทิพย์ ขันธวงค์', 'ยุวกาชาด', '3', 'TEACHER'),
    ('1168', 'นายธัญพิสิษฐ์ ธุระ', 'ยุวกาชาด', '3', 'TEACHER'),
    ('1176', 'นายญฎานิตา ไกลถิ่น', 'ยุวกาชาด', '3', 'TEACHER'),
    ('1190', 'นางสาวเฉลิมขวัญ รวมสุข', 'ยุวกาชาด', '', 'TEACHER'),
    ('1193', 'นางสาวฐานมาศ หอมนาน', 'ยุวกาชาด', '', 'TEACHER'),
    ('1012', 'นางสาวโสภี เฉพาะตน', 'ลูกเสือ', '1', 'TEACHER'),
    ('1024', 'นายประการ วงศ์ใหญ่', 'ลูกเสือ', '1', 'TEACHER'),
    ('1141', 'นางสาวกนกลักษณ์ กาติ๊บ', 'ลูกเสือ', '1', 'TEACHER'),
    ('1145', 'นายภาณุพงษ์ กาติ๊บ', 'ลูกเสือ', '1', 'TEACHER'),
    ('1134', 'นายอัครเดช มัลลิกะมาลย์', 'ลูกเสือ', '1', 'TEACHER'),
    ('1149', 'นายอภิเษก คนึงคิด', 'ลูกเสือ', '1', 'TEACHER'),
    ('1031', 'นายปวินท์ เบิกบาน', 'ลูกเสือ', '1', 'TEACHER'),
    ('1044', 'นางสาวิตรี สมฤทธิ์', 'ลูกเสือ', '1', 'TEACHER'),
    ('1077', 'นายณัฐภาส นามแสงโคตร', 'ลูกเสือ', '1', 'TEACHER'),
    ('1086', 'นายศักดิ์ดาวุฒิ เมืองก้อน', 'ลูกเสือ', '1', 'TEACHER'),
    ('1091', 'นางขวัญกมล จางวิริยะ', 'ลูกเสือ', '1', 'TEACHER'),
    ('1093', 'นายประหยัด ปันแปง', 'ลูกเสือ', '1', 'TEACHER'),
    ('1096', 'นายประสิทธิ์ บุญประเสริฐ', 'ลูกเสือ', '1', 'TEACHER'),
    ('1100', 'นางจิราพร บุญประเสริฐ', 'ลูกเสือ', '1', 'TEACHER'),
    ('1103', 'นางสาววันเพ็ญ พวงมะลิ', 'ลูกเสือ', '1', 'TEACHER'),
    ('1118', 'นางเพ็ญนีย์ ศรีคำ', 'ลูกเสือ', '1', 'TEACHER'),
    ('1120', 'นางสาวชุมพร บุญศรี', 'ลูกเสือ', '1', 'TEACHER'),
    ('1128', 'นางศุทธิรัตน์ ทองภูมิพันธ์', 'ลูกเสือ', '1', 'TEACHER'),
    ('1006', 'นางสาวณัฐกานต์ ห้ากี', 'ลูกเสือ', '2', 'TEACHER'),
    ('1023', 'นางวราภรณ์ จันธิมา', 'ลูกเสือ', '2', 'TEACHER'),
    ('1025', 'นายศักดิพันธุ์ มั่นคง', 'ลูกเสือ', '2', 'TEACHER'),
    ('1028', 'นายนาทธพงค์ แก้วสุข', 'ลูกเสือ', '2', 'TEACHER'),
    ('1030', 'นายพชรพล บุญประเสริฐ', 'ลูกเสือ', '2', 'TEACHER'),
    ('1131', 'นายสันติ หอมนาน', 'ลูกเสือ', '2', 'TEACHER'),
    ('1032', 'นางสุพัตรา หอมนาน', 'ลูกเสือ', '2', 'TEACHER'),
    ('1038', 'นางสาวมลธิตา ใจดี', 'ลูกเสือ', '2', 'TEACHER'),
    ('1054', 'นางครองทรัพย์ วงศ์ใหญ่', 'ลูกเสือ', '2', 'TEACHER'),
    ('1073', 'นางสาวจินตนา อุทังไข', 'ลูกเสือ', '2', 'TEACHER'),
    ('1078', 'นางสาวดุษณีย์ ศรีจันทร์', 'ลูกเสือ', '2', 'TEACHER'),
    ('1084', 'นายเฉลิมศักดิ์ เสาร์จันทร์', 'ลูกเสือ', '2', 'TEACHER'),
    ('1092', 'นางสาวกษิรา ศศิภาศุภสิน', 'ลูกเสือ', '2', 'TEACHER'),
    ('1094', 'นางยุพิน ลครแก้ว', 'ลูกเสือ', '2', 'TEACHER'),
    ('1095', 'นายปริญญ์ พันธ์ดี', 'ลูกเสือ', '2', 'TEACHER'),
    ('1111', 'นายสุรเดช ดอกมะลิ', 'ลูกเสือ', '2', 'TEACHER'),
    ('1180', 'นายชัยณรงค์ พุทธิมา', 'ลูกเสือ', '2', 'TEACHER'),
    ('1186', 'นายอนุพันธ์ มุสิกะ', 'ลูกเสือ', '2', 'TEACHER'),
    ('1008', 'ว่าที่ ร.อ.กฤษณพงษ์ ปิงยศ', 'ลูกเสือ', '3', 'TEACHER'),
    ('1181', 'นายสุริยา สายใจดี', 'ลูกเสือ', '3', 'TEACHER'),
    ('1013', 'นายธนดล พุทธสาร', 'ลูกเสือ', '3', 'TEACHER'),
    ('1018', 'นายสุธิวัตร วงศ์ใหญ่', 'ลูกเสือ', '3', 'TEACHER'),
    ('1171', 'นายประสงค์ อิ่นคำ', 'ลูกเสือ', '3', 'TEACHER'),
    ('1184', 'นายพงษ์พัฒน์ เมืองมูล', 'ลูกเสือ', '3', 'TEACHER'),
    ('1035', 'นางสาววรรณวิมล อธิคมธร', 'ลูกเสือ', '3', 'TEACHER'),
    ('1055', 'นางสาวชฎาพา มุงคุณคำซาว', 'ลูกเสือ', '3', 'TEACHER'),
    ('1166', 'นางสาวอรอุมา มหาวงศ์นัน', 'ลูกเสือ', '3', 'TEACHER'),
    ('1178', 'นายธนากานต์ วงค์คม', 'ลูกเสือ', '3', 'TEACHER'),
    ('1187', 'นายพีรภพ  แก้วคำปา', 'ลูกเสือ', '3', 'TEACHER'),
    ('1060', 'นางสาวรุ่งรัตน์ พลรัตน์', 'ลูกเสือ', '3', 'TEACHER'),
    ('1061', 'นายนนธนัท ทานันท์', 'ลูกเสือ', '3', 'TEACHER'),
    ('1068', 'นายยงยุทธ โขนภูเขียว', 'ลูกเสือ', '3', 'TEACHER'),
    ('1083', 'นางสาวธัญญชล ทองสา', 'ลูกเสือ', '3', 'TEACHER'),
    ('1087', 'นายภัทรพล เมืองก้อน', 'ลูกเสือ', '3', 'TEACHER'),
    ('1097', 'นายวรัท หมั่นการ', 'ลูกเสือ', '3', 'TEACHER'),
    ('1167', 'ว่าที่ ร.ต.หญิงดวงฤทัย มุ่งเหมือย', 'ลูกเสือ', '3', 'TEACHER'),
    (NULL::text, 'นายสุทิน เรืองนภารัตน์', 'ลูกเสือ', '3', 'ACTIVITY_HEAD')
), settings AS (
 SELECT count(DISTINCT nullif(btrim(academic_year),'')) AS year_count,
 min(nullif(btrim(academic_year),'')) AS current_year FROM public.system_settings
), teacher_keys AS (
 SELECT id,full_name,
 lower(regexp_replace(regexp_replace(btrim(full_name),'^(ครู\s*)?(นางสาว|นาย|นาง|ครู)\s*',''),'\s+','','g')) AS name_key
 FROM public.teachers
), roster_keys AS (
 SELECT r.*,lower(regexp_replace(regexp_replace(btrim(teacher_name),'^(ครู\s*)?(นางสาว|นาย|นาง|ครู)\s*',''),'\s+','','g')) AS name_key
 FROM roster r
), matches AS (
 SELECT r.*,s.current_year,s.year_count,m.match_count,m.teacher_id,m.master_name,m.has_directory_email,
 (SELECT count(*) FROM roster_keys x WHERE x.name_key=r.name_key) AS source_name_count
 FROM roster_keys r CROSS JOIN settings s CROSS JOIN LATERAL (
 SELECT count(*) AS match_count,min(t.id) AS teacher_id,min(t.full_name) AS master_name,
 coalesce(bool_or(EXISTS (SELECT 1 FROM public.sa_teacher_directory_22b d WHERE d.teacher_id=t.id AND d.directory_email ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$')),false) AS has_directory_email
 FROM teacher_keys t WHERE t.name_key=r.name_key AND r.name_key<>''
 ) m
), audited AS (
 SELECT *, CASE WHEN year_count<>1 OR current_year IS DISTINCT FROM '2569' THEN 'YEAR_REVIEW'
 WHEN grade NOT IN ('1','2','3') THEN 'GRADE_REQUIRED'
 WHEN source_name_count<>1 THEN 'SOURCE_NAME_AMBIGUOUS'
 WHEN match_count=0 THEN 'NO_MASTER_MATCH'
 WHEN match_count<>1 THEN 'AMBIGUOUS_MASTER'
 WHEN NOT has_directory_email THEN 'NO_DIRECTORY_EMAIL'
 ELSE 'CANDIDATE_READY' END AS status
 FROM matches
), summary AS (
 SELECT count(*) AS roster_total,count(*) FILTER(WHERE grade IN ('1','2','3')) AS assigned_grade,
 count(*) FILTER(WHERE grade='') AS missing_grade,
 count(*) FILTER(WHERE assignment_role='ACTIVITY_HEAD') AS activity_heads,
 count(*) FILTER(WHERE status='CANDIDATE_READY') AS candidate_ready,
 count(*) FILTER(WHERE status<>'CANDIDATE_READY') AS requires_review
 FROM audited
), scopes AS (
 SELECT activity_name,grade,count(*) AS teachers_total,
 count(*) FILTER(WHERE assignment_role='TEACHER') AS teacher_role_rows,
 count(*) FILTER(WHERE assignment_role='ACTIVITY_HEAD') AS head_rows,
 count(*) FILTER(WHERE status='CANDIDATE_READY') AS candidate_ready
 FROM audited GROUP BY activity_name,grade
)
SELECT '00_SUMMARY' AS section,to_jsonb(s) AS detail FROM summary s
UNION ALL SELECT '01_SCOPE_COUNTS',to_jsonb(s) FROM scopes s
UNION ALL SELECT '02_TEACHER_REVIEW',jsonb_build_object('source_personnel_code',source_personnel_code,'teacher_name',teacher_name,'activity_name',activity_name,'grade',grade,'assignment_role',assignment_role,'status',status,'master_match_count',match_count,'master_teacher_id',CASE WHEN match_count=1 THEN teacher_id END,'master_name',CASE WHEN match_count=1 THEN master_name END,'has_directory_email',has_directory_email) FROM audited
ORDER BY 1,2;
