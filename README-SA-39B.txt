SA-39B — รายงานติดตามการเช็กชื่อชุมนุมรายวัน (Admin)
ฐานโค้ด: SA-39-PERF.2 On-Demand Activity Loading + SA-39A เดิมที่ติดตั้งแล้ว
ติดตั้ง: สำรองโค้ดปัจจุบัน นำ src และ tests วางทับที่ root โปรเจกต์
ไม่ต้องรัน SQL หรือ npm install ถ้า dependencies เดิมครบ ไม่เปลี่ยนตารางหรือผลการเช็กชื่อ
ทดสอบ:
node tests/sa39a-club-attendance-test.cjs
node tests/sa39-perf2-on-demand-test.cjs
npm run build
npm run dev
http://localhost:3000/admin/club-attendance
หรือ /admin/clubs > ติดตามการเช็กชื่อ
เลือกวันที่แล้วกดแสดงผล การเปลี่ยนตัวกรอง/ค้นหาเป็นการกรองในหน่วยความจำ ไม่เรียก API เพิ่ม
ข้อมูลสรุปจากผลที่บันทึกใน sa39_club_attendance_sessions เฉพาะวันที่เลือก ไม่อ่าน club_activities หรือ student_database ในโหมดรายงาน
นับตามกลุ่มสมัครที่จับคู่ยืนยันแล้ว ไม่ใช่จำนวนชุมนุมตามคำสั่งหรือจำนวนนักเรียนไม่ซ้ำ ไม่ใช่การรับรองว่ารายชื่อปัจจุบันครบ
กลุ่มที่ยังไม่พร้อมและผลเก่าที่ไม่ตรงกับ mapping ปัจจุบันแสดงจำนวนแยก ไม่ลบข้อมูล
รายงานอ่านอย่างเดียว ใช้สิทธิ์ admin + allowlist STUDENT_ADMIN_EMAILS เดิม ไม่ส่ง marks รายบุคคลกลับเบราว์เซอร์
ทดสอบบัญชีครูเรียก mode=daily-report ต้อง 403, บัญชีแอดมินเห็นผล, เลือกวันไม่มีผลต้องแสดงยังไม่มีผล, ตรวจผลจากบัญชีครูที่บันทึกจริง
Mock test ผ่านในสภาพแวดล้อมทดสอบ ไม่ได้รัน full Next.js build หรือฐานข้อมูล production
เมื่อผ่าน Build และทดสอบบัญชีจริง จึง commit/push และตรวจ Vercel Ready
