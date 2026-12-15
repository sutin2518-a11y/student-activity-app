-- SA-29 / SA-30: confirmed uniform roster 2569 (private registry, NOT authorization).
-- Source: SA-27 CSV + SA-28.1 CSV + user confirmation of nine explicit teacher ID matches.
-- Existing uniform_teachers, teachers, directory, profiles, sports and existing RLS unchanged.
-- No inferred emails; no new auth accounts; no role grants to anon/authenticated.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
LOCK TABLE public.teachers, public.sa_teacher_directory_22b, public.system_settings IN SHARE MODE;
CREATE TEMP TABLE sa29_seed (
 source_key text PRIMARY KEY, source_name text NOT NULL, activity_name text NOT NULL,
 grade text, assignment_role text NOT NULL, master_teacher_id bigint UNIQUE,
 expected_master_name text, expected_email boolean NOT NULL, match_method text NOT NULL
) ON COMMIT DROP;
INSERT INTO pg_temp.sa29_seed VALUES
('1190', 'นางสาวเฉลิมขวัญ รวมสุข', 'ยุวกาชาด', NULL, 'TEACHER', NULL, NULL, false, 'PENDING'),
('1192', 'นางสาวธัญญารัตน์ พวงมาลา', 'ผู้บำเพ็ญประโยชน์', NULL, 'TEACHER', NULL, NULL, false, 'PENDING'),
('1191', 'นายธัญพิศิษฐ์ ชิดสนิท', 'เนตรนารี', NULL, 'TEACHER', NULL, NULL, false, 'PENDING'),
('1193', 'นางสาวฐานมาศ หอมนาน', 'ยุวกาชาด', NULL, 'TEACHER', NULL, NULL, false, 'PENDING'),
('1091', 'นางขวัญกมล จางวิริยะ', 'ลูกเสือ', '1', 'TEACHER', 35, 'นางขวัญกมล จางวิริยะ', true, 'EXACT_AUDIT'),
('1100', 'นางจิราพร บุญประเสริฐ', 'ลูกเสือ', '1', 'TEACHER', 40, 'นางจิราพร บุญประเสริฐ', true, 'EXACT_AUDIT'),
('1115', 'นางปาริชาติ ราษี', 'ผู้บำเพ็ญประโยชน์', '1', 'TEACHER', 64, 'นางปาริชาติ ราษี', true, 'EXACT_AUDIT'),
('1020', 'นางปิยวรรณ จันทร์วัง', 'ยุวกาชาด', '1', 'TEACHER', 15, 'นางปิยวรรณ จันทร์วัง', true, 'EXACT_AUDIT'),
('1050', 'นางพิชญา ยะสาดายัน', 'เนตรนารี', '1', 'TEACHER', 81, 'นางพิชญา ยะสาดายัน', true, 'EXACT_AUDIT'),
('1118', 'นางเพ็ญนีย์ ศรีคำ', 'ลูกเสือ', '1', 'TEACHER', 70, 'นางเพ็ญนีย์ ศรีคำ', true, 'EXACT_AUDIT'),
('1069', 'นางรุจิรา แสงศรีจันทร์', 'ยุวกาชาด', '1', 'TEACHER', 6, 'นางรุจิรา แสงศรีจันทร์', true, 'EXACT_AUDIT'),
('1119', 'นางศรีไพร ฟ้าเลิศ', 'ผู้บำเพ็ญประโยชน์', '1', 'TEACHER', 71, 'นางศรีไพร ฟ้าเลิศ', true, 'EXACT_AUDIT'),
('1128', 'นางศุทธิรัตน์ ทองภูมิพันธ์', 'ลูกเสือ', '1', 'TEACHER', 72, 'นางศุทธิรัตน์ ทองภูมิพันธ์', true, 'EXACT_AUDIT'),
('1102', 'นางสายรุ่ง มีหลาย', 'ยุวกาชาด', '1', 'TEACHER', 42, 'นางสายรุ่ง มีหลาย', true, 'EXACT_AUDIT'),
('1034', 'นางสาวกมลวรรณ จิตรีพล', 'เนตรนารี', '1', 'TEACHER', 92, 'นางสาวกมลวรรณ จิตรีพล', true, 'EXACT_AUDIT'),
('1046', 'นางสาวจิราพร สมศรี', 'เนตรนารี', '1', 'TEACHER', 97, 'นางสาวจิราพร สมศรี', true, 'EXACT_AUDIT'),
('1120', 'นางสาวชุมพร บุญศรี', 'ลูกเสือ', '1', 'TEACHER', 73, 'นางสาวชุมพร บุญศรี', true, 'EXACT_AUDIT'),
('1140', 'นางสาวบงกชวรรณ มีลือกิจ', 'ผู้บำเพ็ญประโยชน์', '1', 'TEACHER', 126, 'นางสาวบงกชวรรณ มีลือกิจ', true, 'EXACT_AUDIT'),
('1047', 'นางสาวบุณยนุช พงษ์ดี', 'เนตรนารี', '1', 'TEACHER', 98, 'นางสาวบุณยนุช พงษ์ดี', true, 'EXACT_AUDIT'),
('1161', 'นางสาวปาริชาต แซ่จัง', 'ยุวกาชาด', '1', 'TEACHER', 137, 'นางสาวปาริชาต แซ่จัง', true, 'EXACT_AUDIT'),
('1022', 'นางสาวปิยาภรณ์ ปรีเปรม', 'ผู้บำเพ็ญประโยชน์', '1', 'TEACHER', 17, 'นางสาวปิยาภรณ์ ปรีเปรม', true, 'EXACT_AUDIT'),
('1172', 'นางสาวพัชรี ไทยใหม่', 'ยุวกาชาด', '1', 'TEACHER', 100, 'นางสาวพัชรี ไทยใหม่', true, 'EXACT_AUDIT'),
('1103', 'นางสาววันเพ็ญ พวงมะลิ', 'ลูกเสือ', '1', 'TEACHER', 43, 'นางสาววันเพ็ญ พวงมะลิ', true, 'EXACT_AUDIT'),
('1081', 'นางศิริขวัญ กัลยา', 'ยุวกาชาด', '1', 'TEACHER', 60, 'นางสาวศิริขวัญ กัลยา', true, 'EXACT_AUDIT'),
('1012', 'นางสาวโสภี เฉพาะตน', 'ลูกเสือ', '1', 'TEACHER', 32, 'นางสาวโสภี เฉพาะตน', true, 'EXACT_AUDIT'),
('1127', 'นางสาวอัจฉรา เวียงลอ', 'ยุวกาชาด', '1', 'TEACHER', 69, 'นางสาวอัจฉรา เวียงลอ', true, 'EXACT_AUDIT'),
('1044', 'นางสาวิตรี สมฤทธิ์', 'ลูกเสือ', '1', 'TEACHER', 90, 'นางสาวิตรี สมฤทธิ์', true, 'EXACT_AUDIT'),
('1059', 'นางสาวอัจฉราณี ดาวชัย', 'ผู้บำเพ็ญประโยชน์', '1', 'TEACHER', 11, 'นางอัจฉราณี ดาวชัย', true, 'EXACT_AUDIT'),
('1043', 'นางอัญชลี พรหมเสน', 'ผู้บำเพ็ญประโยชน์', '1', 'TEACHER', 87, 'นางอัญชลี พรหมเสน', true, 'EXACT_AUDIT'),
('1053', 'นายโชติ ขันทะบุตร', 'เนตรนารี', '1', 'TEACHER', 83, 'นายโชติ ขันทะบุตร', true, 'EXACT_AUDIT'),
('1077', 'นายณัฐภาส นามแสงโคตร', 'ลูกเสือ', '1', 'TEACHER', 52, 'นายณัฐภาส นามแสงโคตร', true, 'EXACT_AUDIT'),
('1169', 'นายนพฤทธิ์ ฟักแก้ว', 'เนตรนารี', '1', 'TEACHER', 114, 'นายนพฤทธิ์ ฟักแก้ว', true, 'EXACT_AUDIT'),
('1024', 'นายประการ วงศ์ใหญ่', 'ลูกเสือ', '1', 'TEACHER', 14, 'นายประการ วงศ์ใหญ่', true, 'EXACT_AUDIT'),
('1096', 'นายประสิทธิ์ บุญประเสริฐ', 'ลูกเสือ', '1', 'TEACHER', 37, 'นายประสิทธิ์ บุญประเสริฐ', true, 'EXACT_AUDIT'),
('1093', 'นายประหยัด ปันแปง', 'ลูกเสือ', '1', 'TEACHER', 33, 'นายประหยัด ปันแปง', true, 'EXACT_AUDIT'),
('1031', 'นายปวินท์ เบิกบาน', 'ลูกเสือ', '1', 'TEACHER', 88, 'นายปวินท์ เบิกบาน', true, 'EXACT_AUDIT'),
('1145', 'นายภาณุพงษ์ กาติ๊บ', 'ลูกเสือ', '1', 'TEACHER', 133, 'นายภาณุพงษ์ กาติ๊บ', true, 'EXACT_AUDIT'),
('1112', 'นายวรเมศ ภัทรธาดา', 'ยุวกาชาด', '1', 'TEACHER', 75, 'นายวรเมศ ภัทรธาดา', true, 'EXACT_AUDIT'),
('1086', 'นายศักดิ์ดาวุฒิ เมืองก้อน', 'ลูกเสือ', '1', 'TEACHER', 47, 'นายศักดิ์ดาวุฒิ เมืองก้อน', true, 'EXACT_AUDIT'),
('1170', 'นายอภิญญา ศุภการกำจร', 'เนตรนารี', '1', 'TEACHER', 91, 'นายอภิญญา ศุภการกำจร', true, 'EXACT_AUDIT'),
('1149', 'นายอภิเษก คนึงคิด', 'ลูกเสือ', '1', 'TEACHER', 142, 'นายอภิเษก คนึงคิด', true, 'EXACT_AUDIT'),
('1134', 'นายอัครเดช มัลลิกะมาลย์', 'ลูกเสือ', '1', 'TEACHER', 104, 'นายอัครเดช มัลลิกะมาลย์', true, 'EXACT_AUDIT'),
('1154', 'นายเอกณรงค์ หอมนาน', 'เนตรนารี', '1', 'TEACHER', 140, 'นายเอกณรงค์ หอมนาน', true, 'EXACT_AUDIT'),
('1141', 'นางสาวกนกลักษณ์ กาติ๊บ', 'ลูกเสือ', '1', 'TEACHER', NULL, NULL, false, 'PENDING'),
('1016', 'นางสาวกานดา พงศ์นภารักษ์', 'ยุวกาชาด', '1', 'TEACHER', 23, 'นางสาวกานดา พงศ์นภารัตน์', true, 'ADMIN_CONFIRMED_SA28'),
('1076', 'นางสาวนิภาวรรณ กันทเนตร์', 'ผู้บำเพ็ญประโยชน์', '1', 'TEACHER', 51, 'นางสาวนิภาวรรณ กันทะเนตร', true, 'ADMIN_CONFIRMED_SA28'),
('1182', 'นางสาวสุมิตรา มลิวัลย์', 'ยุวกาชาด', '1', 'TEACHER', NULL, NULL, false, 'PENDING'),
('1054', 'นางครองทรัพย์ วงศ์ใหญ่', 'ลูกเสือ', '2', 'TEACHER', 84, 'นางครองทรัพย์ วงศ์ใหญ่', true, 'EXACT_AUDIT'),
('1057', 'นางจิณณ์ณิชา บุญวงศ์', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER', 1, 'นางจิณณ์ณิชา บุญวงศ์', true, 'EXACT_AUDIT'),
('1142', 'นางเจนจิรา เดชวงศ์ษา', 'เนตรนารี', '2', 'TEACHER', 129, 'นางเจนจิรา เดชวงศ์ษา', true, 'EXACT_AUDIT'),
('1133', 'นางญาโณทัย ถาคำวงค์', 'เนตรนารี', '2', 'TEACHER', 106, 'นางญาโณทัย ถาคำวงค์', true, 'EXACT_AUDIT'),
('1139', 'นางฐิฏิวรฎา เสาร์จันทร์', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER', 125, 'นางฐิฏิวรฎา เสาร์จันทร์', true, 'EXACT_AUDIT'),
('1040', 'นางเดือนเพ็ญ อนุตรพงศ์', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER', 78, 'นางเดือนเพ็ญ อนุตรพงศ์', true, 'EXACT_AUDIT'),
('1062', 'นางนงค์ลักษณ์ ประมล', 'เนตรนารี', '2', 'TEACHER', 8, 'นางนงค์ลักษณ์ ประมล', true, 'EXACT_AUDIT'),
('1094', 'นางยุพิน ลครแก้ว', 'ลูกเสือ', '2', 'TEACHER', 36, 'นางยุพิน ลครแก้ว', true, 'EXACT_AUDIT'),
('1099', 'นางลัดดาวรรณ นุ่มนวล', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER', 39, 'นางลัดดาวรรณ นุ่มนวล', true, 'EXACT_AUDIT'),
('1023', 'นางวราภรณ์ จันธิมา', 'ลูกเสือ', '2', 'TEACHER', 18, 'นางวราภรณ์ จันธิมา', true, 'EXACT_AUDIT'),
('1165', 'นางสาวกนกพร โพธิเรือง', 'เนตรนารี', '2', 'TEACHER', 116, 'นางสาวกนกพร โพธิเรือง', true, 'EXACT_AUDIT'),
('1071', 'นางสาวกัลยาณี งามดี', 'ยุวกาชาด', '2', 'TEACHER', 9, 'นางสาวกัลยาณี งามดี', true, 'EXACT_AUDIT'),
('1073', 'นางสาวจินตนา อุทังไข', 'ลูกเสือ', '2', 'TEACHER', 56, 'นางสาวจินตนา อุทังไข', true, 'EXACT_AUDIT'),
('1075', 'นางสาวจีราพรรณ จินโจ', 'ยุวกาชาด', '2', 'TEACHER', 50, 'นางสาวจีราพรรณ จินโจ', true, 'EXACT_AUDIT'),
('1006', 'นางสาวณัฐกานต์ ห้ากี', 'ลูกเสือ', '2', 'TEACHER', 123, 'นางสาวณัฐกานต์ ห้ากี', true, 'EXACT_AUDIT'),
('1056', 'นางสาวดลปพชร ทิมคล้าย', 'ยุวกาชาด', '2', 'TEACHER', 99, 'นางสาวดลปพชร ทิมคล้าย', true, 'EXACT_AUDIT'),
('1078', 'นางสาวดุษณีย์ ศรีจันทร์', 'ลูกเสือ', '2', 'TEACHER', 53, 'นางสาวดุษณีย์ ศรีจันทร์', true, 'EXACT_AUDIT'),
('1158', 'นางสาวน้ำทิพย์ คงทน', 'เนตรนารี', '2', 'TEACHER', 139, 'นางสาวน้ำทิพย์ คงทน', true, 'EXACT_AUDIT'),
('1014', 'นางสาวนุชนารถ ใจรัตน์', 'เนตรนารี', '2', 'TEACHER', 30, 'นางสาวนุชนารถ ใจรัตน์', true, 'EXACT_AUDIT'),
('1058', 'นางสาวเพ็ญนภา อุดไชย', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER', 10, 'นางสาวเพ็ญนภา อุดไชย', true, 'EXACT_AUDIT'),
('1175', 'นางสาวเพ็ญสิริ กาชัย', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER', 115, 'นางสาวเพ็ญสิริ กาชัย', true, 'EXACT_AUDIT'),
('1011', 'นางสาวภาณี จันทร์คำ', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER', 122, 'นางสาวภาณี จันทร์คำ', true, 'EXACT_AUDIT'),
('1038', 'นางสาวมลธิตา ใจดี', 'ลูกเสือ', '2', 'TEACHER', 96, 'นางสาวมลธิตา ใจดี', true, 'EXACT_AUDIT'),
('1104', 'นางสาวรัตนพรรณ วังดี', 'ยุวกาชาด', '2', 'TEACHER', 44, 'นางสาวรัตนพรรณ วังดี', true, 'EXACT_AUDIT'),
('1063', 'นางสาววรรณวิไล ชุ่มใจ', 'เนตรนารี', '2', 'TEACHER', 12, 'นางสาววรรณวิไล ชุ่มใจ', true, 'EXACT_AUDIT'),
('1135', 'นางสาวสาริศา สุกิน', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER', 127, 'นางสาวสาริศา สุกิน', true, 'EXACT_AUDIT'),
('1039', 'นางสิริกร สิริสุขเพิ่มพูน', 'ยุวกาชาด', '2', 'TEACHER', 82, 'นางสิริกร สิริสุขเพิ่มพูน', true, 'EXACT_AUDIT'),
('1032', 'นางสุพัตรา หอมนาน', 'ลูกเสือ', '2', 'TEACHER', 89, 'นางสุพัตรา หอมนาน', true, 'EXACT_AUDIT'),
('1101', 'นางอชิรญา ป้อเฮือน', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER', 41, 'นางอชิรญา ป้อเฮือน', true, 'EXACT_AUDIT'),
('1084', 'นายเฉลิมศักดิ์ เสาร์จันทร์', 'ลูกเสือ', '2', 'TEACHER', 45, 'นายเฉลิมศักดิ์ เสาร์จันทร์', true, 'EXACT_AUDIT'),
('1180', 'นายชัยณรงค์ พุทธิมา', 'ลูกเสือ', '2', 'TEACHER', 138, 'นายชัยณรงค์ พุทธิมา', true, 'EXACT_AUDIT'),
('1185', 'นายทินกร เผ่ากันทะ', 'ยุวกาชาด', '2', 'TEACHER', 77, 'นายทินกร เผ่ากันทะ', true, 'EXACT_AUDIT'),
('1028', 'นายนาทธพงค์ แก้วสุข', 'ลูกเสือ', '2', 'TEACHER', 22, 'นายนาทธพงค์ แก้วสุข', true, 'EXACT_AUDIT'),
('1095', 'นายปริญญ์ พันธ์ดี', 'ลูกเสือ', '2', 'TEACHER', 61, 'นายปริญญ์ พันธ์ดี', true, 'EXACT_AUDIT'),
('1030', 'นายพชรพล บุญประเสริฐ', 'ลูกเสือ', '2', 'TEACHER', 25, 'นายพชรพล บุญประเสริฐ', true, 'EXACT_AUDIT'),
('1025', 'นายศักดิพันธุ์ มั่นคง', 'ลูกเสือ', '2', 'TEACHER', 19, 'นายศักดิพันธุ์ มั่นคง', true, 'EXACT_AUDIT'),
('1153', 'นายศิวกรณ์ รอดภัย', 'เนตรนารี', '2', 'TEACHER', 141, 'นายศิวกรณ์ รอดภัย', true, 'EXACT_AUDIT'),
('1131', 'นายสันติ หอมนาน', 'ลูกเสือ', '2', 'TEACHER', 105, 'นายสันติ หอมนาน', true, 'EXACT_AUDIT'),
('1111', 'นายสุรเดช ดอกมะลิ', 'ลูกเสือ', '2', 'TEACHER', 111, 'นายสุรเดช ดอกมะลิ', true, 'EXACT_AUDIT'),
('1177', 'นายเสกสรร มีสุข', 'เนตรนารี', '2', 'TEACHER', 101, 'นายเสกสรร มีสุข', true, 'EXACT_AUDIT'),
('1173', 'นายอนันต์ งามดี', 'เนตรนารี', '2', 'TEACHER', 134, 'นายอนันต์ งามดี', true, 'EXACT_AUDIT'),
('1186', 'นายอนุพันธ์ มุสิกะ', 'ลูกเสือ', '2', 'TEACHER', 74, 'นายอนุพันธ์ มุสิกะ', true, 'EXACT_AUDIT'),
('1027', 'นางสาวยลภัทร มั่นคง', 'ยุวกาชาด', '2', 'TEACHER', 21, 'นางสาวยลภัทร  มั่นคง', false, 'EXACT_AUDIT'),
('1064', 'นางประวินวรรณ ธรรมโม', 'ผู้บำเพ็ญประโยชน์', '2', 'TEACHER', 13, 'นางสาวประวินวรรณ ธัมโม', false, 'ADMIN_CONFIRMED_SA28'),
('1092', 'นางสาวกษิรา ศศิภาศุภสิน', 'ลูกเสือ', '2', 'TEACHER', 59, 'นางสาวกษิรา  ชรัศมิศุภา', false, 'ADMIN_CONFIRMED_SA28'),
('1048', 'นางจรัญญา บัวดี', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER', 79, 'นางจรัญญา บัวดี', true, 'EXACT_AUDIT'),
('1089', 'นางณอภัย พวงมะลิ', 'ยุวกาชาด', '3', 'TEACHER', 34, 'นางณอภัย พวงมะลิ', true, 'EXACT_AUDIT'),
('1085', 'นางสาวทัศนา พงศาวิภาวัฒน์', 'ยุวกาชาด', '3', 'TEACHER', 46, 'นางทัศนา พงศาวิภาวัฒน์', true, 'EXACT_AUDIT'),
('1049', 'นางปฏิธาน ตันบูรณา', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER', 80, 'นางปฏิธาน ตันบูรณา', true, 'EXACT_AUDIT'),
('1098', 'นางพัชรธรรณ์ โหจินดารัตน์', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER', 38, 'นางพัชรธรรณ์ โหจินดารัตน์', true, 'EXACT_AUDIT'),
('1114', 'นางพิมพ์ชนาถ คำจันทร์', 'เนตรนารี', '3', 'TEACHER', 76, 'นางพิมพ์ชนาถ คำจันทร์', true, 'EXACT_AUDIT'),
('1174', 'นางภรณ์ทิพย์ ดวงสิงห์คำ', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER', 143, 'นางภรณ์ทิพย์ ดวงสิงห์คำ', true, 'EXACT_AUDIT'),
('1090', 'นางรุ่งทิพย์ ขันธวงค์', 'ยุวกาชาด', '3', 'TEACHER', 58, 'นางรุ่งทิพย์ ขันธวงค์', true, 'EXACT_AUDIT'),
('1010', 'นางวรรณพร กาติ๊บ', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER', 119, 'นางวรรณพร กาติ๊บ', true, 'EXACT_AUDIT'),
('1067', 'นางสวลี กันทาดง', 'เนตรนารี', '3', 'TEACHER', 4, 'นางสวลี กันทาดง', true, 'EXACT_AUDIT'),
('1179', 'นางสาวกิติยากร สุริยกุล ณ อยุธยา', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER', 57, 'นางสาวกิติยากร สุริยกุล ณ อยุธยา', true, 'EXACT_AUDIT'),
('1055', 'นางสาวชฎาพา มุงคุณคำซาว', 'ลูกเสือ', '3', 'TEACHER', 85, 'นางสาวชฎาพา มุงคุณคำซาว', true, 'EXACT_AUDIT'),
('1015', 'นางสาวชนันท์ธิดา ใจคำสุข', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER', 31, 'นางสาวชนันท์ธิดา ใจคำสุข', true, 'EXACT_AUDIT'),
('1083', 'นางสาวธัญญชล ทองสา', 'ลูกเสือ', '3', 'TEACHER', 63, 'นางสาวธัญญชล ทองสา', true, 'EXACT_AUDIT'),
('1029', 'นางสาวเบญจมาภรณ์ กระภูฤทธิ์', 'ยุวกาชาด', '3', 'TEACHER', 24, 'นางสาวเบญจมาภรณ์ กระภูฤทธิ์', true, 'EXACT_AUDIT'),
('1037', 'นางสาวมัทนี คิดว่อง', 'เนตรนารี', '3', 'TEACHER', 95, 'นางสาวมัทนี คิดว่อง', true, 'EXACT_AUDIT'),
('1126', 'นางสาวฤชุตา จันต๊ะคาด', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER', 68, 'นางสาวฤชุตา จันต๊ะคาด', true, 'EXACT_AUDIT'),
('1035', 'นางสาววรรณวิมล อธิคมธร', 'ลูกเสือ', '3', 'TEACHER', 93, 'นางสาววรรณวิมล อธิคมธร', true, 'EXACT_AUDIT'),
('1164', 'นางสาวศิโรรัตน์  เตชะแก้ว', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER', 49, 'นางสาวศิโรรัตน์ เตชะแก้ว', true, 'EXACT_AUDIT'),
('1042', 'นางสาวสินิทธา ปรียาภัสกุล', 'เนตรนารี', '3', 'TEACHER', 86, 'นางสาวสินิทธา ปรียาภัสกุล', true, 'EXACT_AUDIT'),
('1166', 'นางสาวอรอุมา มหาวงศ์นัน', 'ลูกเสือ', '3', 'TEACHER', 102, 'นางสาวอรอุมา มหาวงศ์นัน', true, 'EXACT_AUDIT'),
('1188', 'นางสาวอุไรวรรณ สันแก้ว', 'ยุวกาชาด', '3', 'TEACHER', 128, 'นางสาวอุไรวรรณ สันแก้ว', true, 'EXACT_AUDIT'),
('1017', 'นางสุวรรณรักษ์ มาสุข', 'ผู้บำเพ็ญประโยชน์', '3', 'TEACHER', 26, 'นางสุวรรณรักษ์ มาสุข', true, 'EXACT_AUDIT'),
('1026', 'นางอรพินท์ ยี่สิบแสน', 'ยุวกาชาด', '3', 'TEACHER', 20, 'นางอรพินท์ ยี่สิบแสน', true, 'EXACT_AUDIT'),
('1019', 'นางอุบลรัตน์ คำแก่น', 'เนตรนารี', '3', 'TEACHER', 28, 'นางอุบลรัตน์ คำแก่น', true, 'EXACT_AUDIT'),
('1176', 'นายญฎานิตา ไกลถิ่น', 'ยุวกาชาด', '3', 'TEACHER', 118, 'นายญฎานิตา ไกลถิ่น', true, 'EXACT_AUDIT'),
('1013', 'นายธนดล พุทธสาร', 'ลูกเสือ', '3', 'TEACHER', 29, 'นายธนดล พุทธสาร', true, 'EXACT_AUDIT'),
('1178', 'นายธนากานต์ วงค์คม', 'ลูกเสือ', '3', 'TEACHER', 103, 'นายธนากานต์ วงค์คม', true, 'EXACT_AUDIT'),
('1061', 'นายนนธนัท ทานันท์', 'ลูกเสือ', '3', 'TEACHER', 7, 'นายนนธนัท ทานันท์', true, 'EXACT_AUDIT'),
('1171', 'นายประสงค์ อิ่นคำ', 'ลูกเสือ', '3', 'TEACHER', 107, 'นายประสงค์ อิ่นคำ', true, 'EXACT_AUDIT'),
('1184', 'นายพงษ์พัฒน์ เมืองมูล', 'ลูกเสือ', '3', 'TEACHER', 108, 'นายพงษ์พัฒน์ เมืองมูล', true, 'EXACT_AUDIT'),
('1079', 'นายพัทธดนย์ อุดมสันติ', 'เนตรนารี', '3', 'TEACHER', 54, 'นายพัทธดนย์ อุดมสันติ', true, 'EXACT_AUDIT'),
('1187', 'นายพีรภพ  แก้วคำปา', 'ลูกเสือ', '3', 'TEACHER', 136, 'นายพีรภพ แก้วคำปา', true, 'EXACT_AUDIT'),
('1087', 'นายภัทรพล เมืองก้อน', 'ลูกเสือ', '3', 'TEACHER', 48, 'นายภัทรพล เมืองก้อน', true, 'EXACT_AUDIT'),
('1068', 'นายยงยุทธ โขนภูเขียว', 'ลูกเสือ', '3', 'TEACHER', 5, 'นายยงยุทธ โขนภูเขียว', true, 'EXACT_AUDIT'),
('1097', 'นายวรัท หมั่นการ', 'ลูกเสือ', '3', 'TEACHER', 62, 'นายวรัท หมั่นการ', true, 'EXACT_AUDIT'),
('1163', 'นายศราวุฒิ  จินดา', 'เนตรนารี', '3', 'TEACHER', 112, 'นายศราวุฒิ จินดา', true, 'EXACT_AUDIT'),
('HEAD-65', 'นายสุทิน เรืองนภารัตน์', 'ลูกเสือ', '3', 'ACTIVITY_HEAD', 65, 'นายสุทิน เรืองนภารัตน์', true, 'EXACT_AUDIT'),
('1018', 'นายสุธิวัตร วงศ์ใหญ่', 'ลูกเสือ', '3', 'TEACHER', 27, 'นายสุธิวัตร วงศ์ใหญ่', true, 'EXACT_AUDIT'),
('1181', 'นายสุริยา สายใจดี', 'ลูกเสือ', '3', 'TEACHER', 124, 'นายสุริยา สายใจดี', true, 'EXACT_AUDIT'),
('1008', 'ว่าที่ ร.อ.กฤษณพงษ์ ปิงยศ', 'ลูกเสือ', '3', 'TEACHER', 120, 'ว่าที่ ร.อ. กฤษณพงษ์ ปิงยศ', true, 'EXACT_AUDIT'),
('1189', 'นายกันต์ศักดิ์ สมคำ', 'เนตรนารี', '3', 'TEACHER', 132, 'นายกันต์ศักดิ์ สมคำ', false, 'EXACT_AUDIT'),
('1108', 'นางเรืองอุไร เวียงคำ', 'เนตรนารี', '3', 'TEACHER', 110, 'นางเรืองอุไร  สมฤทธิ์', false, 'ADMIN_CONFIRMED_SA28'),
('1160', 'นางสาวพีรยา เกเย็น', 'ยุวกาชาด', '3', 'TEACHER', 135, 'นายสาวพีรยา เกเย็น', false, 'ADMIN_CONFIRMED_SA28'),
('1060', 'นางสาวรุ่งรัตน์ พลรัตน์', 'ลูกเสือ', '3', 'TEACHER', 2, 'นางสาวรุ่งรัตน์ พลนรัตน์', true, 'ADMIN_CONFIRMED_SA28'),
('1168', 'นายธัญพิสิษฐ์ ธุระ', 'ยุวกาชาด', '3', 'TEACHER', 113, 'นายธัญญพิสิฐฐ์ ธุระ', true, 'ADMIN_CONFIRMED_SA28'),
('1045', 'นายศุภเมธา ธาดาชลวัฒน์', 'ยุวกาชาด', '3', 'TEACHER', NULL, NULL, false, 'PENDING'),
('1167', 'ว่าที่ ร.ต.หญิงดวงฤทัย มุ่งเหมือย', 'ลูกเสือ', '3', 'TEACHER', 117, 'ว่าที่ร้อยตรีหญิงดวงฤทัย มุ่งเหมือย', true, 'ADMIN_CONFIRMED_SA28');
DO $check$
BEGIN
 IF (SELECT count(DISTINCT nullif(btrim(academic_year),'')) FROM public.system_settings) <> 1
 OR (SELECT min(nullif(btrim(academic_year),'')) FROM public.system_settings) IS DISTINCT FROM '2569' THEN
  RAISE EXCEPTION 'SA29_YEAR_CHANGED';
 END IF;
 IF (SELECT count(*) FROM pg_temp.sa29_seed) <> 140 THEN RAISE EXCEPTION 'SA29_SOURCE_COUNT'; END IF;
 IF EXISTS (SELECT 1 FROM pg_temp.sa29_seed s LEFT JOIN public.teachers t ON t.id=s.master_teacher_id
   WHERE s.master_teacher_id IS NOT NULL AND (t.id IS NULL OR t.full_name IS DISTINCT FROM s.expected_master_name)) THEN
   RAISE EXCEPTION 'SA29_MASTER_CHANGED: rerun audit before applying';
 END IF;
 IF EXISTS (SELECT 1 FROM pg_temp.sa29_seed s WHERE s.master_teacher_id IS NOT NULL AND s.expected_email IS DISTINCT FROM
  EXISTS(SELECT 1 FROM public.sa_teacher_directory_22b d WHERE d.teacher_id=s.master_teacher_id
  AND d.directory_email ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$')) THEN
  RAISE EXCEPTION 'SA29_EMAIL_CHANGED: rerun audit before applying';
 END IF;
 IF to_regclass('public.sa_uniform_teacher_registry_24b') IS NOT NULL THEN
  RAISE EXCEPTION 'SA29_REGISTRY_ALREADY_EXISTS: do not overwrite';
 END IF;
END;
$check$;
CREATE TABLE public.sa_uniform_teacher_registry_24b (
 academic_year text NOT NULL CHECK (academic_year ~ '^[0-9]{4}$'),
 source_key text NOT NULL,
 source_name text NOT NULL CHECK (btrim(source_name)<>''),
 activity_name text NOT NULL CHECK (activity_name IN ('ลูกเสือ','เนตรนารี','ยุวกาชาด','ผู้บำเพ็ญประโยชน์')),
 grade text CHECK (grade IN ('1','2','3')),
 assignment_role text NOT NULL CHECK (assignment_role IN ('TEACHER','ACTIVITY_HEAD')),
 master_teacher_id bigint REFERENCES public.teachers(id) ON DELETE SET NULL,
 match_method text NOT NULL CHECK (match_method IN ('EXACT_AUDIT','ADMIN_CONFIRMED_SA28','PENDING','ADMIN_VERIFIED')),
 level_1 text, level_2 text, level_3 text,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (academic_year,source_key),
 UNIQUE (academic_year,master_teacher_id,activity_name,grade)
);
COMMENT ON TABLE public.sa_uniform_teacher_registry_24b IS 'Private uniform teacher assignment registry; not an authorization source until secured API integration.';
ALTER TABLE public.sa_uniform_teacher_registry_24b ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sa_uniform_teacher_registry_24b FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON TABLE public.sa_uniform_teacher_registry_24b TO service_role;
INSERT INTO public.sa_uniform_teacher_registry_24b
 (academic_year,source_key,source_name,activity_name,grade,assignment_role,master_teacher_id,match_method)
 SELECT '2569',source_key,source_name,activity_name,grade,assignment_role,master_teacher_id,match_method FROM pg_temp.sa29_seed;
CREATE TEMP TABLE sa29_result ON COMMIT DROP AS
 SELECT count(*) AS roster_total,
 count(*) FILTER(WHERE r.grade IS NOT NULL AND r.master_teacher_id IS NOT NULL AND d.directory_email ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$') AS ready_candidates,
 count(*) FILTER(WHERE r.grade IS NOT NULL AND r.master_teacher_id IS NOT NULL AND d.directory_email IS NULL) AS no_email,
 count(*) FILTER(WHERE r.grade IS NOT NULL AND r.master_teacher_id IS NULL) AS no_master,
 count(*) FILTER(WHERE r.grade IS NULL) AS no_grade,
 count(*) FILTER(WHERE r.match_method='ADMIN_CONFIRMED_SA28') AS confirmed_matches,
 count(*) FILTER(WHERE r.assignment_role='ACTIVITY_HEAD') AS activity_heads,
 count(*) FILTER(WHERE r.level_1 IS NOT NULL OR r.level_2 IS NOT NULL OR r.level_3 IS NOT NULL) AS assigned_units
 FROM public.sa_uniform_teacher_registry_24b r LEFT JOIN public.sa_teacher_directory_22b d ON d.teacher_id=r.master_teacher_id;
DO $verify$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_temp.sa29_result WHERE roster_total=140 AND ready_candidates=127 AND no_email=6 AND no_master=3 AND no_grade=4 AND confirmed_matches=9 AND activity_heads=1 AND assigned_units=0) THEN
 RAISE EXCEPTION 'SA29_VERIFICATION_FAILED'; END IF;
 IF EXISTS (SELECT 1 FROM unnest(ARRAY['anon','authenticated']) AS roles(role_name)
 CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) AS perms(privilege_name)
 WHERE has_table_privilege(roles.role_name,'public.sa_uniform_teacher_registry_24b',perms.privilege_name)) THEN
 RAISE EXCEPTION 'SA29_PUBLIC_ACCESS_DETECTED'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class WHERE oid='public.sa_uniform_teacher_registry_24b'::regclass AND relrowsecurity) THEN RAISE EXCEPTION 'SA29_RLS_REQUIRED'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.sa_uniform_teacher_registry_24b WHERE source_key='HEAD-65' AND master_teacher_id=65 AND grade='3' AND activity_name='ลูกเสือ' AND assignment_role='ACTIVITY_HEAD') THEN RAISE EXCEPTION 'SA29_HEAD_INVALID'; END IF;
END;
$verify$;
SELECT 'PASS_SA29_UNIFORM_REGISTRY_ROLLBACK' AS status, * FROM pg_temp.sa29_result;
ROLLBACK;
