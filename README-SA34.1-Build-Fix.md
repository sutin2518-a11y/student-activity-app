# SA-34.1 — Cache Components Build Fix
แก้ Build Error ที่เกิดจาก `export const dynamic = "force-dynamic"` ใน page และ API ของทะเบียนชุมนุม เมื่อโปรเจกต์เปิด `cacheComponents: true`.

## ติดตั้งหลัง SA-34
1. หยุด dev server ถ้ากำลังทำงาน
2. วางทับ `src` และ `tests` ในโปรเจกต์เดิม
3. `node tests/sa34-1-cache-components-test.cjs`
4. `npm run build`
5. เมื่อผ่าน `npm run dev` แล้วเข้าด้วยบัญชีแอดมินที่ `/admin/clubs`

แก้เฉพาะ 2 ไฟล์ต้นฉบับจาก Patch SA-34 โดยลบ route segment config ที่ไม่รองรับ ไม่แก้ next.config.ts, SQL, สิทธิ์ API, CRUD หรือข้อมูลเดิม. API ยังอ่าน Authorization จาก request และส่ง Cache-Control: no-store, private. ไม่ต้องรัน SQL SA-34 ซ้ำ. ชุดทดสอบเป็น static regression ไม่ใช่การทดสอบ runtime หรือ Build จริง. ยังไม่ควร deploy จนกว่าจะผ่านการทดสอบด้วยบัญชีจริงและตรวจ RLS ครบถ้วน.
