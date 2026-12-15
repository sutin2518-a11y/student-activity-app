-- SA-32 / SA-33: private club registry preparation, 2569.
-- Source: order 512/2569 (manual scan transcription; spelling requires review),
-- visible Excel sheets ข้อมูลชุมนุม and ผลการลงทะเบียน. No student personal data embedded.
-- NO live authorization, NO edits to existing tables, NO changes to sports or prior uniform registry.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';
CREATE TEMP TABLE sa32_order (order_no integer PRIMARY KEY, title text NOT NULL, advisers text NOT NULL, source_page integer NOT NULL) ON COMMIT DROP;
INSERT INTO pg_temp.sa32_order VALUES
(1, 'โครงงานคณิตศาสตร์', 'นางสุวรรณรักษ์ มาสุข', 1),
(2, 'สภานักเรียน', 'นางสาวพีรยา เกเย็น;นางสาวอรอุมา มหาวงศ์นัน', 1),
(3, 'อัจฉริยภาพทางดนตรี', 'นายสุรเดช ดอกมะลิ', 1),
(4, 'Relax', 'นางทัศนา พงศาวิภาวัฒน์', 1),
(5, 'MUSIC LOVER', 'นางสาวน้ำทิพย์ คงทน', 1),
(6, 'คลินิกคณิตศาสตร์', 'นายนาทธพงศ์ แก้วสุข', 1),
(7, 'นักสืบประวัติศาสตร์', 'นางสาวฤชุตา จันต๊ะคาด', 1),
(8, 'สุนทรียภาพทางด้านดนตรี', 'นายสุรเดช ดอกมะลิ', 1),
(9, 'English Power Up: อัปสกิลภาษาอย่างมีพลัง', 'นางพิชญา ยะสาดายัน', 1),
(10, 'ฟิสิกส์สัประยุทธ์', 'นางสาวจีราพรรณ จินโจ;นางณอภัย พวงมะลิ;นายพัทธดนย์ อุดมสันติ;นางสาวรัตนพรรณ วังดี;นายศักดิ์ดาวุฒิ เมืองก้อน', 2),
(11, 'ซ่อมเสริมพื้นฐานภาษาไทย ม.5', 'นายนนธนัท ทานันท์', 2),
(12, 'คณิตศาสตร์พาเพลิน', 'นางวราภรณ์ จันธิมา', 2),
(13, 'โลกกว้างทางการศึกษา', 'นางอชิรญา ป้อเฮือน', 2),
(14, 'โลกอาชีพ', 'นางลัดดาวรรณ นุ่มนวล', 2),
(15, 'Homework Homejai', 'นายปวินท์ เบิกบาน', 2),
(16, 'My Homework', 'นางสาวชุมพร บุญศรี', 2),
(17, 'French Movies', 'นางสาวดลปพชร ทิมคล้าย', 2),
(18, 'Social Library', 'นางปาริชาติ ราษี;นางเกษร สิงห์โตนาท', 2),
(19, 'Perspective เพราะชีวิตไม่ได้มีแค่ กว้างxยาว', 'นายณัฐภาส นามแสงโคตร', 2),
(20, 'Smartmath ม.ปลาย', 'นางสาวปิยาภรณ์ ปรีเปรม', 2),
(21, 'คริสเตียน', 'นางประวินวรรณ ธรรมโม', 2),
(22, 'การแสดงดนตรี musicia performance', 'นายสุรเดช ดอกมะลิ', 2),
(23, 'TO BE NUMBER ONE (ไอดอล)', 'นางสาวมัทนี คิดว่อง', 2),
(24, 'E-Sport (Free Fire)', 'นายพีรภพ แก้วคำปา', 2),
(25, 'กรีฑา', 'นายประสงค์ อิ่นคำ', 2),
(26, 'กลองสะบัดชัย', 'นางเรืองอุไร เวียงคำ', 2),
(27, 'Math Circus & Speed treasure ม.ต้น', 'นางสาวนุชนารถ ใจรัตน์', 2),
(28, 'เขียนสวยด้วยมือเรา', 'นางนงค์ลักษณ์ ประมล', 2),
(29, 'E-Sports', 'นายสุทิน เรืองนภารัตน์;นายสุริยา สายใจดี;นายอัครเดช มัลลิกะมาลย์', 2),
(30, 'เงินทองต้องวางแผน1', 'นายศักดิพันธุ์ มั่นคง;นางยลภัทร มั่นคง', 2),
(31, 'เชิดสิงโต', 'นางสาววรรณวิมล อธิคมธร', 2),
(32, 'ซูโดกุ 2', 'นายอนันต์ งามดี', 2),
(33, 'ดนตรีไทย', 'นางเรืองอุไร เวียงคำ', 2),
(34, 'ดนตรีพื้นบ้าน', 'นางเรืองอุไร เวียงคำ', 2),
(35, 'TO BE NUMBER ONE Content Creator', 'นางสาวธัญญชล ทองสา', 2),
(36, 'ต่อคำศัพท์ภาษาไทย(คำคม)', 'นางสาวรุ่งรัตน์ พลนรัตน์', 2),
(37, 'บาสเกตบอล', 'นายอภิญญา ศุภการกำจร', 3),
(38, 'ปลาคราฟญี่ปุ่น', 'นายธนดล พุทธสาร', 3),
(39, 'ฟุตบอล', 'นายศิวกรณ์ รอดภัย', 3),
(40, 'ฟุตซอล', 'นายอภิเษก คนึงคิด', 3),
(41, 'ศิลปะสร้างสรรค์', 'นางสาวปิยธิดา เมืองมูล', 3),
(42, 'ศิลปะการแสดงจีน', 'นายทินกร เผ่ากันทะ', 3),
(43, 'สร้างสรรค์ผลงานเชิงคณิต', 'นางสาวกานดา พงศ์นภารักษ์', 3),
(44, 'เอแมท', 'นางอรพินท์ ยี่สิบแสน', 3),
(45, 'Cover Dance', 'นางสาวจิราพร สมศรี;นางสาวกมลวรรณ จิตรีพล', 3),
(46, 'Crossword Game', 'นางอัญชลี พรหมเสน', 3),
(47, 'Easy English', 'นางปฏิธาน ตันบูรณา', 3),
(48, 'ENGLISH IS FUN', 'นางเดือนเพ็ญ อนุตรพงศ์', 3),
(49, 'Handwriting', 'นางสาวิตรี สมฤทธิ์', 3),
(50, 'Math Olympiad', 'นายสุธิวัตร วงศ์ใหญ่', 3),
(51, 'SUDOKU 1', 'นายประการ วงศ์ใหญ่', 3),
(52, 'Tarot no Heya (ห้องแห่งไพ่ทาโร่ต์)', 'นางสาวมลธิตา ใจดี', 3),
(53, 'TikTalent Club', 'นางรุ่งทิพย์ ขันธวงค์', 3),
(54, 'แอโรบิก TO BE NUMBER ONE', 'นางเจนจิรา เดชวงศ์ษา', 3),
(55, 'นักพฤกษศาสตร์รุ่นเยาว์', 'นางสายรุ่ง มีหลาย', 3),
(56, 'ภาพถ่ายชีววิทยา', 'นางสาวศิโรรัตน์ เตชะแก้ว', 3),
(57, 'ยุวเกษตร ช.ค.ว.', 'ว่าที่ ร.อ. กฤษณพงษ์ ปิงยศ', 3),
(58, 'Thai Dance', 'นายญฎานิตา ไกลถิ่น', 3),
(59, 'ประชาสัมพันธ์', 'นายยงยุทธ โขนภูเขียว', 3),
(60, 'เปตอง', 'นายโชติ ขันทะบุตร', 3),
(61, 'เลขคณิตคิดเร็วด้วยเวทคณิต', 'นางปิยวรรณ จันทร์วัง', 3),
(62, 'Eng and Arts', 'นางจรัญญา บัวดี', 3),
(63, 'AI', 'นายวรเมศ ภัชรธาดา', 3),
(64, 'สนุกกับวิทย์', 'นางจิราพร บุญประเสริฐ', 3),
(65, 'Learn English through Ai', 'นางครองทรัพย์ วงศ์ใหญ่', 3),
(66, 'นักศึกษาวิชาทหาร ชั้นปีที่ 1-3 หญิง (กองร้อย 4)', 'นางขวัญกมล จางวิริยะ;ว่าที่ร.ต.หญิงดวงฤทัย มุ่งเหมือย', 3),
(67, 'นักศึกษาวิชาทหาร ชั้นปีที่ 1 ชาย (กองร้อย 1)', 'นายอนุพันธ์ มุสิกะ', 3),
(68, 'สนุกกับวรรณคดีไทย', 'นางจิณณ์ณิชา บุญวงศ์', 3),
(69, 'นักศึกษาวิชาทหาร ชั้นปีที่ 2 ชาย (กองร้อย 2)', 'นายเฉลิมศักดิ์ เสาร์จันทร์', 3),
(70, 'วงโยธวาทิต CKW Marching Band', 'นายศราวุฒิ จินดา', 4),
(71, 'นักศึกษาวิชาทหาร ชั้นปีที่ 3 ชาย (กองร้อย 3)', 'นายพชรพล บุญประเสริฐ', 4),
(72, 'เกมคณิต180IQ', 'นางสาวโสภี เฉพาะตน;นางสาวเบญจมาภรณ์ กระภูฤทธิ์', 4),
(73, 'เกมคณิตศาสตร์', 'นางอุบลรัตน์ คำแก่น', 4),
(74, 'ผู้ตัดสินกีฬาฟุตบอล', 'นายพงษ์พัฒน์ เมืองมูล', 4),
(75, 'นักเรียนเพื่อนที่ปรึกษา (Youth Counselor:YC) ม.ต้น', 'นางฐิฏิวรฎา เสาร์จันทร์;นางสาวอุไรวรรณ สันแก้ว', 4),
(76, 'นาฏศิลป์ไทย', 'นางสาวกนกพร โพธิเรือง', 4),
(77, 'ปริศนาอักษรไขว้', 'นางอัจฉราณี ดาวชัย', 4),
(78, 'รอบรู้ประชาสัมพันธ์สานฝันคนรุ่นใหม่', 'นางรุจิรา แสงศรีจันทร์;นางเพ็ญนภา อุดไชย', 4),
(79, 'รักการอ่าน', 'นางสาววรรณวิไล ชุ่มใจ', 4),
(80, 'วอลเลย์บอล', 'นายธัชชัย สมมุติแก้ว', 4),
(81, 'Crossword Game online', 'นางสิริกร สิริสุขเพิ่มพูน', 4),
(82, 'สุนทรีย์', 'นางสาวปาริชาต แซ่จัง', 4),
(83, 'หมอเลขใกล้ฉัน', 'นางสาวชนันท์ธิดา ใจคำสุข', 4),
(84, 'Chill', 'นางพิมพ์ชนาถ คำจันทร์', 4),
(85, 'Learn English through movie and song', 'นางสาวสินิทธา ปรียาภัสกุล;นางสาวชฎาพา มุงคุณคำซาว', 4),
(86, 'My world', 'นางศุทธิรัตน์ ทองภูมิพันธ์', 4),
(87, 'Smartmath ม.ต้น', 'นางสาวกนกลักษณ์ กาติ๊บ', 4),
(88, 'หุ่นยนต์', 'นายปริญญ์ พันธ์ดี', 4),
(89, 'Caption Creators (นักสร้างแคปชั่น)', 'นางสาวศิริขวัญ กัลยา', 4),
(90, 'แกนนำ TO BE NUMBER ONE', 'นางสุพัตรา หอมนาน', 4),
(91, 'อาสาพยาบาล', 'นางสาวอัจฉรา เวียงลอ', 4),
(92, 'เคมีครีเอทีฟ', 'นางสาวดุษณีย์ ศรีจันทร์;นางสาวนิภาวรรณ กันทเนตร์', 4),
(93, 'ถ่ายภาพ', 'นายวรัท หมั่นการ;นางยุพิน ลครแก้ว', 4),
(94, 'ไทยท่องโลก', 'นางสวลี กันทาดง', 4),
(95, 'สองมือสร้างสรรค์', 'นางสาวภาณี จันทร์คำ', 4),
(96, 'ธนาคารโรงเรียน', 'นางเพ็ญนีย์ ศรีคำ;นางศรีไพร ฟ้าเลิศ', 4),
(97, 'นิยมพระเครื่องและBreak Danceเชียงคำ', 'นายเสกสรร มีสุข', 4),
(98, 'นักเรียนเพื่อนที่ปรึกษา (Youth Counselor:YC) ม.ปลาย', 'นางสาวบงกชวรรณ มีลือกิจ;นางสาวสาริศา สุกิน', 5),
(99, 'สโมสรอินเทอร์แรคท์ (จิตอาสา เราทำดีด้วยหัวใจ)', 'นายภีมเมธา มีชำนาญ', 5),
(100, 'อย.น้อย', 'นางญาโณทัย ถาคำวงค์;นางสาวบุณยนุช พงษ์ดี', 5),
(101, 'นาฏศิลป์ และศิลปะการแสดง', 'นายเอกณรงค์ หอมนาน', 5),
(102, 'Math Circus & Speed treasure ม.ปลาย', 'นายภาณุพงษ์ กาติ๊บ', 5),
(103, 'ภาษาไทยใช้ให้ถูก', 'นางสาวกัลยาณี งามดี', 5),
(104, 'รักbio รักษ์โลก', 'นางสาววันเพ็ญ พวงมะลิ', 5),
(105, 'โรงเรียนสีเขียวรักษ์พลังงาน', 'นายประสิทธิ์ บุญประเสริฐ', 5),
(106, 'ปฏิบัติการทางชีววิทยา', 'นายประหยัด ปันแปง', 5),
(107, '5 ส.', 'นางสาวณัฐกานต์ ห้ากี', 5),
(108, 'กราฟฟิกดีไซน์', 'นางสาวเพ็ญสิริ กาชัย', 5),
(109, 'กลอนกวีศรีเชียงคำ', 'นายกันต์ศักดิ์ สมคำ', 5),
(110, 'คาราโอเกะ เอะ เอะ เอะ เอะ', 'นายธนากานต์ วงค์คม', 5),
(111, 'เคมีรอบตัว', 'นางสาวกัลยาณี ศรีสุขพันธ์', 5),
(112, 'เครื่องบินพลังยางและ4ช่องสัญญาณ', 'นางพัชรธรรณ์ โหจินดารัตน์;นางสาวกิติยากร สุริยกุล ณ อยุธยา', 5),
(113, 'งานประดิษฐ์เศษผ้า', 'นางวรรณพร กาติ๊บ;นางสาวสุมิตรา มลิวัลย์', 5),
(114, 'จิ๊กซอว์หรรษา', 'นายนพฤทธิ์ ฟักแก้ว', 5),
(115, 'ติววิทยาศาสตร์', 'นางสาวจินตนา อุทังไข', 5),
(116, 'ยสร.(เยาวชนสาธารณสุขในโรงเรียน)', 'นางภรณ์ทิพย์ ดวงสิงห์คำ', 5),
(117, 'ผู้ประกอบการธุรกิจกาแฟพอเพียง', 'นางสาวกษิรา ชรัศมิ์ศุภา', 5);
CREATE TEMP TABLE sa32_source (title text PRIMARY KEY, excel_catalog_rows integer NOT NULL, excel_advisers text NOT NULL, excel_registration_rows integer NOT NULL, excel_distinct_students integer NOT NULL) ON COMMIT DROP;
INSERT INTO pg_temp.sa32_source VALUES
('5 ส.', 1, 'ครูณัฐกานต์   ห้ากี', 20, 20),
('AI', 1, 'ครูวรเมศ ภัชรธาดา', 18, 18),
('Caption Creators (นักสร้างแคปชั่น)', 1, 'ครูศิริขวัญ กัลยา', 20, 20),
('Chill', 1, 'ครูพิมพ์ชนาถ คำจันทร์', 20, 20),
('Cover Dance', 1, 'ครูจิราพร สมศรี, ครูกมลวรรณ จิตรีพล', 26, 26),
('Cover Dance 2', 0, '', 20, 20),
('Crossword Game', 1, 'ครูอัญชลี พรหมเสน', 25, 25),
('Crossword Game online', 1, 'ครูสิริกร สิริสึขเพิ่มพูน', 20, 20),
('E-Sport (Free Fire)', 1, 'ครูพีรภพ แก้วคำปา', 23, 23),
('E-Sports', 1, 'นายสุทิน เรืองนภารัตน์, นายสุริยา สายใจดี, นายอัครเดช มัลลิกะมาลย์', 79, 78),
('ENGLISH IS FUN', 1, 'ครูเดือนเพ็ญ อนุตรพงศ์', 21, 21),
('Easy English', 1, 'ครูปฏิธาน ตันบูรณา', 20, 20),
('Eng and Arts', 1, 'ครูจรัญญา บัวดี', 20, 20),
('English Power Up: อัปสกิลภาษาอย่างมีพลัง', 1, 'ครูพิชญา  ยะสาดายัน', 7, 7),
('French Movies', 1, 'ครูดลปพชร ทิมคล้าย', 29, 29),
('HandWriting', 1, 'ครูสาวิตรี สมฤทธิ์', 20, 20),
('Homework Homejai', 1, 'ครูปวินท์ เบิกบาน', 21, 21),
('Learn English through Ai', 1, 'ครูครองทรัพย์ วงศ์ใหญ่', 20, 20),
('Learn English through movie and song', 1, 'ครูสินิทธา ปรียาภัสกุล และนางสาวชฎาพา มุงคุณคำซาว', 20, 20),
('MUSIC LOVER', 1, 'ครูน้ำทิพย์ คงทน', 33, 33),
('Math Circus & Speed treasure l', 0, '', 20, 20),
('Math Circus & Speed treasure ll', 0, '', 17, 17),
('Math Circus & Speed treasure ม.ต้น', 1, 'ครูนุชนารถ ใจรัตน์', 0, 0),
('Math Circus & Speed treasure ม.ปลาย', 1, 'ครูภาณุพงษ์ กาติ๊บ', 0, 0),
('Math Olympiad', 1, 'ครูสุธิวัตร วงศ์ใหญ่', 20, 20),
('My Homework', 1, 'ครูชุมพร บุญศรี', 20, 20),
('My world', 1, 'ครูศุทธิรัตน์ ทองภูมิพันธ์', 21, 21),
('Perspective เพราะชีวิตไม่ได้มีแค่ กว้างxยาว', 1, 'ครูณัฐภาส นามแสงโคตร', 6, 6),
('Relax', 1, 'ครูทัศนา พงศาวิภาวัฒน์', 15, 15),
('SUDOKU', 1, 'ครูประการ  วงศ์ใหญ่', 0, 0),
('SUDOKU1', 0, '', 21, 21),
('Smartmath ม.ต้น', 1, 'ครูกนกลักษณ์ กาติ๊บ', 20, 20),
('Smartmath ม.ปลาย', 1, 'ครูปิยาภรณ์ ปรีเปรม', 20, 20),
('Social Library', 1, 'นางปาริชาติ. ราษี นางเกษร สิงห์โตนาท', 21, 21),
('TO BE NUMBER ONE (ไอดอล)', 1, 'ครูมัทนี คิดว่อง, ครูธัญญชล ทองสา', 23, 23),
('TO BE NUMBER ONE Content Creator', 1, 'ครูธัญญชล ทองสา', 1, 1),
('Tarot no Heya (ห้องแห่งไพ่ทาโร่ต์)', 1, 'ครูมลธิตา ใจดี', 19, 19),
('Thai Dance', 1, 'ครูญฎานิตา ไกลถิ่น', 18, 18),
('TikTalent Club', 1, 'ครูรุ่งทิพย์ ขันธวงค์', 24, 24),
('กราฟฟิกดีไซน์', 1, 'ครูเพ็ญสิริ กาชัย', 19, 19),
('กรีฑา', 1, 'ครูประสงค์ อิ่นคำ', 50, 50),
('กลองสะบัดชัย', 1, 'ครูเรืองอุไร  เวียงคำ', 11, 11),
('กลอนกวีศรีเชียงคำ', 1, 'ครูกันต์ศักดิ์ สมคำ', 0, 0),
('การแสดงดนตรี musicia performance', 1, 'ครูนายสุรเดช ดอกมะลิ', 6, 6),
('คณิตศาสตร์พาเพลิน', 1, 'ครูวราภรณ์ จันธิมา', 19, 19),
('คริสเตียน', 1, 'ครูประวินวรรณ ธรรมโม', 20, 20),
('คลินิกคณิตศาสตร์', 1, 'ครูนาทธพงค์  แก้วสุข', 10, 10),
('คาราโอเกะ เอะ เอะ เอะ เอะ', 1, 'ครูธนากานต์ วงค์คม', 21, 21),
('งานประดิษฐ์เศษผ้า', 1, 'ครูวรรณพร กาติ๊บ', 21, 21),
('งานประดิษฐ์เศษวัสดุ', 1, 'ครูสุมิตรา มลิวัลย์', 19, 19),
('จิ๊กซอว์หรรษา', 1, 'ครูนพฤทธิ์  ฟักแก้ว', 21, 21),
('ซูโดกุ 3', 1, 'ครูอนันต์ งามดี', 20, 20),
('ซ่อมเสริมพื้นฐานภาษาไทย ม.5', 1, 'ครูนนธนัท ทานันท์', 7, 7),
('ดนตรีพื้นบ้าน', 1, 'ครูเรืองอุไร  เวียงคำ', 12, 12),
('ดนตรีไทย', 1, 'ครูเรืองอุไร  เวียงคำ', 14, 14),
('ติววิทยาศาสตร์', 1, 'ครูจินตนา อุทังไข', 20, 20),
('ต่อคำศัพท์ภาษาไทย(คำคม)', 1, 'ครูรุ่งรัตน์   พลนรัตน์', 19, 19),
('ถ่ายภาพ', 1, 'ครูวรัท หมั่นการ, ครูยุพิน  ลครแก้ว', 2, 2),
('ถ่ายภาพ 1', 0, '', 20, 20),
('ถ่ายภาพ 2', 0, '', 20, 20),
('ธนาคารโรงเรียน', 1, 'ครูเพ็ญนีย์ ศรีคำ', 19, 19),
('นักพฤกษศาสตร์รุ่นเยาว์', 1, 'ครูสายรุ่ง มีหลาย', 20, 20),
('นักศึกษาวิชาทหาร ชั้นปีที่ 1 ชาย (กองร้อย 1)', 0, '', 21, 21),
('นักศึกษาวิชาทหาร ชั้นปีที่ 1-3 หญิง (กองร้อย 4)', 0, '', 24, 24),
('นักศึกษาวิชาทหาร ชั้นปีที่ 1-3 หญิง (กองร้อย 4) 1', 1, 'ครูขวัญกมล จางวิริยะ', 0, 0),
('นักศึกษาวิชาทหาร ชั้นปีที่ 1-3 หญิง (กองร้อย 4) 2', 1, 'ครูดวงฤทัย  มุ่งเหมือย', 0, 0),
('นักศึกษาวิชาทหาร ชั้นปีที่ 2 ชาย (กองร้อย 2)', 1, 'ครูเฉลิมศักดิ์  เสาร์จันทร์', 69, 68),
('นักศึกษาวิชาทหาร ชั้นปีที่ 3 ชาย (กองร้อย 3)', 0, '', 93, 93),
('นักศึกษาวิชาทหาร ชั้นปีที่ 3 ชาย (กองร้อย 3) 1', 1, 'ครูพชรพล  บุญประเสริฐ', 3, 3),
('นักศึกษาวิชาทหาร ชั้นปีที่ 3 ชาย (กองร้อย 3) 2', 1, 'ครูสันติ  หอมนาน', 0, 0),
('นักศึกษาวิชาทหาร ปี 1', 0, '', 1, 1),
('นักศึกษาวิชาทหารชั้นปีที่ 1 ชาย', 1, 'ครูอนุพันธ์ มุสิกะ', 0, 0),
('นักสืบประวัติศาสตร์', 1, 'ครูฤชุตา  จันต๊ะคาด', 18, 18),
('นักเรียนเพื่อนที่ปรึกษา (Youth Counselor:YC) ม.ต้น', 1, 'ครูฐิฏิวรฎา  เสาร์จันทร์, ครูอุไรวรรณ  สันแก้ว', 19, 19),
('นักเรียนเพื่อนที่ปรึกษา (Youth Counselor:YC) ม.ปลาย', 1, 'ครูบงกชวรรณ  มีลือกิจ, ครูสาริศา สุกิน', 23, 23),
('นาฏศิลป์ และศิลปะการแสดง', 1, 'ครูเอกณรงค์ หอมนาน', 19, 19),
('นาฏศิลป์ไทย', 1, 'ครูกนกพร โพธิเรือง', 20, 20),
('นิยมพระเครื่องและBreak Danceเชียงคำ', 1, 'ครูเสกสรร มีสุข', 20, 20),
('บาสเกตบอล', 1, 'ครูอภิญญา ศุภการกำจร', 37, 37),
('ปฏิบัติการทางชีววิทยา', 1, 'ครูประหยัด  ปันแปง', 16, 16),
('ประชาสัมพันธ์', 1, 'ครูยงยุทธ  โขนภูเขียว', 45, 45),
('ปริศนาอักษรไขว้', 1, 'ครูอัจฉราณี ดาวชัย', 20, 20),
('ปลาคราฟญี่ปุ่น', 1, 'ครูธนดล พุทธสาร', 20, 20),
('ผู้ตัดสินกีฬาฟุตบอล', 1, 'ครูพงษ์พัฒน์ เมืองมูล', 20, 20),
('ผู้ประกอบการธุรกิจกาแฟพอเพียง', 1, 'ครูกษิรา ชรัศมิ์ศุภา', 19, 19),
('ฟิสิกสัประยุทธ์', 0, '', 13, 13),
('ฟิสิกส์สัประยุทธ์', 1, 'ครูจีราพรรณ จินโจ, ครูภัทรพล  เมืองก้อน, ครูศักดิ์ดาวุฒิ เมืองก้อน, ครูรัตนพรรณ  วังดี, ครูพัทธดนย์ อุดมสันติ, ครูณอภัย พวงมะลิ', 27, 27),
('ฟุตซอล', 1, 'ครูอภิเษก  คนึงคิด', 21, 21),
('ฟุตบอล', 1, 'ครูศิวกรณ์  รอดภัย', 25, 25),
('ภาพถ่ายชีววิทยา', 1, 'ครูศิโรรัตน์ เตชะแก้ว', 22, 22),
('ภาษาไทยใช้ให้ถูก', 1, 'ครูกัลยาณี  งามดี', 20, 20),
('ยสร.(เยาวชนสาธารณสุขในโรงเรียน)', 1, 'ครูภรณ์ทิพย์ ดวงสิงห์คำ', 20, 20),
('ยุวเกษตร ช.ค.ว.', 1, 'ครูกฤษณพงษ์  ปิงยศ', 22, 22),
('รอบรู้ประชาสัมพันธ์สานฝันคนรุ่นใหม่', 1, 'ครูรุจิรา  แสงศรีจันทร์, ครูเพ็ญนภา อุดไชย', 29, 29),
('รักbio รักษ์โลก', 1, 'ครูวันเพ็ญ พวงมะลิ', 10, 10),
('รักการอ่าน', 1, 'ครูวรรณวิไล  ชุ่มใจ', 20, 20),
('วงโยธวาทิต CKW Marching Band', 1, 'ครูศราวุฒิ  จินดา', 28, 28),
('วอลเลย์บอล', 1, 'ครูธัชชัย สมมุติแก้ว', 21, 21),
('ศิลปะการแสดงจีน', 1, 'ครูพัชรี ไทยใหม่', 20, 20),
('ศิลปะสร้างสรรค์', 1, 'ครูปิยธิดา ครูทินกร', 41, 41),
('สนุกกับวรรณคดีไทย', 1, 'ครูจิณณ์ณิชา บุญวงศ์', 20, 20),
('สนุกกับวิทย์', 1, 'ครูจิราพร บุญประเสริฐ', 17, 17),
('สภานักเรียน 1', 0, '', 9, 9),
('สภานักเรียน 2', 1, 'ครูอรอุมา มหาวงศ์นัน, ครูพีรยา เกเย็น', 10, 10),
('สร้างสรรค์ผลงานเชิงคณิต', 1, 'ครูกานดา พงศ์นภารักษ์', 20, 20),
('สองมือสร้างสรรค์', 1, 'ครูภาณี จันทร์คำ', 19, 19),
('สุนทรียภาพทางด้านดนตรี', 1, 'ครูนายสุรเดช ดอกมะลิ', 47, 47),
('สุนทรีย์', 1, 'ครูปาริชาต แซ่จัง', 0, 0),
('สโมสรอินเทอร์แรคท์ (จิตอาสา เราทำดีด้วยหัวใจ)', 1, 'ครูภีมเมธา มีชำนาญ', 0, 0),
('หมอเลขใกล้ฉัน', 1, 'ครูชนันท์ธิดา ใจคำสุข', 20, 20),
('หุ่นยนต์', 1, 'ครูปริญญ์ พันธ์ดี', 22, 22),
('อย.น้อย', 1, 'ครูญาโณทัย  ถาคำวงค์, ครูบุณยนุช พงษ์ดี', 23, 23),
('อย.น้อย2', 0, '', 20, 20),
('อัจฉริยภาพทางดนตรี', 1, 'ครูสุรเดช  ดอกมะลิ', 35, 35),
('อาสาพยาบาล', 1, 'ครูอัจฉรา  เวียงลอ', 26, 26),
('เกมคณิต180IQ', 1, 'ครูโสภี  เฉพาะตน, ครูเบญจมาภรณ์  กระภูฤทธิ์', 0, 0),
('เกมคณิต180IQ (1)', 0, '', 20, 20),
('เกมคณิต180IQ (2)', 0, '', 20, 20),
('เกมคณิตศาสตร์', 1, 'ครูอุบลรัตน์  คำแก่น', 22, 22),
('เขียนสวยด้วยมือเรา', 1, 'ครูนงค์ลักษณ์  ประมล', 23, 23),
('เคมีครีเอทีฟ 1', 1, 'ครูดุษณีย์ ศรีจันทร์, ครูนิภาวรรณ กันทเนตร์', 15, 15),
('เคมีครีเอทีฟ 2', 0, '', 12, 12),
('เคมีรอบตัว', 1, 'ครูกัลยาณี ศรีสุขพันธ์', 19, 19),
('เครื่องบินพลังยางและ4ช่องสัญญาณ', 1, 'ครูพัชรธรรณ์ โหจินดารัตน์, กิติยากร สุริยกุล ณ อยุธยา', 39, 39),
('เงินทองต้องวางแผน1', 1, 'ครูศักดิพันธุ์  มั่นคง', 20, 20),
('เงินทองต้องวางแผน2', 1, 'ครูยลภัทร  มั่นคง', 20, 20),
('เชิดสิงโต', 1, 'ครูวรรณวิมล อธิคมธร', 25, 25),
('เปตอง', 1, 'ครูโชติ  ขันทะบุตร', 19, 19),
('เลขคณิตคิดเร็วด้วยเวทคณิต', 1, 'ครูปิยวรรณ  จันทร์วัง', 22, 22),
('เอแมท', 1, 'ครูอรพินท์ ยี่สิบแสน', 20, 20),
('แกนนำ TO BE NUMBER ONE', 1, 'ครูสุพัตรา  หอมนาน', 16, 16),
('แอโรบิก TO  BE NUMBER ONE', 1, 'ครูนางเจนจิรา  เดชวงศ์ษา', 20, 20),
('โครงงานคณิตศาสตร์', 1, 'ครูสุวรรณรักษ์ มาสุข', 13, 13),
('โรงเรียนสีเขียวรักษ์พลังงาน', 1, 'ครูประสิทธิ์  บุญประเสริฐ', 20, 20),
('โลกกว้างทางการศึกษา', 1, 'ครูอชิรญา ป้อเฮือน', 2, 2),
('โลกอาชีพ', 1, 'ครูลัดดาวรรณ นุ่มนวล', 0, 0),
('ไทยท่องโลก', 1, 'ครูสวลี กันทาดง', 29, 29),
('ไม่มีชุมนุม', 0, '', 14, 14);
CREATE TEMP TABLE sa32_alias (title text PRIMARY KEY, order_no integer NOT NULL) ON COMMIT DROP;
INSERT INTO pg_temp.sa32_alias VALUES
('Cover Dance 2', 45),
('Math Circus & Speed treasure l', 27),
('Math Circus & Speed treasure ll', 102),
('SUDOKU', 51),
('SUDOKU1', 51),
('งานประดิษฐ์เศษวัสดุ', 113),
('ซูโดกุ 3', 32),
('ถ่ายภาพ 1', 93),
('ถ่ายภาพ 2', 93),
('นักศึกษาวิชาทหาร ชั้นปีที่ 1-3 หญิง (กองร้อย 4) 1', 66),
('นักศึกษาวิชาทหาร ชั้นปีที่ 1-3 หญิง (กองร้อย 4) 2', 66),
('นักศึกษาวิชาทหาร ชั้นปีที่ 3 ชาย (กองร้อย 3) 1', 71),
('นักศึกษาวิชาทหาร ชั้นปีที่ 3 ชาย (กองร้อย 3) 2', 71),
('นักศึกษาวิชาทหารชั้นปีที่ 1 ชาย', 67),
('ฟิสิกสัประยุทธ์', 10),
('สภานักเรียน 1', 2),
('สภานักเรียน 2', 2),
('อย.น้อย2', 100),
('เกมคณิต180IQ (1)', 72),
('เกมคณิต180IQ (2)', 72),
('เคมีครีเอทีฟ 1', 92),
('เคมีครีเอทีฟ 2', 92),
('เงินทองต้องวางแผน2', 30);
-- Normalize only typography: spaces, Thai digits, Latin case. No fuzzy permission matching.
CREATE FUNCTION pg_temp.sa32_title_key(text) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
 SELECT lower(btrim(regexp_replace(translate($1,'๐๑๒๓๔๕๖๗๘๙','0123456789'),'[[:space:]]+',' ','g')));
$$;
CREATE FUNCTION pg_temp.sa32_name_key(text) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
 SELECT regexp_replace(regexp_replace(btrim($1),'^(นางสาว|นาย|นาง|ครู)[[:space:]]*',''),'[[:space:]]+','','g');
$$;
DO $check$
BEGIN
 IF (SELECT count(DISTINCT nullif(btrim(academic_year::text),'')) FROM public.system_settings) <> 1 OR
    NOT EXISTS (SELECT 1 FROM public.system_settings WHERE btrim(academic_year::text)='2569') THEN RAISE EXCEPTION 'SA32_YEAR_NOT_2569'; END IF;
 IF (SELECT count(*) FROM pg_temp.sa32_order)<>117 OR (SELECT sum(excel_catalog_rows) FROM pg_temp.sa32_source)<>121 OR (SELECT sum(excel_registration_rows) FROM pg_temp.sa32_source)<>2702 THEN RAISE EXCEPTION 'SA32_SOURCE_COUNT'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.club_activities WHERE btrim(academic_year::text)='2569') THEN RAISE EXCEPTION 'SA32_NO_CURRENT_CLUB_ROSTER'; END IF;
 IF to_regclass('public.sa_club_order_registry_24b') IS NOT NULL OR to_regclass('public.sa_club_adviser_registry_24b') IS NOT NULL OR to_regclass('public.sa_club_group_review_24b') IS NOT NULL THEN RAISE EXCEPTION 'SA32_REGISTRY_ALREADY_EXISTS: do not overwrite'; END IF;
END;
$check$;
CREATE TABLE public.sa_club_order_registry_24b (
 academic_year text NOT NULL, order_no integer NOT NULL CHECK(order_no>0), title text NOT NULL CHECK(btrim(title)<>''),
 source_order text NOT NULL, source_page integer NOT NULL, transcription_reviewed boolean NOT NULL DEFAULT false,
 PRIMARY KEY(academic_year,order_no)
);
CREATE TABLE public.sa_club_adviser_registry_24b (
 academic_year text NOT NULL, order_no integer NOT NULL, adviser_no integer NOT NULL CHECK(adviser_no>0), source_name text NOT NULL CHECK(btrim(source_name)<>''),
 candidate_master_teacher_id bigint REFERENCES public.teachers(id) ON DELETE SET NULL, candidate_count integer NOT NULL,
 review_status text NOT NULL CHECK(review_status IN ('EXACT_CANDIDATE','CONFIRMED_UNIFORM_CANDIDATE','NO_MASTER','AMBIGUOUS_MASTER')),
 approved boolean NOT NULL DEFAULT false, PRIMARY KEY(academic_year,order_no,adviser_no),
 FOREIGN KEY(academic_year,order_no) REFERENCES public.sa_club_order_registry_24b(academic_year,order_no) ON DELETE RESTRICT
);
CREATE TABLE public.sa_club_group_review_24b (
 academic_year text NOT NULL, source_title text NOT NULL, excel_catalog_rows integer NOT NULL, excel_advisers text NOT NULL,
 excel_registration_rows integer NOT NULL, excel_distinct_students integer NOT NULL, db_roster_rows integer NOT NULL,
 db_distinct_students integer NOT NULL, db_catalog_rows integer NOT NULL, db_master_class_rows integer NOT NULL,
 suggested_order_no integer, suggestion_type text NOT NULL CHECK(suggestion_type IN ('EXACT_TITLE','REVIEW_ALIAS','UNRESOLVED','NO_CLUB')),
 approved boolean NOT NULL DEFAULT false, PRIMARY KEY(academic_year,source_title),
 FOREIGN KEY(academic_year,suggested_order_no) REFERENCES public.sa_club_order_registry_24b(academic_year,order_no) ON DELETE RESTRICT
);
ALTER TABLE public.sa_club_order_registry_24b ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sa_club_adviser_registry_24b ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sa_club_group_review_24b ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sa_club_order_registry_24b,public.sa_club_adviser_registry_24b,public.sa_club_group_review_24b FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON TABLE public.sa_club_order_registry_24b IS 'Draft from scanned order 512/2569. Not an authorization source.';
COMMENT ON TABLE public.sa_club_adviser_registry_24b IS 'Unapproved teacher candidates. Never authorize from this snapshot.';
COMMENT ON TABLE public.sa_club_group_review_24b IS 'Unapproved comparison of actual registration group titles, Excel and current DB; no merge implied.';
INSERT INTO public.sa_club_order_registry_24b(academic_year,order_no,title,source_order,source_page)
 SELECT '2569',order_no,title,'512/2569',source_page FROM pg_temp.sa32_order;
-- Include confirmed uniform teacher ID aliases only as candidates, never authorize by name.
WITH n AS (
 SELECT o.order_no,a.seq::integer AS adviser_no,btrim(a.name) AS source_name FROM pg_temp.sa32_order o
 CROSS JOIN LATERAL unnest(string_to_array(o.advisers,';')) WITH ORDINALITY AS a(name,seq)
), matches AS (
 SELECT n.*,m.n_exact,m.exact_id,u.n_confirmed,u.confirmed_id
 FROM n CROSS JOIN LATERAL (
  SELECT count(*)::integer AS n_exact,min(t.id) AS exact_id FROM public.teachers t
  WHERE pg_temp.sa32_name_key(t.full_name)=pg_temp.sa32_name_key(n.source_name)
 ) m CROSS JOIN LATERAL (
  SELECT count(DISTINCT r.master_teacher_id)::integer AS n_confirmed,min(r.master_teacher_id) AS confirmed_id
  FROM public.sa_uniform_teacher_registry_24b r WHERE r.academic_year='2569' AND r.match_method='ADMIN_CONFIRMED_SA28'
   AND r.master_teacher_id IS NOT NULL AND pg_temp.sa32_name_key(r.source_name)=pg_temp.sa32_name_key(n.source_name)
 ) u
)
INSERT INTO public.sa_club_adviser_registry_24b(academic_year,order_no,adviser_no,source_name,candidate_master_teacher_id,candidate_count,review_status)
 SELECT '2569',order_no,adviser_no,source_name,
 CASE WHEN n_exact=1 AND (n_confirmed=0 OR (n_confirmed=1 AND confirmed_id=exact_id)) THEN exact_id WHEN n_exact=0 AND n_confirmed=1 THEN confirmed_id END,
 CASE WHEN n_exact>0 THEN n_exact ELSE n_confirmed END,
 CASE WHEN n_exact=1 AND (n_confirmed=0 OR (n_confirmed=1 AND confirmed_id=exact_id)) THEN 'EXACT_CANDIDATE'
 WHEN n_exact=0 AND n_confirmed=1 THEN 'CONFIRMED_UNIFORM_CANDIDATE' WHEN n_exact=0 AND n_confirmed=0 THEN 'NO_MASTER' ELSE 'AMBIGUOUS_MASTER' END
 FROM matches;
WITH roster AS (
 SELECT btrim(coalesce(c.club_name,'')) AS title,count(*)::integer AS n,count(DISTINCT nullif(btrim(c.student_id),''))::integer AS students,
 count(*) FILTER(WHERE (SELECT count(*) FROM public.student_database m WHERE m.is_active IS TRUE AND btrim(coalesce(m.student_id_card,''))<>''
 AND btrim(m.student_id_card)=btrim(c.student_id) AND regexp_replace(btrim(coalesce(m.grade_level,'')),'^ม[.]?\s*','')=regexp_replace(btrim(coalesce(c.grade_level,'')),'^ม[.]?\s*','')
 AND btrim(coalesce(m.classroom,''))=btrim(coalesce(c.classroom,'')))=1)::integer AS class_rows
 FROM public.club_activities c WHERE btrim(c.academic_year::text)='2569' GROUP BY 1
), catalog AS (
 SELECT btrim(coalesce(title,'')) AS title,count(*)::integer AS n FROM public.activities WHERE category::text='CLUB' AND btrim(academic_year::text)='2569' GROUP BY 1
), titles AS (
 SELECT title FROM pg_temp.sa32_source UNION SELECT title FROM roster UNION SELECT title FROM catalog
), reviewed AS (
 SELECT t.title,coalesce(s.excel_catalog_rows,0) AS excel_catalog_rows,coalesce(s.excel_advisers,'') AS excel_advisers,
 coalesce(s.excel_registration_rows,0) AS excel_registration_rows,coalesce(s.excel_distinct_students,0) AS excel_distinct_students,
 coalesce(r.n,0) AS db_roster_rows,coalesce(r.students,0) AS db_distinct_students,coalesce(c.n,0) AS db_catalog_rows,coalesce(r.class_rows,0) AS db_master_class_rows,
 exact.n AS exact_count,exact.order_no AS exact_order_no,a.order_no AS alias_no
 FROM titles t LEFT JOIN pg_temp.sa32_source s ON s.title=t.title LEFT JOIN roster r ON r.title=t.title LEFT JOIN catalog c ON c.title=t.title
 LEFT JOIN pg_temp.sa32_alias a ON a.title=t.title CROSS JOIN LATERAL (
 SELECT count(*) AS n,min(o.order_no) AS order_no FROM pg_temp.sa32_order o WHERE pg_temp.sa32_title_key(t.title)=pg_temp.sa32_title_key(o.title)
 ) exact
)
INSERT INTO public.sa_club_group_review_24b(academic_year,source_title,excel_catalog_rows,excel_advisers,excel_registration_rows,excel_distinct_students,db_roster_rows,db_distinct_students,db_catalog_rows,db_master_class_rows,suggested_order_no,suggestion_type)
 SELECT '2569',title,excel_catalog_rows,excel_advisers,excel_registration_rows,excel_distinct_students,db_roster_rows,db_distinct_students,db_catalog_rows,db_master_class_rows,
 CASE WHEN title IN ('','ไม่มีชุมนุม') THEN NULL WHEN exact_count=1 THEN exact_order_no WHEN exact_count=0 THEN alias_no END,
 CASE WHEN title IN ('','ไม่มีชุมนุม') THEN 'NO_CLUB' WHEN exact_count=1 THEN 'EXACT_TITLE' WHEN exact_count=0 AND alias_no IS NOT NULL THEN 'REVIEW_ALIAS' ELSE 'UNRESOLVED' END
 FROM reviewed;
DO $verify$
DECLARE tab text;
BEGIN
 IF (SELECT count(*) FROM public.sa_club_order_registry_24b)<>117 OR (SELECT count(*) FROM public.sa_club_adviser_registry_24b)<>139 OR
 (SELECT sum(excel_registration_rows) FROM public.sa_club_group_review_24b)<>2702 OR
 (SELECT sum(db_roster_rows) FROM public.sa_club_group_review_24b)<>(SELECT count(*) FROM public.club_activities WHERE btrim(academic_year::text)='2569') OR
 EXISTS(SELECT 1 FROM public.sa_club_adviser_registry_24b WHERE approved) OR EXISTS(SELECT 1 FROM public.sa_club_group_review_24b WHERE approved) OR EXISTS(SELECT 1 FROM public.sa_club_order_registry_24b WHERE transcription_reviewed) THEN
 RAISE EXCEPTION 'SA32_VERIFICATION_FAILED'; END IF;
 FOREACH tab IN ARRAY ARRAY['public.sa_club_order_registry_24b','public.sa_club_adviser_registry_24b','public.sa_club_group_review_24b'] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_class WHERE oid=to_regclass(tab) AND relrowsecurity) OR EXISTS(
   SELECT 1 FROM unnest(ARRAY['anon','authenticated','service_role']) AS roles(role_name)
   CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) AS perms(privilege_name)
   WHERE has_table_privilege(roles.role_name,tab,perms.privilege_name)
  ) THEN RAISE EXCEPTION 'SA32_ACCESS_DETECTED %',tab; END IF;
 END LOOP;
END;
$verify$;
-- Output aggregate counts and teacher candidate names only (no student names, IDs or emails).
SELECT '00_SUMMARY' AS section,jsonb_build_object('status','PASS_SA32_CLUB_REGISTRY_ROLLBACK',
 'official_clubs',(SELECT count(*) FROM public.sa_club_order_registry_24b),
 'adviser_assignments',(SELECT count(*) FROM public.sa_club_adviser_registry_24b),
 'excel_catalog_rows',(SELECT sum(excel_catalog_rows) FROM public.sa_club_group_review_24b),
 'excel_registration_rows',(SELECT sum(excel_registration_rows) FROM public.sa_club_group_review_24b),
 'excel_distinct_student_ids',2682,
 'db_roster_rows',(SELECT sum(db_roster_rows) FROM public.sa_club_group_review_24b),
 'db_distinct_students',(SELECT count(DISTINCT nullif(btrim(student_id),'')) FROM public.club_activities WHERE btrim(academic_year::text)='2569'),
 'db_master_class_rows',(SELECT sum(db_master_class_rows) FROM public.sa_club_group_review_24b),
 'approved_groups',0,'approved_advisers',0) AS detail
UNION ALL SELECT '01_GROUP_SUMMARY',jsonb_build_object('suggestion_type',suggestion_type,'groups',count(*),'db_rows',sum(db_roster_rows),'excel_rows',sum(excel_registration_rows)) FROM public.sa_club_group_review_24b GROUP BY suggestion_type
UNION ALL SELECT '02_GROUP_REVIEW',to_jsonb(g)||jsonb_build_object('suggested_title',o.title) FROM public.sa_club_group_review_24b g LEFT JOIN public.sa_club_order_registry_24b o ON o.academic_year=g.academic_year AND o.order_no=g.suggested_order_no
UNION ALL SELECT '03_ADVISER_SUMMARY',jsonb_build_object('review_status',a.review_status,'assignments',count(*),'with_directory_email',count(*) FILTER(WHERE EXISTS(SELECT 1 FROM public.sa_teacher_directory_22b d WHERE d.teacher_id=a.candidate_master_teacher_id AND lower(btrim(d.directory_email))~'^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$'))) FROM public.sa_club_adviser_registry_24b a GROUP BY a.review_status
UNION ALL SELECT '04_ADVISER_REVIEW',to_jsonb(a)||jsonb_build_object('title',o.title,'master_name',t.full_name,'has_directory_email',EXISTS(SELECT 1 FROM public.sa_teacher_directory_22b d WHERE d.teacher_id=a.candidate_master_teacher_id AND lower(btrim(d.directory_email))~'^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$')) FROM public.sa_club_adviser_registry_24b a JOIN public.sa_club_order_registry_24b o USING(academic_year,order_no) LEFT JOIN public.teachers t ON t.id=a.candidate_master_teacher_id
ORDER BY 1,2;
ROLLBACK;
