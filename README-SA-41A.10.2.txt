SA-41A.10.2 - ระบบเลือกหลายวุฒิในกิจกรรมในเครื่องแบบ

ปรับจาก source ล่าสุดที่ผู้ใช้แก้เอง (ข้อความที่วาง (2).txt = TeacherQualificationsClient.tsx)
ไฟล์ Dashboard (ข้อความที่วาง (1).txt) จะไม่ถูกแก้ไข และ lib/sa-teacher-qualifications.ts ที่ผู้ใช้ส่งก็ยังคงเดิม

วิธีใช้งานใน CMD ของ VS Code: อยู่ที่ D:\ระบบ\student-activity-app
1) แตก ZIP ลงในโฟลเดอร์โปรเจกต์ (จะได้ install-SA-41A.10.2.cjs และโฟลเดอร์ sa41a1012-payload)
2) node install-SA-41A.10.2.cjs --check
3) node install-SA-41A.10.2.cjs --apply
4) node test-SA-41A.10.2.cjs
5) npm run build
6) npm run dev

ถ้า STOP_CHANGED_USER_FILE: หยุดทันที ไม่ต้องใช้ --force เพราะไฟล์มีการแก้ไขหลังส่งต้นฉบับมา
Undo ใช้คำสั่งที่ตัวติดตั้งแสดง หลังคำว่า Undo

การทำงาน
- หน้าจอเดิม: Admin > ทะเบียนวุฒิ > จัดการวุฒิรายบุคคล > + เพิ่มวุฒิ
- เลือกกิจกรรม 1 ประเภทและหลายวุฒิใน Dropdown แบบค้นหา/checkbox
- เพิ่มหลักสูตรพิเศษหลายรายการได้ในรอบเดียว
- ถ้าครูมีวุฒิต่างกิจกรรม ให้บันทึกเป็นรอบใหม่โดยไม่ต้องเลือกครูใหม่
- เลขใบรับรองและวันที่ใช้ร่วมกันในรอบเดียว (ถ้าต่างกันให้แยกรอบ)
- ระบบข้ามรายการซ้ำ รวมถึง SS.B.T.C. และ S.S.B.T.C. ซึ่งใช้รหัสต่างกันเล็กน้อย
- ไม่มีวุฒิ ไม่บันทึกเป็นแถวในตารางเพื่อไม่ให้ตัวเลขสถิติผิด
- แก้ไขรายการที่นำเข้าจาก Excel เดิม ยังคงทำได้ทีละรายการเหมือนเดิม
- ข้อมูลนักเรียน/ชุมนุม/กีฬากลุ่ม และหน้า Dashboard ไม่ถูกแก้ไข
- ไม่ต้องรัน SQL ใหม่หรืออัปโหลด Excel ซ้ำ

หมายเหตุ: มีการทดสอบ TS parser, typecheck helper, unit tests และติดตั้ง/ย้อนกลับบนสำเนาแล้ว แต่ยังไม่ได้ run full Next build ในเครื่องผู้ใช้


=== REVISED AFTER INSPECTING USER'S CKW2021(2).xlsx (20 Dec 2569) ===
This ZIP REPLACES the earlier SA-41A.10.2 download. Do NOT install both versions.
In "ครูกิจกรรมเครื่องแบบ 22569", column U "วุฒิผู้บำเพ็ญประโยชน์":
 - ผ่านการอบรมขั้นพื้นฐาน: 15 rows
 - ผ่านการอบรมขั้นสูง: 3 rows
 - ผ่านการอบรมขั้นพื้นฐาน /ขั้นสูง/ขั้นผู้นำ: 1 row (preserved as one existing record)
 - SS.B.T.C.: 1 row (Scouting qualification entered in this column; do not relabel as Guide qualification)
The revised dropdown for "ผู้บำเพ็ญประโยชน์" has three real level choices:
 - ผ่านการอบรมขั้นพื้นฐาน
 - ผ่านการอบรมขั้นสูง
 - ผ่านการอบรมขั้นผู้นำ
And retains "ไม่มีวุฒิ" and "อื่น ๆ".
Existing imported 195 qualification rows, teacher registry, and attendance are NOT changed by installation.
The duplicate guard recognizes the historical combined 3-level text.
No database migration or extra Excel import is needed.

Install exactly as before:
 node install-SA-41A.10.2.cjs --check
 node install-SA-41A.10.2.cjs --apply
 node test-SA-41A.10.2.cjs
 npm run build
