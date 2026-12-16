# SA-35.2 — New Teacher Onboarding (safe preview)

ติดตั้งต่อจาก SA-35: หยุด Dev Server, นำ src และ tests วางทับที่ root โปรเจกต์ (เก็บไฟล์อื่นทั้งหมดไว้)

รัน node tests/sa35-2-teacher-onboarding-test.cjs, node tests/sa35-club-access-test.cjs, node tests/sa31-uniform-preview-test.cjs, npm run build, npm run dev

รอบนี้ไม่ต้องรัน SQL และไม่ต้องปรับ .env.local ให้ทดสอบ localhost เท่านั้น
- บัญชี Google โรงเรียนที่มีอีเมลตรงทะเบียนครูหนึ่งรายการ แต่ไม่มี profile: แสดงชื่อและสถานะบัญชีรอเปิดใช้งาน; หากไม่มีการมอบหมายจะแสดง “ยังไม่ได้รับมอบหมายชุมนุม”; ไม่แสดงรายชื่อนักเรียน
- บัญชีครูเดิม: ใช้สิทธิ์ SA-35 เดิม; บัญชีนักเรียน/แอดมินไม่ถูกเปลี่ยน role; บัญชีที่ไม่พบ/กำกวมในทะเบียนไม่ผ่าน
- การเข้าสู่ระบบใหม่ผ่าน auth/complete จะตรวจบัญชีครูที่ยังไม่มี profile หลังตรวจเส้นทางกีฬากลุ่มเดิม และส่งไปหน้าแสดงสถานะหากยังไม่เปิดใช้

## ส่วนสร้าง Profile จริง — ยังไม่เปิดใช้
ข้อมูล schema เดิมของ teachers และ sa_teacher_directory_22b ไม่มีสถานะ active ของครู จึงต้องใช้หลักฐานการอนุมัติสถานะครูเพิ่มก่อน ไม่อนุมานจากโดเมนหรือชื่อ
หลัง SA-38 ตรวจ RLS/API ครบและทดสอบแล้วเท่านั้น: ตรวจ schema อีกครั้ง, สำรองฐาน, ตรวจและติดตั้ง sql act/SA-35.2-provision-function-DEFERRED.sql; ตรวจรายชื่อครู active ที่ผู้ดูแลยืนยัน แล้วตั้งค่า server-only SA_ACTIVE_TEACHER_EMAILS (อีเมลที่ตรวจแล้วคั่นด้วย comma) และ SA_TEACHER_AUTO_PROVISION_ENABLED=true. ไม่ต้องตั้งในรอบนี้ และไม่ใส่ prefix NEXT_PUBLIC.
POST /api/teacher/activity-preview ตรวจ Bearer token จาก Supabase auth, verified Google, school domain, directory unique, explicit active email list, global flag. RPC ตรวจซ้ำ auth.users/identities และ directory/teachers; insert profiles(id,full_name,role) ด้วย teacher เท่านั้น, ON CONFLICT DO NOTHING. ไม่แก้ข้อมูล profile เดิม. SQL function ตรวจ RLS enabled สำหรับตารางหลักเพิ่มเติม (ไม่ใช่การรับรองว่าทุก policy ปลอดภัย) และเปิด execute ให้ service_role เท่านั้น. ไม่มีการให้สิทธิ์ชุมนุมอัตโนมัติ. การจัดการ active ผ่านทะเบียนแอดมินจะเชื่อมต่อภายหลัง ไม่ต้องสร้างบัญชีสมมติ.

ผลทดสอบ: SA35.2 mock, SA35 mock, SA31 mock ผ่าน; ทดสอบ Syntax TS/TSX ด้วย transpileModule; ไม่ได้ทดสอบ full build หรือ SQL บน Supabase จริง. Mock ไม่ใช่การยืนยันความปลอดภัยจริง. กรณี RPC fail ในชุดทดสอบจะพิมพ์ SA35.2 onboarding failed (จำลองเจตนา) ก่อน PASS.
