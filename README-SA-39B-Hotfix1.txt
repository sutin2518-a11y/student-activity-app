SA-39B Hotfix 1 — TypeScript status counts
ใช้ต่อจาก SA-39B เท่านั้น (ต้องมี SA-39-PERF.2 ก่อน)
แก้ TS7053 ที่ route.ts:103:124 ด้วย switch และชนิด unknown ป้องกัน index ด้วย any; นับเฉพาะ PRESENT/ABSENT/LEAVE/LATE
ไม่มีการแก้สิทธิ์ SQL หรือข้อมูลจริง
หยุด dev server แล้วคัดลอก src และ tests ทับโปรเจกต์เดิม
node tests/sa39a-club-attendance-test.cjs
node tests/sa39-perf2-on-demand-test.cjs
npm run build
npm run dev
ทดสอบ http://localhost:3000/admin/club-attendance และ http://localhost:3000/teacher/club
ตรวจแล้ว: mock tests 5 ผล PASS, strict TypeScript check เฉพาะบล็อกที่แก้ผ่าน; ยังไม่ได้ full build หรือทดสอบฐานข้อมูลจริง
