SA-39C Hotfix 1 — TypeScript Status Narrowing
ใช้ต่อจาก SA-39C ที่ติดตั้งแล้วเท่านั้น
แก้ TS7053 ที่ src/app/api/teacher/club-attendance/route.ts บรรทัด 116
กำหนดค่า JSON จาก Object.entries เป็น unknown ก่อนตรวจสอบสถานะทั้งสี่
คงการนับ invalidMarks, historicalMarks, missing และการตรวจสิทธิ์เดิม
ไม่มี SQL และไม่แก้ข้อมูลที่บันทึกแล้ว

ติดตั้ง: หยุด dev server, สำรองไฟล์เดิม, แตก ZIP และวางทับ src และ tests
node tests/sa39a-club-attendance-test.cjs
node tests/sa39-perf2-on-demand-test.cjs
npm run build
npm run dev

ผลตรวจใน sandbox: จำลอง TS7053 จากโค้ดเดิมได้ และ strict type-check ของ route.ts
พร้อม sa-club-access.ts โดยใช้ declarations จำลอง dependency ผ่านหลังแก้ไข
Mock tests 7 รายการผ่าน (รวมข้อมูลสถานะผิดรูปแบบ)
ยังไม่ได้ Full Build ด้วย dependencies จริงหรือเชื่อมต่อ Supabase
ทดสอบ http://localhost:3000/teacher/club/summary
ทดสอบ http://localhost:3000/admin/club-attendance
