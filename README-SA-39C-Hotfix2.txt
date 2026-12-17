SA-39C Hotfix 2 — Prerender current date

ติดตั้งทับ SA-39C และ Hotfix 1 ที่มีอยู่ โดยคัดลอก src และ tests
แก้ admin/club-attendance/page.tsx ให้คำนวณวันที่ Asia/Bangkok หลัง mount ผ่าน useEffect เท่านั้น ไม่เรียก new Date() เพื่ออ่านเวลาปัจจุบันระหว่าง render
รวม API และชุดทดสอบ Hotfix 1 เพื่อรักษาการแก้ TS7053 เดิม
ไม่แก้ SQL, สิทธิ์, ตารางข้อมูล หรือระบบกีฬากลุ่ม

node tests/sa39c-prerender-date-test.cjs
node tests/sa39a-club-attendance-test.cjs
node tests/sa39-perf2-on-demand-test.cjs
npm run build
npm run dev

Mock tests ผ่าน 8 รายการ ตรวจ TypeScript ของ API ด้วย stubs ผ่าน ยังไม่ได้รัน Next.js Full Build ด้วย dependencies จริง
ทดสอบ http://localhost:3000/admin/club-attendance และ http://localhost:3000/teacher/club/summary
