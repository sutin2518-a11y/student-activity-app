-- SA-08 / SA-09: school advisor order 181/2569 + amendment 193/2569.
-- Run only in student-activity-app. No group-sports tables touched.
-- No deletion, no teacher_id modification, no auth/profile modification.
-- A snapshot guard aborts if the 2569 roster changed after the supplied export.
-- Missing / unconfirmed email: record the assignment with NULL email, not a guessed login.
BEGIN;
SET LOCAL lock_timeout = '8s';
SET LOCAL statement_timeout = '90s';
LOCK TABLE public.classroom_advisors, public.teachers IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE sa08_expected (
 id bigint PRIMARY KEY, academic_year text, grade_level text, classroom text,
 teacher_name text, teacher_email text, teacher_id uuid
) ON COMMIT DROP;
INSERT INTO sa08_expected VALUES
(1, '2569', '1', '1', 'นางสาวรุ่งรัตน์ พลนรัตน์', 'rungrat@chiangkham.ac.th', NULL),
(10, '2569', '1', '10', 'นางอัญชลี พรหมเสน', 'anchalee@chiangkham.ac.th', NULL),
(11, '2569', '1', '11', 'นางสาวนุชนารถ ใจรัตน์', 'nutchanat@chiangkham.ac.th', NULL),
(12, '2569', '1', '12', 'นายสุรเดช ดอกมะลิ', 'suradech@chiangkham.ac.th', NULL),
(13, '2569', '2', '1', 'นางสาวกนกพร โพธิเรือง', 'kanokphorn@chiangkham.ac.th', NULL),
(14, '2569', '2', '2', 'นางเพ็ญนีย์ ศรีคำ', 'pennee@chiangkham.ac.th', NULL),
(15, '2569', '2', '3', 'ว่าที่ ร.อ.กฤษณพงษ์ ปิงยศ', 'krisanapong@chiangkham.ac.th', NULL),
(16, '2569', '2', '4', 'นางญาโณทัย ถาคำวงค์', 'yanothai@chiangkham.ac.th', NULL),
(17, '2569', '2', '5', 'นางสาวอัจฉรา เวียงลอ', 'achara@chiangkham.ac.th', NULL),
(18, '2569', '2', '6', 'นางสาวโสภี เฉพาะตน', 'sopee@chiangkham.ac.th', NULL),
(19, '2569', '2', '7', 'นางสาวเพ็ญนภา อุดไชย', 'phennapa@chiangkham.ac.th', NULL),
(2, '2569', '1', '2', 'นางพิมพ์ชนาถ คำจันทร์', 'pimchanart@chiangkham.ac.th', NULL),
(20, '2569', '2', '8', 'นางศุทธิรัตน์ ทองภูมิพันธ์', 'suttirat@chiangkham.ac.th', NULL),
(21, '2569', '2', '9', 'นางปิยวรรณ จันทร์วัง', 'piyawan@chiangkham.ac.th', NULL),
(22, '2569', '2', '10', 'นางเดือนเพ็ญ อนุตรพงศ์', 'duenpen@chiangkham.ac.th', NULL),
(23, '2569', '2', '11', 'นางพัชรธรรณ์ โหจินดารัตน์', 'phachara@chiangkham.ac.th', NULL),
(24, '2569', '2', '12', 'นางรำเพย คำแดงดี', 'rampoey@chiangkham.ac.th', NULL),
(25, '2569', '3', '1', 'นายอนุพันธ์ มุสิกะ', 'anuphun@chiangkham.ac.th', NULL),
(26, '2569', '3', '2', 'นางอรพินท์ ยี่สิบแสน', 'aurapin@chiangkham.ac.th', NULL),
(27, '2569', '3', '3', 'นางวรรณพร กาติ๊บ', 'wannaporn@chiangkham.ac.th', NULL),
(28, '2569', '3', '4', 'นางสาวจินตนา อุทังไข', 'jintana.au@chiangkham.ac.th', NULL),
(29, '2569', '3', '5', 'นางสาวฤชุตา จันต๊ะคาด', 'ruechuta@chiangkham.ac.th', NULL),
(3, '2569', '1', '3', 'นางสาวจิราพร สมศรี', 'jiraporn.som@chiangkham.ac.th', NULL),
(30, '2569', '3', '6', 'นางสาวปิยธิดา เมืองมูล', 'piyathida@chiangkham.ac.th', NULL),
(31, '2569', '3', '7', 'นางสาวเบญจมาภรณ์ กระภูฤทธิ์', 'benchamarporn@chiangkham.ac.th', NULL),
(32, '2569', '3', '8', 'นางรุ่งทิพย์ ขันธวงค์', 'rungtip@chiangkham.ac.th', NULL),
(33, '2569', '3', '9', 'นางสาวกิติยากร สุริยกุล ณ อยุธยา', 'kitiyakorn@chiangkham.ac.th', NULL),
(34, '2569', '3', '10', 'นางสาวอรอุมา มหาวงศ์นัน', 'onuma@chiangkham.ac.th', NULL),
(35, '2569', '3', '11', 'นางสาวธัญญชล ทองสา', 'thanyachon@chiangkham.ac.th', NULL),
(36, '2569', '3', '12', 'นางอัจฉรานี ดาวชัย', 'autcharanee@chiangkham.ac.th', NULL),
(37, '2569', '4', '1', 'นายสุทิน เรืองนภารัตน์', 'sutin@chiangkham.ac.th', NULL),
(38, '2569', '4', '2', 'นางสาววรรณวิมล อธิคมธร', 'wanvimon@chiangkham.ac.th', NULL),
(39, '2569', '4', '3', 'นางสุพัตรา หอมนาน', 'supattra.hom@chiangkham.ac.th', NULL),
(4, '2569', '1', '4', 'นางสาววรรณวิไล ชุ่มใจ', 'wanwilai@chiangkham.ac.th', NULL),
(40, '2569', '4', '4', 'นางสาวดลปพชร ทิมคล้าย', 'weena@chiangkham.ac.th', NULL),
(41, '2569', '4', '5', 'นายสุธิวัตร วงศ์ใหญ่', 'suttiwat@chiangkham.ac.th', NULL),
(42, '2569', '4', '6', 'นางทัศนา พงศาวิภาวัฒน์', 'tassana@chiangkham.ac.th', NULL),
(43, '2569', '4', '7', 'นายภาณุพงษ์ กาติ๊บ', 'panupong@chiangkham.ac.th', NULL),
(44, '2569', '4', '8', 'นายวรัท หมั่นการ', 'warat@chiangkham.ac.th', NULL),
(45, '2569', '4', '9', 'นางจิณณ์ณิชา บุญวงศ์', 'jinnicha@chiangkham.ac.th', NULL),
(46, '2569', '4', '10', 'นางจรัญญา บัวดี', 'jaranya@chiangkham.ac.th', NULL),
(47, '2569', '4', '11', 'นายประหยัด ปันแปง', 'prayad@chiangkham.ac.th', NULL),
(48, '2569', '4', '12', 'นางสาวมลธิตา ใจดี', 'montita@chiangkham.ac.th', NULL),
(49, '2569', '5', '1', 'นางศรีไพร ฟ้าเลิศ', 'sriprai@chiangkham.ac.th', NULL),
(5, '2569', '1', '5', 'นางสาวสาริศา สุกิน', 'sarisa@chiangkham.ac.th', NULL),
(50, '2569', '5', '2', 'นางสาวพัชรี ไทยใหม่', 'patcharee@chiangkham.ac.th', NULL),
(51, '2569', '5', '3', 'นายอภิญญา ศุภการกำจร', 'apinya@chiangkham.ac.th', NULL),
(52, '2569', '5', '4', 'นางสาวิตรี สมฤทธิ์', 'sawittree@chiangkham.ac.th', NULL),
(53, '2569', '5', '5', 'นายวรเมศ ภัทรธาดา', 'woramet@chiangkham.ac.th', NULL),
(54, '2569', '5', '6', 'นางสาวนิภาวรรณ กันทะเนตร', 'nipawan@chiangkham.ac.th', NULL),
(55, '2569', '5', '7', 'นางสาวศิโรรัตน์ เตชะแก้ว', 'sirorat@chiangkham.ac.th', NULL),
(56, '2569', '5', '8', 'นางสาวปิยาภรณ์ ปรีเปรม', 'piyaporn@chiangkham.ac.th', NULL),
(57, '2569', '5', '9', 'นายนนธนัท ทานันท์', 'thapanin@chiangkham.ac.th', NULL),
(58, '2569', '5', '10', 'นางครองทรัพย์ วงศ์ใหญ่', 'khrongsap@chiangkham.ac.th', NULL),
(59, '2569', '5', '11', 'นางวันเพ็ญ พวงมะลิ', 'wanpen@chiangkham.ac.th', NULL),
(6, '2569', '1', '6', 'นางสาวสินิทธา ปรียาภัสกุล', 'sinitta@chiangkham.ac.th', NULL),
(60, '2569', '5', '12', 'นางสาวมัทนี คิดว่อง', 'matthani@chiangkham.ac.th', NULL),
(61, '2569', '6', '1', 'นางสาวชุมพร บุญศรี', 'chumporn@chiangkham.ac.th', NULL),
(62, '2569', '6', '2', 'นางสาวกมลวรรณ จิตรีพล', 'kamonwan@chiangkham.ac.th', NULL),
(63, '2569', '6', '3', 'นายปวินท์ เบิกบาน', 'pawin@chiangkham.ac.th', NULL),
(64, '2569', '6', '4', 'นางปฏิธาน ตันบูรณา', 'patitan@chiangkham.ac.th', NULL),
(65, '2569', '6', '5', 'นายนพฤทธิ์ ฟักแก้ว', 'nopparit@chiangkham.ac.th', NULL),
(66, '2569', '6', '6', 'นายณัฐภาส นามแสงโคตร', 'nuttapas@chiangkham.ac.th', NULL),
(67, '2569', '6', '7', 'นายยงยุทธ โขนภูมิเขียว', 'yongyuth.thai@chiangkham.ac.th', NULL),
(68, '2569', '6', '8', 'นางสาวกัลยาณี งามดี', 'kanlayanee@chiangkham.ac.th', NULL),
(69, '2569', '6', '9', 'นางอชิญา ป้อเฮือน', 'achiraya@chiangkham.ac.th', NULL),
(7, '2569', '1', '7', 'นายภีมเมธา มีชำนาญ', 'pheemmetha@chiangkham.ac.th', NULL),
(70, '2569', '6', '10', 'นางสาวกัลยาณี ศรีสุขพันธ์', 'kanlayanee.sri@chiangkham.ac.th', NULL),
(71, '2569', '6', '11', 'นางสาวดุษณีย์ ศรีจันทร์', 'dusanee@chiangkham.ac.th', NULL),
(72, '2569', '6', '12', 'นางเรืองอุไร เวียงคำ', 'ruangurai@chiangkham.ac.th', NULL),
(8, '2569', '1', '8', 'นางอุบลรัตน์ คำแก่น', 'ubonrat@chiangkham.ac.th', NULL),
(9, '2569', '1', '9', 'นายประการ วงศ์ใหญ่', 'prakarn@chiangkham.ac.th', NULL);
CREATE TEMP TABLE sa08_roster (
 grade_level text NOT NULL, classroom text NOT NULL, teacher_name text NOT NULL,
 order_position text NOT NULL, source_order text NOT NULL, candidate_email text,
 teacher_email text, existing_id bigint UNIQUE, action text NOT NULL,
 PRIMARY KEY (grade_level,classroom,teacher_name)
) ON COMMIT DROP;
INSERT INTO sa08_roster VALUES
('1', '1', 'นายโชติ ขันทะบุตร', 'รองหัวหน้าระดับคนที่ 1', '181/2569', 'chote@chiangkham.ac.th', 'chote@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('1', '1', 'นางสาวรุ่งรัตน์ พลนรัตน์', 'ครูที่ปรึกษา', '181/2569', 'rungrat@chiangkham.ac.th', 'rungrat@chiangkham.ac.th', 1, 'KEEP_EXISTING'),
('1', '2', 'นางพิมพ์ชนาถ คำจันทร์', 'ครูที่ปรึกษา', '181/2569', 'pimchanart@chiangkham.ac.th', 'pimchanart@chiangkham.ac.th', 2, 'KEEP_EXISTING'),
('1', '2', 'นางสาวสุมิตรา มลิวัลย์', 'ครูที่ปรึกษา', '181/2569', 'sumitra@chiangkham.ac.th', 'sumitra@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('1', '3', 'นางสาวจิราพร สมศรี', 'ครูที่ปรึกษา', '181/2569', 'jiraporn.som@chiangkham.ac.th', 'jiraporn.som@chiangkham.ac.th', 3, 'KEEP_EXISTING'),
('1', '3', 'นายประสงค์ อิ่นคำ', 'ครูที่ปรึกษา', '181/2569', 'prasong@chiangkham.ac.th', 'prasong@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('1', '4', 'นางสาววรรณวิไล ชุ่มใจ', 'ครูที่ปรึกษา', '181/2569', 'wanwilai@chiangkham.ac.th', 'wanwilai@chiangkham.ac.th', 4, 'KEEP_EXISTING'),
('1', '4', 'ว่าที่ร้อยตรีหญิงดวงฤทัย มุ่งเหมือย', 'ครูที่ปรึกษา', '181/2569', 'duangruthai@chiangkham.ac.th', 'duangruthai@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('1', '5', 'นางสาวสาริศา สุกิน', 'ครูที่ปรึกษา', '181/2569', 'sarisa@chiangkham.ac.th', 'sarisa@chiangkham.ac.th', 5, 'KEEP_EXISTING'),
('1', '5', 'นางประวินวรรณ ธรรมโม', 'ครูที่ปรึกษา', '181/2569', 'prawinwan@chiangkham.ac.th', 'prawinwan@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('1', '6', 'นายพชรพล บุญประเสริฐ', 'ครูที่ปรึกษา', '181/2569', 'pacharapol@chiangkham.ac.th', 'pacharapol@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('1', '6', 'นางสาวสินิทธา ปรียาภัสกุล', 'ครูที่ปรึกษา', '181/2569', 'sinitta@chiangkham.ac.th', 'sinitta@chiangkham.ac.th', 6, 'KEEP_EXISTING'),
('1', '7', 'นายภีมเมธา มีชำนาญ', 'ครูที่ปรึกษา', '181/2569', 'pheemmetha@chiangkham.ac.th', 'pheemmetha@chiangkham.ac.th', 7, 'KEEP_EXISTING'),
('1', '7', 'นายปริญญ์ พันธ์ดี', 'ครูที่ปรึกษา', '181/2569', 'parin@chiangkham.ac.th', 'parin@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('1', '8', 'นายเฉลิมศักดิ์ เสาร์จันทร์', 'ครูที่ปรึกษา', '181/2569', 'chalermsak@chiangkham.ac.th', 'chalermsak@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('1', '8', 'นางอุบลรัตน์ คำแก่น', 'ครูที่ปรึกษา', '181/2569', 'ubonrat@chiangkham.ac.th', 'ubonrat@chiangkham.ac.th', 8, 'KEEP_EXISTING'),
('1', '9', 'นายประการ วงศ์ใหญ่', 'ครูที่ปรึกษา', '181/2569', 'prakarn@chiangkham.ac.th', 'prakarn@chiangkham.ac.th', 9, 'KEEP_EXISTING'),
('1', '10', 'นางอัญชลี พรหมเสน', 'ครูที่ปรึกษา', '181/2569', 'anchalee@chiangkham.ac.th', 'anchalee@chiangkham.ac.th', 10, 'KEEP_EXISTING'),
('1', '10', 'นางนงค์ลักษณ์ ประมล', 'ครูที่ปรึกษา', '181/2569', 'nongluck@chiangkham.ac.th', 'nongluck@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('1', '10', 'Mr. Alex Ndung''u Gitiya', 'ครูที่ปรึกษา', '181/2569', NULL, NULL, NULL, 'PENDING_EMAIL'),
('1', '11', 'นางขวัญกมล จางวิริยะ', 'หัวหน้าระดับ', '181/2569', 'khwankamon@chiangkham.ac.th', 'khwankamon@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('1', '11', 'นางสาวนุชนารถ ใจรัตน์', 'เลขานุการ', '181/2569', 'nutchanat@chiangkham.ac.th', 'nutchanat@chiangkham.ac.th', 11, 'KEEP_EXISTING'),
('1', '12', 'นายสุรเดช ดอกมะลิ', 'รองหัวหน้าระดับคนที่ 2', '181/2569', 'suradech@chiangkham.ac.th', 'suradech@chiangkham.ac.th', 12, 'KEEP_EXISTING'),
('1', '12', 'นางเจนจิรา เดชวงศ์ษา', 'ครูที่ปรึกษา', '181/2569', 'jenjira@chiangkham.ac.th', 'jenjira@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('2', '1', 'นางสาวกนกพร โพธิเรือง', 'ครูที่ปรึกษา', '181/2569', 'kanokphorn@chiangkham.ac.th', 'kanokphorn@chiangkham.ac.th', 13, 'KEEP_EXISTING'),
('2', '1', 'นางสาวกนกลักษณ์ กาติ๊บ', 'ครูที่ปรึกษา', '181/2569', 'piyanut@chiangkham.ac.th', 'piyanut@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('2', '2', 'นางสาวกษิรา ชรัศมิ์ศุภา', 'หัวหน้าระดับ', '181/2569', 'kasira@chiangkham.ac.th', 'kasira@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('2', '2', 'นางเพ็ญนีย์ ศรีคำ', 'เหรัญญิก', '181/2569', 'pennee@chiangkham.ac.th', 'pennee@chiangkham.ac.th', 14, 'KEEP_EXISTING'),
('2', '3', 'ว่าที่ ร.อ. กฤษณพงษ์ ปิงยศ', 'ครูที่ปรึกษา', '181/2569', 'krisanapong@chiangkham.ac.th', 'krisanapong@chiangkham.ac.th', 15, 'KEEP_EXISTING'),
('2', '4', 'นางญาโณทัย ถาคำวงค์', 'ครูที่ปรึกษา', '181/2569', 'yanothai@chiangkham.ac.th', 'yanothai@chiangkham.ac.th', 16, 'KEEP_EXISTING'),
('2', '4', 'นายอนันต์ งามดี', 'ครูที่ปรึกษา', '181/2569', 'anan.ngam@chiangkham.ac.th', 'anan.ngam@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('2', '5', 'นางสาวอัจฉรา เวียงลอ', 'ครูที่ปรึกษา', '181/2569', 'achara@chiangkham.ac.th', 'achara@chiangkham.ac.th', 17, 'KEEP_EXISTING'),
('2', '6', 'นางสาวโสภี เฉพาะตน', 'ผู้ช่วยเลขานุการ', '181/2569', 'sopee@chiangkham.ac.th', 'sopee@chiangkham.ac.th', 18, 'KEEP_EXISTING'),
('2', '6', 'นายสุริยา สายใจดี', 'ครูที่ปรึกษา', '181/2569', 'suriya_s@chiangkham.ac.th', 'suriya_s@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('2', '7', 'นางสาวเพ็ญนภา อุดไชย', 'เลขานุการ', '181/2569', 'phennapa@chiangkham.ac.th', 'phennapa@chiangkham.ac.th', 19, 'KEEP_EXISTING'),
('2', '7', 'นางสาวบงกชวรรณ มีลือกิจ', 'ครูที่ปรึกษา', '181/2569', 'bongkotwan@chiangkham.ac.th', 'bongkotwan@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('2', '8', 'นางศุทธิรัตน์ ทองภูมิพันธ์', 'ครูที่ปรึกษา', '181/2569', 'suttirat@chiangkham.ac.th', 'suttirat@chiangkham.ac.th', 20, 'KEEP_EXISTING'),
('2', '8', 'นางสิริกร สิริสุขเพิ่มพูน', 'ครูที่ปรึกษา', '181/2569', 'sirikorn@chiangkham.ac.th', 'sirikorn@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('2', '9', 'นางปิยวรรณ จันทร์วัง', 'รองหัวหน้าระดับคนที่ 2', '181/2569', 'piyawan@chiangkham.ac.th', 'piyawan@chiangkham.ac.th', 21, 'KEEP_EXISTING'),
('2', '9', 'นายธัชชัย สมมุติแก้ว', 'ครูที่ปรึกษา', '181/2569', 'thachchai@chiangkham.ac.th', NULL, NULL, 'PENDING_STATUS'),
('2', '10', 'นางเดือนเพ็ญ อนุตรพงศ์', 'ครูที่ปรึกษา', '181/2569', 'duenpen@chiangkham.ac.th', 'duenpen@chiangkham.ac.th', 22, 'KEEP_EXISTING'),
('2', '10', 'นายเสกสรร มีสุข', 'ครูที่ปรึกษา', '181/2569', 'seksan@chiangkham.ac.th', 'seksan@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('2', '10', 'Ms. Moureen Njeri Munyi', 'ครูที่ปรึกษา', '181/2569', NULL, NULL, NULL, 'PENDING_EMAIL'),
('2', '11', 'นางพัชรธรรณ์ โหจินดารัตน์', 'รองหัวหน้าระดับคนที่ 1', '181/2569', 'phachara@chiangkham.ac.th', 'phachara@chiangkham.ac.th', 23, 'KEEP_EXISTING'),
('2', '11', 'นายศิวกรณ์ รอดภัย', 'ครูที่ปรึกษา', '181/2569', 'siwakorn@chiangkham.ac.th', 'siwakorn@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('2', '12', 'นายธัญญพิสิฐฐ์ ธุระ', 'ครูที่ปรึกษา', '181/2569', 'tunyapisit@chiangkham.ac.th', 'tunyapisit@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('2', '12', 'นางรำเพย ดำแดงดี', 'ครูที่ปรึกษา', '181/2569', 'rampoey@chiangkham.ac.th', 'rampoey@chiangkham.ac.th', 24, 'EXISTING_STATUS_REVIEW'),
('3', '1', 'นางรุจิรา แสงศรีจันทร์', 'รองหัวหน้าระดับคนที่ 1', '181/2569', 'rujira@chiangkham.ac.th', 'rujira@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('3', '1', 'นายอนุพันธ์ มุสิกะ', 'รองหัวหน้าระดับคนที่ 2', '181/2569', 'anuphan@chiangkham.ac.th', 'anuphun@chiangkham.ac.th', 25, 'EXISTING_EMAIL_CONFLICT'),
('3', '2', 'นางสาวณัฐกานต์ ห้ากี', 'ครูที่ปรึกษา', '181/2569', 'nattakan@chiangkham.ac.th', 'nattakan@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('3', '2', 'นางอรพินท์ ยี่สิบแสน', 'ครูที่ปรึกษา', '181/2569', 'aurapin@chiangkham.ac.th', 'aurapin@chiangkham.ac.th', 26, 'KEEP_EXISTING'),
('3', '3', 'นางวรรณพร กาติ๊บ', 'ครูที่ปรึกษา', '181/2569', 'wannaporn@chiangkham.ac.th', 'wannaporn@chiangkham.ac.th', 27, 'KEEP_EXISTING'),
('3', '3', 'นายเอกณรงค์ หอมนาน', 'ครูที่ปรึกษา', '181/2569', 'aeknarong@chiangkham.ac.th', 'aeknarong@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('3', '4', 'นางสาวจินตนา อุทังไข', 'เลขานุการ', '181/2569', 'jintana.au@chiangkham.ac.th', 'jintana.au@chiangkham.ac.th', 28, 'KEEP_EXISTING'),
('3', '4', 'นางสาวอุไรวรรณ สันแก้ว', 'ผู้ช่วยเหรัญญิก', '181/2569', 'uraiwan@chiangkham.ac.th', 'uraiwan@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('3', '5', 'นางสาวฤชุตา จันต๊ะคาด', 'ครูที่ปรึกษา', '181/2569', 'ruechuta@chiangkham.ac.th', 'ruechuta@chiangkham.ac.th', 29, 'KEEP_EXISTING'),
('3', '5', 'นางสาวเพ็ญสิริ กาชัย', 'ครูที่ปรึกษา', '181/2569', 'pensiri@chiangkham.ac.th', 'pensiri@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('3', '6', 'นายนาทธพงค์ แก้วสุข', 'หัวหน้าระดับ', '181/2569', 'nattapong@chiangkham.ac.th', 'nattapong@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('3', '6', 'นางสาวปิยธิดา เมืองมูล', 'ครูที่ปรึกษา', '181/2569', 'piyathida@chiangkham.ac.th', 'piyathida@chiangkham.ac.th', 30, 'KEEP_EXISTING'),
('3', '7', 'นางจิราพร บุญประเสริฐ', 'ครูที่ปรึกษา', '181/2569', 'jiraporn.boon@chiangkham.ac.th', 'jiraporn.boon@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('3', '7', 'นางสาวเบญจมาภรณ์ กระภูฤทธิ์', 'ครูที่ปรึกษา', '181/2569', 'benchamarporn@chiangkham.ac.th', 'benchamarporn@chiangkham.ac.th', 31, 'KEEP_EXISTING'),
('3', '8', 'นางรุ่งทิพย์ ขันธวงค์', 'ครูที่ปรึกษา', '181/2569', 'rungtip@chiangkham.ac.th', 'rungtip@chiangkham.ac.th', 32, 'KEEP_EXISTING'),
('3', '8', 'นางสาวจีราพรรณ จินโจ', 'ครูที่ปรึกษา', '181/2569', 'chiraphan@chiangkham.ac.th', 'chiraphan@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('3', '9', 'นางสาวชนันท์ธิดา ใจคำสุข', 'เหรัญญิก', '181/2569', 'chananthida@chiangkham.ac.th', 'chananthida@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('3', '9', 'นางสาวกิติยากร สุริยกุล ณ อยุธยา', 'ผู้ช่วยเลขานุการ', '181/2569', 'kitiyakorn@chiangkham.ac.th', 'kitiyakorn@chiangkham.ac.th', 33, 'KEEP_EXISTING'),
('3', '10', 'นางสาวชฎาพา มุงคุณคำซาว', 'ครูที่ปรึกษา', '181/2569', 'chadapha@chiangkham.ac.th', 'chadapha@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('3', '10', 'นางสาวอรอุมา มหาวงศ์นัน', 'ครูที่ปรึกษา', '181/2569', 'onuma@chiangkham.ac.th', 'onuma@chiangkham.ac.th', 34, 'KEEP_EXISTING'),
('3', '10', 'Mr. Brady Green', 'ครูที่ปรึกษา', '181/2569', NULL, NULL, NULL, 'PENDING_EMAIL'),
('3', '11', 'นางสาวธัญญชล ทองสา', 'ครูที่ปรึกษา', '181/2569', 'thanyachon@chiangkham.ac.th', 'thanyachon@chiangkham.ac.th', 35, 'KEEP_EXISTING'),
('3', '11', 'นายอภิเษก คนึงคิด', 'ครูที่ปรึกษา', '181/2569', 'apisek@chiangkham.ac.th', 'apisek@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('3', '12', 'นางอัจฉราณี ดาวชัย', 'ครูที่ปรึกษา', '181/2569', 'autcharanee@chiangkham.ac.th', 'autcharanee@chiangkham.ac.th', 36, 'KEEP_EXISTING'),
('3', '12', 'นายชัยณรงค์ พุทธิมา', 'ครูที่ปรึกษา', '181/2569', 'chainarong@chiangkham.ac.th', 'chainarong@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('4', '1', 'นายสุทิน เรืองนภารัตน์', 'ครูที่ปรึกษา', '181/2569', 'sutin@chiangkham.ac.th', 'sutin@chiangkham.ac.th', 37, 'KEEP_EXISTING'),
('4', '1', 'นางปาริชาติ ราษี', 'ครูที่ปรึกษา', '181/2569', 'parichart@chiangkham.ac.th', 'parichart@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('4', '2', 'นางสาววรรณวิมล อธิคมธร', 'ครูที่ปรึกษา', '181/2569', 'wanvimon@chiangkham.ac.th', 'wanvimon@chiangkham.ac.th', 38, 'KEEP_EXISTING'),
('4', '2', 'นางภรณ์ทิพย์ ดวงสิงห์คำ', 'ครูที่ปรึกษา', '181/2569', 'porntip@chiangkham.ac.th', 'porntip@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('4', '3', 'นางสุพัตรา หอมนาน', 'รองหัวหน้าระดับคนที่ 2', '181/2569', 'supattra.hom@chiangkham.ac.th', 'supattra.hom@chiangkham.ac.th', 39, 'KEEP_EXISTING'),
('4', '3', 'นางพิชญา ยะสาดายัน', 'ครูที่ปรึกษา', '181/2569', 'pitchaya@chiangkham.ac.th', 'pitchaya@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('4', '4', 'นางสาวดลปพชร ทิมคล้าย', 'ครูที่ปรึกษา', '181/2569', 'weena@chiangkham.ac.th', 'weena@chiangkham.ac.th', 40, 'KEEP_EXISTING'),
('4', '4', 'นายพีรภพ แก้วคำปา', 'ครูที่ปรึกษา', '181/2569', 'peerapob@chiangkham.ac.th', 'peerapob@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('4', '5', 'นายอัครเดช มัลลิกะมาลย์', 'ครูที่ปรึกษา', '181/2569', 'akaradach@chiangkham.ac.th', 'akaradach@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('4', '5', 'นายสุธิวัตร วงศ์ใหญ่', 'ครูที่ปรึกษา', '181/2569', 'suttiwat@chiangkham.ac.th', 'suttiwat@chiangkham.ac.th', 41, 'KEEP_EXISTING'),
('4', '6', 'นางทัศนา พงศาวิภาวัฒน์', 'เลขานุการ', '181/2569', 'tassana@chiangkham.ac.th', 'tassana@chiangkham.ac.th', 42, 'KEEP_EXISTING'),
('4', '6', 'นางสาวรัตนพรรณ วังดี', 'ครูที่ปรึกษา', '181/2569', 'rattanapan@chiangkham.ac.th', 'rattanapan@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('4', '7', 'นายภัทรพล เมืองก้อน', 'หัวหน้าระดับ', '181/2569', 'phattaraphon@chiangkham.ac.th', 'phattaraphon@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('4', '7', 'นายภาณุพงษ์ กาติ๊บ', 'ครูที่ปรึกษา', '181/2569', 'panupong@chiangkham.ac.th', 'panupong@chiangkham.ac.th', 43, 'KEEP_EXISTING'),
('4', '8', 'นางยุพิน ลครแก้ว', 'ครูที่ปรึกษา', '181/2569', 'yuphin@chiangkham.ac.th', 'yuphin@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('4', '8', 'นายวรัท หมั่นการ', 'รองหัวหน้าระดับคนที่ 1', '181/2569', 'warat@chiangkham.ac.th', 'warat@chiangkham.ac.th', 44, 'KEEP_EXISTING'),
('4', '9', 'นางจิณณ์ณิชา บุญวงศ์', 'ครูที่ปรึกษา', '181/2569', 'jinnicha@chiangkham.ac.th', 'jinnicha@chiangkham.ac.th', 45, 'KEEP_EXISTING'),
('4', '9', 'นางสุวรรณรักษ์ มาสุข', 'ครูที่ปรึกษา', '181/2569', 'suwannarak@chiangkham.ac.th', 'suwannarak@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('4', '10', 'นางจรัญญา บัวดี', 'ครูที่ปรึกษา', '181/2569', 'jaranya@chiangkham.ac.th', 'jaranya@chiangkham.ac.th', 46, 'KEEP_EXISTING'),
('4', '10', 'นายธนากานต์ วงค์คม', 'ครูที่ปรึกษา', '181/2569', 'thanakarn@chiangkham.ac.th', 'thanakarn@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('4', '10', 'Mr. Jalal Taba Jamel', 'ครูที่ปรึกษา', '181/2569', NULL, NULL, NULL, 'PENDING_EMAIL'),
('4', '11', 'นายประหยัด ปันแปง', 'ครูที่ปรึกษา', '181/2569', 'prayad@chiangkham.ac.th', 'prayad@chiangkham.ac.th', 47, 'KEEP_EXISTING'),
('4', '11', 'นางสายรุ่ง มีหลาย', 'ครูที่ปรึกษา', '181/2569', 'sayrung@chiangkham.ac.th', 'sayrung@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('4', '12', 'นางสาวมลธิตา ใจดี', 'ครูที่ปรึกษา', '181/2569', 'montita@chiangkham.ac.th', 'montita@chiangkham.ac.th', 48, 'KEEP_EXISTING'),
('4', '12', 'นายศราวุฒิ จินดา', 'ครูที่ปรึกษา', '181/2569', 'sarawut@chiangkham.ac.th', 'sarawut@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('5', '1', 'นางศรีไพร ฟ้าเลิศ', 'รองหัวหน้าระดับคนที่ 2', '181/2569', 'sriprai@chiangkham.ac.th', 'sriprai@chiangkham.ac.th', 49, 'KEEP_EXISTING'),
('5', '1', 'นางเกษร สิงห์โตนาท', 'ครูที่ปรึกษา', '181/2569', 'kesorn@chiangkham.ac.th', NULL, NULL, 'PENDING_STATUS'),
('5', '2', 'นางสาวพัชรี ไทยใหม่', 'ครูที่ปรึกษา', '181/2569', 'patcharee@chiangkham.ac.th', 'patcharee@chiangkham.ac.th', 50, 'KEEP_EXISTING'),
('5', '2', 'นางสาวบุณยนุช พงษ์ดี', 'ผู้ช่วยเลขานุการ', '181/2569', 'bunyanuch@chiangkham.ac.th', 'bunyanuch@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('5', '3', 'นายอภิญญา ศุภการกำจร', 'ครูที่ปรึกษา', '181/2569', 'apinya@chiangkham.ac.th', 'apinya@chiangkham.ac.th', 51, 'KEEP_EXISTING'),
('5', '3', 'นางสาวปาริชาต แซ่จัง', 'ครูที่ปรึกษา', '181/2569', 'parichat@chiangkham.ac.th', 'parichat@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('5', '4', 'นางสวลี กันทาดง', 'ครูที่ปรึกษา', '181/2569', 'sawalee@chiangkham.ac.th', 'sawalee@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('5', '4', 'นางสาวิตรี สมฤทธิ์', 'หัวหน้าระดับ', '181/2569', 'sawittree@chiangkham.ac.th', 'sawittree@chiangkham.ac.th', 52, 'KEEP_EXISTING'),
('5', '5', 'นางวราภรณ์ จันธิมา', 'ครูที่ปรึกษา', '181/2569', 'waraporn@chiangkham.ac.th', 'waraporn@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('5', '5', 'นายวรเมศ ภัทรธาดา', 'ครูที่ปรึกษา', '181/2569', 'woramet@chiangkham.ac.th', 'woramet@chiangkham.ac.th', 53, 'KEEP_EXISTING'),
('5', '6', 'นางสาวนิภาวรรณ กันทะเนตร', 'ครูที่ปรึกษา', '181/2569', 'nipawan@chiangkham.ac.th', 'nipawan@chiangkham.ac.th', 54, 'KEEP_EXISTING'),
('5', '6', 'นางสาวศิริขวัญ กัลยา', 'ครูที่ปรึกษา', '181/2569', 'sirikhwan@chiangkham.ac.th', 'sirikhwan@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('5', '7', 'นางสาวศิโรรัตน์ เตชะแก้ว', 'ครูที่ปรึกษา', '181/2569', 'sirorat@chiangkham.ac.th', 'sirorat@chiangkham.ac.th', 55, 'KEEP_EXISTING'),
('5', '7', 'นายญฎานิตา ไกลถิ่น', 'ครูที่ปรึกษา', '181/2569', 'yadanita@chiangkham.ac.th', 'yadanita@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('5', '8', 'นางสาวปิยาภรณ์ ปรีเปรม', 'ครูที่ปรึกษา', '181/2569', 'piyaporn@chiangkham.ac.th', 'piyaporn@chiangkham.ac.th', 56, 'KEEP_EXISTING'),
('5', '8', 'นายพงษ์พัฒน์ เมืองมูล', 'ครูที่ปรึกษา', '181/2569', 'pongpat@chiangkham.ac.th', 'pongpat@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('5', '9', 'นางสาวกานดา พงศ์นภารัตน์', 'ครูที่ปรึกษา', '181/2569', 'kanda@chiangkham.ac.th', 'kanda@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('5', '9', 'นางณอภัย พวงมะลิ', 'ครูที่ปรึกษา', '193/2569', 'naapai@chiangkham.ac.th', 'naapai@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('5', '10', 'นางครองทรัพย์ วงศ์ใหญ่', 'ครูที่ปรึกษา', '181/2569', 'khrongsap@chiangkham.ac.th', 'khrongsap@chiangkham.ac.th', 58, 'KEEP_EXISTING'),
('5', '10', 'นางสาวพีรยา เกเย็น', 'ครูที่ปรึกษา', '181/2569', 'peeraya@chiangkham.ac.th', 'peeraya@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('5', '10', 'Mr. Russel Jadded G. Abedin', 'ครูที่ปรึกษา', '181/2569', NULL, NULL, NULL, 'PENDING_EMAIL'),
('5', '11', 'นายนนธนัท ทานันท์', 'ครูที่ปรึกษา', '193/2569', 'thapanin@chiangkham.ac.th', 'thapanin@chiangkham.ac.th', 57, 'KEEP_EXISTING'),
('5', '11', 'นางสาววันเพ็ญ พวงมะลิ', 'เลขานุการ', '181/2569', 'wanpen@chiangkham.ac.th', 'wanpen@chiangkham.ac.th', 59, 'KEEP_EXISTING'),
('5', '12', 'นางสาวมัทนี คิดว่อง', 'ครูที่ปรึกษา', '181/2569', 'matthani@chiangkham.ac.th', 'matthani@chiangkham.ac.th', 60, 'KEEP_EXISTING'),
('5', '12', 'นางสาวน้ำทิพย์ คงทน', 'ครูที่ปรึกษา', '181/2569', 'namthip@chiangkham.ac.th', 'namthip@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('6', '1', 'นางสาวชุมพร บุญศรี', 'ครูที่ปรึกษา', '181/2569', 'chumporn@chiangkham.ac.th', 'chumporn@chiangkham.ac.th', 61, 'KEEP_EXISTING'),
('6', '1', 'นายทินกร เผ่ากันทะ', 'ครูที่ปรึกษา', '181/2569', 'tinnakorn@chiangkham.ac.th', 'tinnakorn@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('6', '2', 'นางสาวกมลวรรณ จิตรีพล', 'ครูที่ปรึกษา', '181/2569', 'kamonwan@chiangkham.ac.th', 'kamonwan@chiangkham.ac.th', 62, 'KEEP_EXISTING'),
('6', '2', 'นางฐิฏิวรฎา เสาร์จันทร์', 'ครูที่ปรึกษา', '181/2569', 'thitiworada@chiangkham.ac.th', 'thitiworada@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('6', '3', 'นางลัดดาวรรณ นุ่มนวล', 'ครูที่ปรึกษา', '181/2569', 'laddawan@chiangkham.ac.th', 'laddawan@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('6', '3', 'นายปวินท์ เบิกบาน', 'ครูที่ปรึกษา', '181/2569', 'pawin@chiangkham.ac.th', 'pawin@chiangkham.ac.th', 63, 'KEEP_EXISTING'),
('6', '4', 'นางสาวภาณี จันทร์คำ', 'ครูที่ปรึกษา', '181/2569', 'phanee@chiangkham.ac.th', 'phanee@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('6', '4', 'นางปฏิธาน ตันบูรณา', 'ครูที่ปรึกษา', '181/2569', 'patitan@chiangkham.ac.th', 'patitan@chiangkham.ac.th', 64, 'KEEP_EXISTING'),
('6', '5', 'นายศักดิพันธุ์ มั่นคง', 'ครูที่ปรึกษา', '181/2569', 'sakdiphan@chiangkham.ac.th', 'sakdiphan@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('6', '5', 'นายนพฤทธิ์ ฟักแก้ว', 'ครูที่ปรึกษา', '181/2569', 'nopparit@chiangkham.ac.th', 'nopparit@chiangkham.ac.th', 65, 'KEEP_EXISTING'),
('6', '6', 'นางสาวสายทอง แก้วนันทะ', 'ครูที่ปรึกษา', '181/2569', 'saithong@chiangkham.ac.th', 'saithong@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('6', '6', 'นายณัฐภาส นามแสงโคตร', 'เลขานุการ', '181/2569', 'nuttapas@chiangkham.ac.th', 'nuttapas@chiangkham.ac.th', 66, 'KEEP_EXISTING'),
('6', '7', 'นายยงยุทธ โขนภูเขียว', 'ครูที่ปรึกษา', '181/2569', 'yongyuth.thai@chiangkham.ac.th', 'yongyuth.thai@chiangkham.ac.th', 67, 'KEEP_EXISTING'),
('6', '7', 'นายประสิทธิ์ บุญประเสริฐ', 'ครูที่ปรึกษา', '181/2569', 'prasit@chiangkham.ac.th', 'prasit@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('6', '8', 'นางยลภัทร มั่นคง', 'ครูที่ปรึกษา', '181/2569', 'namkharng@chiangkham.ac.th', 'namkharng@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('6', '8', 'นางสาวกัลยาณี งามดี', 'ครูที่ปรึกษา', '181/2569', 'kanlayanee@chiangkham.ac.th', 'kanlayanee@chiangkham.ac.th', 68, 'KEEP_EXISTING'),
('6', '9', 'นางอชิรญา ป้อเฮือน', 'หัวหน้าระดับ', '181/2569', 'achiraya@chiangkham.ac.th', 'achiraya@chiangkham.ac.th', 69, 'KEEP_EXISTING'),
('6', '9', 'นายพัทธดนย์ อุดมสันติ', 'ครูที่ปรึกษา', '181/2569', 'pattadon@chiangkham.ac.th', 'pattadon@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('6', '10', 'นายธนดล พุทธสาร', 'รองหัวหน้าระดับคนที่ 2', '181/2569', 'tanadon@chiangkham.ac.th', 'tanadon@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('6', '10', 'นางสาวกัลยาณี ศรีสุขพันธ์', 'ครูที่ปรึกษา', '181/2569', 'kanlayanee.sri@chiangkham.ac.th', 'kanlayanee.sri@chiangkham.ac.th', 70, 'EXISTING_STATUS_REVIEW'),
('6', '11', 'นายศักดิ์ดาวุฒิ เมืองก้อน', 'รองหัวหน้าระดับคนที่ 1', '181/2569', 'sakdawoot_m@chiangkham.ac.th', 'sakdawoot_m@chiangkham.ac.th', NULL, 'ADD_EMAIL'),
('6', '11', 'นางสาวดุษณีย์ ศรีจันทร์', 'ครูที่ปรึกษา', '181/2569', 'dusanee@chiangkham.ac.th', 'dusanee@chiangkham.ac.th', 71, 'KEEP_EXISTING'),
('6', '12', 'นางเรืองอุไร เวียงคำ', 'ครูที่ปรึกษา', '181/2569', 'ruangurai@chiangkham.ac.th', 'ruangurai@chiangkham.ac.th', 72, 'KEEP_EXISTING'),
('6', '12', 'นายสันติ หอมนาน', 'ครูที่ปรึกษา', '181/2569', 'santi@chiangkham.ac.th', 'santi@chiangkham.ac.th', NULL, 'ADD_EMAIL');
CREATE TEMP TABLE sa08_teacher_names (id bigint PRIMARY KEY, old_name text NOT NULL, new_name text NOT NULL) ON COMMIT DROP;
INSERT INTO sa08_teacher_names VALUES
(1, 'นางจิณณ์ณิชา  บุญวงศ์', 'นางจิณณ์ณิชา บุญวงศ์'),
(2, 'นางสาวรุ่งรัตน์  พลนรัตน์', 'นางสาวรุ่งรัตน์ พลนรัตน์'),
(3, 'นางรำเพย   คำแดงดี', 'นางรำเพย ดำแดงดี'),
(4, 'นางสวลี  กันทาดง', 'นางสวลี กันทาดง'),
(5, 'นายยงยุทธ  โขนภูเขียว', 'นายยงยุทธ โขนภูเขียว'),
(6, 'นางรุจิรา  แสงศรีจันทร์', 'นางรุจิรา แสงศรีจันทร์'),
(7, 'นายนนธนัท  ทานันท์', 'นายนนธนัท ทานันท์'),
(8, 'นางนงค์ลักษณ์  ประมล', 'นางนงค์ลักษณ์ ประมล'),
(9, 'นางสาวกัลยาณี  งามดี', 'นางสาวกัลยาณี งามดี'),
(10, 'นางเพ็ญนภา  อุดไชย', 'นางสาวเพ็ญนภา อุดไชย'),
(12, 'นางสาววรรณวิไล  ชุ่มใจ', 'นางสาววรรณวิไล ชุ่มใจ'),
(14, 'นายประการ  วงศ์ใหญ่', 'นายประการ วงศ์ใหญ่'),
(15, 'นางปิยวรรณ  จันทร์วัง', 'นางปิยวรรณ จันทร์วัง'),
(17, 'นางสาวปิยาภรณ์  ปรีเปรม', 'นางสาวปิยาภรณ์ ปรีเปรม'),
(18, 'นางวราภรณ์   จันธิมา', 'นางวราภรณ์ จันธิมา'),
(22, 'นายนาทธพงค์  แก้วสุข', 'นายนาทธพงค์ แก้วสุข'),
(23, 'นางสาวกานดา  พงศ์นภารักษ์', 'นางสาวกานดา พงศ์นภารัตน์'),
(24, 'นางสาวเบญจมาภรณ์  กระภูฤทธิ์', 'นางสาวเบญจมาภรณ์ กระภูฤทธิ์'),
(25, 'นายพชรพล  บุญประเสริฐ', 'นายพชรพล บุญประเสริฐ'),
(27, 'นายสุธิวัตร  วงศ์ใหญ่', 'นายสุธิวัตร วงศ์ใหญ่'),
(28, 'นางอุบลรัตน์  คำแก่น', 'นางอุบลรัตน์ คำแก่น'),
(29, 'นายธนดล  พุทธสาร', 'นายธนดล พุทธสาร'),
(32, 'นางสาวโสภี  เฉพาะตน', 'นางสาวโสภี เฉพาะตน'),
(33, 'นายประหยัด  ปันแปง', 'นายประหยัด ปันแปง'),
(34, 'นางณอภัย  พวงมะลิ', 'นางณอภัย พวงมะลิ'),
(37, 'นายประสิทธิ์  บุญประเสริฐ', 'นายประสิทธิ์ บุญประเสริฐ'),
(39, 'นางลัดดาวรรณ  นุ่มนวล', 'นางลัดดาวรรณ นุ่มนวล'),
(40, 'นางจิราพร  บุญประเสริฐ', 'นางจิราพร บุญประเสริฐ'),
(41, 'นางอชิรญา  ป้อเฮือน', 'นางอชิรญา ป้อเฮือน'),
(42, 'นางสายรุ่ง  มีหลาย', 'นางสายรุ่ง มีหลาย'),
(43, 'นางสาววันเพ็ญ  พวงมะลิ', 'นางสาววันเพ็ญ พวงมะลิ'),
(44, 'นางสาวรัตนพรรณ  วังดี', 'นางสาวรัตนพรรณ วังดี'),
(45, 'นายเฉลิมศักดิ์  เสาร์จันทร์', 'นายเฉลิมศักดิ์ เสาร์จันทร์'),
(46, 'นางสาวทัศนา พงศาวิภาวัฒน์', 'นางทัศนา พงศาวิภาวัฒน์'),
(48, 'นายภัทรพล  เมืองก้อน', 'นายภัทรพล เมืองก้อน'),
(49, 'นางสาวศิโรรัตน์  เตชะแก้ว', 'นางสาวศิโรรัตน์ เตชะแก้ว'),
(50, 'นางสาวจีราพรรณ  จินโจ', 'นางสาวจีราพรรณ จินโจ'),
(51, 'นางสาวนิภาวรรณ  กันทเนตร์', 'นางสาวนิภาวรรณ กันทะเนตร'),
(55, 'นางสาวกัลยาณี  ศรีสุขพันธ์', 'นางสาวกัลยาณี ศรีสุขพันธ์'),
(56, 'นางสาวจินตนา  อุทังไข', 'นางสาวจินตนา อุทังไข'),
(58, 'นางรุ่งทิพย์  ขันธวงค์', 'นางรุ่งทิพย์ ขันธวงค์'),
(62, 'นายวรัท  หมั่นการ', 'นายวรัท หมั่นการ'),
(64, 'นางปาริชาติ  ราษี', 'นางปาริชาติ ราษี'),
(65, 'นายสุทิน  เรืองนภารัตน์', 'นายสุทิน เรืองนภารัตน์'),
(66, 'นางเกษร  สิงห์โตนาท', 'นางเกษร สิงห์โตนาท'),
(69, 'นางสาวอัจฉรา  เวียงลอ', 'นางสาวอัจฉรา เวียงลอ'),
(70, 'นางเพ็ญนีย์  ศรีคำ', 'นางเพ็ญนีย์ ศรีคำ'),
(71, 'นางศรีไพร  ฟ้าเลิศ', 'นางศรีไพร ฟ้าเลิศ'),
(72, 'นางศุทธิรัตน์  ทองภูมิพันธ์', 'นางศุทธิรัตน์ ทองภูมิพันธ์'),
(73, 'นางสาวชุมพร  บุญศรี', 'นางสาวชุมพร บุญศรี'),
(74, 'นายอนุพันธ์  มุสิกะ', 'นายอนุพันธ์ มุสิกะ'),
(75, 'นายวรเมศ  ภัชรธาดา', 'นายวรเมศ ภัทรธาดา'),
(77, 'นายทินกร  เผ่ากันทะ', 'นายทินกร เผ่ากันทะ'),
(78, 'นางเดือนเพ็ญ  อนุตรพงศ์', 'นางเดือนเพ็ญ อนุตรพงศ์'),
(79, 'นางจรัญญา  บัวดี', 'นางจรัญญา บัวดี'),
(81, 'นางพิชญา  ยะสาดายัน', 'นางพิชญา ยะสาดายัน'),
(82, 'นางสิริกร  สิริสุขเพิ่มพูน', 'นางสิริกร สิริสุขเพิ่มพูน'),
(83, 'นายโชติ  ขันทะบุตร', 'นายโชติ ขันทะบุตร'),
(84, 'นางครองทรัพย์  วงศ์ใหญ่', 'นางครองทรัพย์ วงศ์ใหญ่'),
(85, 'นางสาวชฎาพา  มุงคุณคำซาว', 'นางสาวชฎาพา มุงคุณคำซาว'),
(86, 'นางสาวสินิทธา  ปรียาภัสกุล', 'นางสาวสินิทธา ปรียาภัสกุล'),
(88, 'นายปวินท์  เบิกบาน', 'นายปวินท์ เบิกบาน'),
(89, 'นางสุพัตรา  หอมนาน', 'นางสุพัตรา หอมนาน'),
(90, 'นางสาวิตรี  สมฤทธิ์', 'นางสาวิตรี สมฤทธิ์'),
(94, 'นายภีมเมธา  มีชำนาญ', 'นายภีมเมธา มีชำนาญ'),
(95, 'นางสาวมัทนี  คิดว่อง', 'นางสาวมัทนี คิดว่อง'),
(104, 'นายอัครเดช  มัลลิกะมาลย์', 'นายอัครเดช มัลลิกะมาลย์'),
(105, 'นายสันติ  หอมนาน', 'นายสันติ หอมนาน'),
(107, 'นายประสงค์  อิ่นคำ', 'นายประสงค์ อิ่นคำ'),
(111, 'นายสุรเดช  ดอกมะลิ', 'นายสุรเดช ดอกมะลิ'),
(112, 'นายศราวุฒิ  จินดา', 'นายศราวุฒิ จินดา'),
(113, 'นายธัญพิสิษฐ์ ธุระ', 'นายธัญญพิสิฐฐ์ ธุระ'),
(119, 'นางวรรณพร   กาติ๊บ', 'นางวรรณพร กาติ๊บ'),
(120, 'ว่าที่ ร.อ.กฤษณพงษ์  ปิงยศ', 'ว่าที่ ร.อ. กฤษณพงษ์ ปิงยศ'),
(122, 'นางสาวภาณี  จันทร์คำ', 'นางสาวภาณี จันทร์คำ'),
(123, 'นางสาวณัฐกานต์  ห้ากี', 'นางสาวณัฐกานต์ ห้ากี'),
(125, 'นางฐิฏิวรฎา  เสาร์จันทร์', 'นางฐิฏิวรฎา เสาร์จันทร์'),
(127, 'นางสาวสาริศา  สุกิน', 'นางสาวสาริศา สุกิน'),
(128, 'นางสาวอุไรวรรณ  สันแก้ว', 'นางสาวอุไรวรรณ สันแก้ว'),
(129, 'นางเจนจิรา  เดชวงศ์ษา', 'นางเจนจิรา เดชวงศ์ษา');

DO $guard$
BEGIN
 IF (SELECT count(*) FROM sa08_roster) <> 146 OR
    (SELECT count(DISTINCT (grade_level,classroom)) FROM sa08_roster) <> 72 OR
    (SELECT count(existing_id) FROM sa08_roster) <> 72 OR
    (SELECT count(teacher_email) FROM sa08_roster) <> 139 OR
    (SELECT count(DISTINCT lower(teacher_email)) FROM sa08_roster) <> 139 THEN
  RAISE EXCEPTION 'SA08: invalid prepared roster';
 END IF;
 IF EXISTS (
  (SELECT id,academic_year,grade_level,classroom,teacher_name,teacher_email,teacher_id
   FROM public.classroom_advisors WHERE academic_year='2569'
   EXCEPT SELECT * FROM sa08_expected)
  UNION ALL
  (SELECT * FROM sa08_expected EXCEPT
   SELECT id,academic_year,grade_level,classroom,teacher_name,teacher_email,teacher_id
   FROM public.classroom_advisors WHERE academic_year='2569')
 ) THEN RAISE EXCEPTION 'SA08: current roster differs from export; no changes applied'; END IF;
 IF EXISTS (SELECT 1 FROM sa08_teacher_names n LEFT JOIN public.teachers t ON t.id=n.id
            WHERE t.id IS NULL OR t.full_name IS DISTINCT FROM n.old_name) THEN
  RAISE EXCEPTION 'SA08: teacher names changed since export; no changes applied';
 END IF;
 IF EXISTS (SELECT 1 FROM sa08_roster r WHERE r.existing_id IS NOT NULL AND NOT EXISTS
            (SELECT 1 FROM sa08_expected e WHERE e.id=r.existing_id AND e.teacher_email=r.teacher_email)) THEN
  RAISE EXCEPTION 'SA08: existing login identity must be preserved';
 END IF;
END $guard$;

-- Keep old record IDs, existing emails, and teacher_id unchanged.
UPDATE public.classroom_advisors a SET grade_level=r.grade_level, classroom=r.classroom, teacher_name=r.teacher_name
FROM sa08_roster r WHERE a.id=r.existing_id AND a.academic_year='2569'
 AND (a.grade_level,a.classroom,a.teacher_name) IS DISTINCT FROM (r.grade_level,r.classroom,r.teacher_name);
INSERT INTO public.classroom_advisors (academic_year,grade_level,classroom,teacher_name,teacher_email)
SELECT '2569',grade_level,classroom,teacher_name,teacher_email
FROM sa08_roster WHERE existing_id IS NULL ORDER BY grade_level::int,classroom::int,teacher_name;
-- Correct the display name only in the existing teacher registry; leave all IDs and other columns unchanged.
UPDATE public.teachers t SET full_name=n.new_name FROM sa08_teacher_names n
WHERE t.id=n.id AND t.full_name=n.old_name;

DO $verify$
BEGIN
 IF EXISTS (
  (SELECT grade_level,classroom,teacher_name,teacher_email FROM public.classroom_advisors WHERE academic_year='2569'
    EXCEPT ALL SELECT grade_level,classroom,teacher_name,teacher_email FROM sa08_roster)
  UNION ALL
  (SELECT grade_level,classroom,teacher_name,teacher_email FROM sa08_roster EXCEPT ALL
   SELECT grade_level,classroom,teacher_name,teacher_email FROM public.classroom_advisors WHERE academic_year='2569')
 ) THEN RAISE EXCEPTION 'SA08: final roster mismatch'; END IF;
 IF EXISTS (SELECT 1 FROM sa08_expected e LEFT JOIN public.classroom_advisors a ON a.id=e.id
   WHERE a.id IS NULL OR a.teacher_email IS DISTINCT FROM e.teacher_email OR a.teacher_id IS DISTINCT FROM e.teacher_id) THEN
  RAISE EXCEPTION 'SA08: existing IDs or identities changed';
 END IF;
 IF EXISTS (SELECT 1 FROM sa08_teacher_names n LEFT JOIN public.teachers t ON t.id=n.id
            WHERE t.full_name IS DISTINCT FROM n.new_name) THEN RAISE EXCEPTION 'SA08: teacher name check failed'; END IF;
END $verify$;

SELECT 'READY_SA_ADVISOR_2569' AS status,
 count(*) AS positions, count(DISTINCT (grade_level,classroom)) AS rooms,
 count(teacher_email) AS with_email, count(*) FILTER (WHERE teacher_email IS NULL) AS pending_email_or_status,
 (SELECT count(*) FROM sa08_teacher_names) AS teacher_names_corrected,
 (SELECT count(*) FROM sa08_roster WHERE existing_id IS NULL) AS new_positions,
 (SELECT count(*) FROM sa08_roster WHERE existing_id IS NOT NULL) AS preserved_positions
FROM public.classroom_advisors WHERE academic_year='2569';
ROLLBACK;
