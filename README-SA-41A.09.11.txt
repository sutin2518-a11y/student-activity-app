SA-41A.09.11 · CKW LIVE TEACHER QUALIFICATIONS DASHBOARD
====================================================
สำหรับ student-activity-app ที่ติดตั้ง SA-41A.09.08 แล้ว (หน้า Admin ที่มีปุ่มนำเข้าวุฒิ Excel)
ไม่ต้องรัน SQL, ไม่เปลี่ยนตาราง/สิทธิ์, ไม่แก้ GS 9.16.x หรือการมอบหมายครูเดิม

ติดตั้งใน CMD / VS Code (แตกไฟล์ ZIP ไว้ในโฟลเดอร์ระดับ package.json):
  node install-SA-41A.09.11.cjs --check
  node install-SA-41A.09.11.cjs
  node test-SA-41A.09.11.cjs
  npm run build
  npm run dev

หน้าเว็บ: http://localhost:3000/admin/uniform/qualifications

ข้อมูล: อ่าน teachers ผ่าน API แอดมินเดิม; อ่าน sa_teacher_qualifications_41a ผ่าน RLS
นับจำนวนครูที่มีวุฒิ/ไม่มีวุฒิ, จำนวนรายการ, สัดส่วนแต่ละประเภทจากฐานปัจจุบัน
ครูหนึ่งคนหลายวุฒิถูกนับเพียงหนึ่งคนใน KPI ครูมีวุฒิ
สถานะยังไม่มีข้อมูลวุฒิ ไม่ใช่ ไม่ผ่านการอบรม
อ่านรายการแบบแบ่งหน้า 500 รายการ/ครั้ง เพื่อไม่ติด default Supabase limit

การใช้:
  - กราฟ/ตัวเลข/ตารางสรุปขึ้นจากฐานจริง (หลังนำเข้า SQL 195 รายการ)
  - ค้นหา/กรอง/เรียงลำดับรายชื่อครู; View / Edit เปิดฟอร์มรายครูเดิม
  - เพิ่ม/แก้/ลบวุฒิในฟอร์มรายคน พร้อม SweetAlert เหมือนเดิม
  - ยังคง Searchable Dropdown แบบ SA-36A.2
  - ปุ่มนำเข้าจาก Excel เดิมยังอยู่ที่ /admin/uniform/qualifications/import แต่ไม่ได้บังคับใช้

ย้อนกลับ (ระบุ path โฟลเดอร์ backup ที่ installer แสดง):
  node install-SA-41A.09.11.cjs --undo .sa41a0911-backups\<backup-name>

เงื่อนไขความปลอดภัย:
  --check จะ STOP หาก TeacherQualificationsClient.tsx ถูกแก้นอกเหนือจากฐาน SA-41A.09.08
  ไม่ให้ติดตั้งทับไฟล์ที่ไม่ตรงตาม hash; สำรองก่อนแก้; สามารถ undo ได้
  หาก Build ไม่ผ่าน ส่งเฉพาะ Error กลับมา (ไม่จำเป็นต้องส่ง ZIP โปรเจกต์ใหม่)
