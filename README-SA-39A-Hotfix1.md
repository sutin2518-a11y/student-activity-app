# SA-39A Hotfix 1 — TypeScript null guard
สำหรับโปรเจกต์ที่ติดตั้ง SA-39A แล้ว

แก้ TS18047 ใน src/app/api/teacher/club-attendance/route.ts โดยแยกตรวจ error 23505, error อื่น และ data ที่เป็น null ก่อนเข้าถึง revision/updated_at. กรณีผลลัพธ์ว่างจากการบันทึกพร้อมกันยังคืน HTTP 409 ตามเดิม. ไม่เปลี่ยนเงื่อนไขสิทธิ์หรือ SQL.

1. แตก ZIP นำ src และ tests วางทับโปรเจกต์เดิม
2. node tests/sa39a-club-attendance-test.cjs
3. npm run build
4. npm run dev
5. ทดสอบบัญชีครูจริงที่ /teacher/club ก่อน Push และทดสอบ Production

Mock Test รวมกรณี null และ 23505 ผ่านแล้ว. ยังไม่ได้รัน Full Build หรือทดสอบ Supabase จริงในสภาพแวดล้อมนี้. ไม่ต้องรัน SQL ซ้ำถ้าติดตั้ง SA-39A SQL แล้ว.
