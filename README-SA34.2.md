# SA-34.2 — Supabase Client Type Fix

แก้ TS2345 ใน src/app/api/admin/clubs/route.ts บรรทัด 135–139 ของ SA-34.1
โดยอนุมาน AdminClient จาก createAdminClient ซึ่งเป็นฟังก์ชันสร้าง Client ที่ใช้จริง
ไม่เปลี่ยนการตรวจสอบบัญชี การอ่าน/แก้ทะเบียน RPC การตั้งค่า cacheComponents หรือฐานข้อมูล

## ติดตั้ง (หลัง SA-34 และ SA-34.1)
1. หยุด dev server ถ้ากำลังทำงาน (Ctrl+C)
2. แตก ZIP แล้ววาง src และ tests ทับโฟลเดอร์ในโปรเจกต์เดิม
3. node tests/sa34-2-supabase-client-type-test.cjs
4. npm run build
5. เมื่อผ่าน: npm run dev แล้วเปิด http://localhost:3000/admin/clubs

ไม่ต้องรัน SQL ซ้ำ ไม่ต้อง npm install ไม่ต้องแก้ tsconfig หรือ next.config

## การตรวจสอบก่อนส่ง
- Static regression test ผ่าน
- แบบจำลอง TypeScript ของ generic Supabase client ทำให้โค้ดก่อนแก้เกิด TS2345 ทั้ง 5 จุดเหมือนภาพ และโค้ดหลังแก้ผ่าน strict type check ในแบบจำลอง
- ยังไม่ได้ตรวจด้วย dependency Supabase จริงหรือ build ทั้งโปรเจกต์ เพราะไม่มี node_modules ของโปรเจกต์ในสภาพแวดล้อมนี้
- ไม่มีไฟล์ระบบกีฬากลุ่มใน Patch
