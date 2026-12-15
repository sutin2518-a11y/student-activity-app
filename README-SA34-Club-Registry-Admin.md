# SA-34 — Club Registry Admin (ปีการศึกษา 2569)

## วัตถุประสงค์
สร้างหน้า Admin สำหรับตรวจสอบและจัดการทะเบียนชุมนุมที่สร้างจาก SA-33 โดยแยก 3 ทะเบียนออกจากกัน:

1. ทะเบียนชุมนุมตามคำสั่ง 512/2569
2. ชื่อกลุ่มสมัครจากข้อมูลจริงของนักเรียน
3. รายการครูที่ปรึกษาตามคำสั่งและตัวเลือกจับคู่กับทะเบียนครูกลาง

การอนุมัติใน SA-34 เป็นการยืนยันความถูกต้องของทะเบียนเท่านั้น **ยังไม่เปิดสิทธิ์ครูที่ปรึกษา** และไม่แก้ไข `club_activities`, `attendance_records` หรือข้อมูลนักเรียน

## ไฟล์ใน Patch

- `sql act/SA-34-preflight-readonly.sql` — ตรวจความพร้อมแบบอ่านอย่างเดียว
- `sql act/SA-34-club-registry-admin-crud.sql` — เพิ่ม audit, คอลัมน์สถานะ และ RPC สำหรับ CRUD ที่เรียกได้เฉพาะ service_role
- `src/app/admin/clubs/page.tsx` — หน้า Admin
- `src/app/admin/clubs/ClubRegistryClient.tsx` — หน้าจอ 4 แท็บ
- `src/app/api/admin/clubs/route.ts` — API ที่ตรวจ token กับ Supabase Auth และตรวจ `STUDENT_ADMIN_EMAILS` ฝั่ง Server
- `src/app/admin/layout.tsx` — เพิ่มเมนู “ตรวจสอบทะเบียนชุมนุม”
- `tests/sa34-club-registry-test.cjs` — ชุดตรวจ Static

## ลำดับติดตั้ง

### A. ตรวจฐานข้อมูลก่อน

1. เปิด Supabase SQL Editor
2. รัน `sql act/SA-34-preflight-readonly.sql`
3. ตรวจผลว่าได้ `READY_SA34_PREFLIGHT` และยอดฐานเดิมเป็น 117 ชุมนุม, 139 รายการครูที่ปรึกษา, 138 กลุ่มสมัคร
4. ตรวจว่า `approved_advisers` และ `approved_groups` ยังเป็น 0 และ `sa34_already_installed` เป็น false
5. หากไม่ตรง ให้หยุดและส่งผล SQL กลับมาตรวจ ไม่ต้องรันไฟล์ Apply

### B. ติดตั้ง SQL SA-34

1. สำรองฐานข้อมูลก่อน
2. รัน `sql act/SA-34-club-registry-admin-crud.sql` เพียงครั้งเดียว
3. ผลท้ายไฟล์ควรแสดง `SA34_READY` และยอดฐานเดิมยังเป็น 117 / 139 / 138
4. ห้ามรัน SA-33 ซ้ำ

### C. ติดตั้ง Patch ในโปรเจกต์

1. แตก ZIP นี้
2. คัดลอกโฟลเดอร์ `src` และ `tests` ไปวางที่โฟลเดอร์หลักของ `student-activity-app`
3. อนุญาตให้ Replace เฉพาะ `src/app/admin/layout.tsx` ตาม Patch
4. ไม่ต้องนำโฟลเดอร์ `sql act` ไปไว้ใน `src`; ใช้รันใน Supabase เท่านั้น

### D. ทดสอบ Localhost

```cmd
node tests/sa34-club-registry-test.cjs
npm run build
npm run dev
```

เปิด `http://localhost:3000/admin/clubs` ด้วยบัญชีที่อยู่ใน `STUDENT_ADMIN_EMAILS`

## Environment ที่ API ใช้

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SECRET_KEY` หรือ `SUPABASE_SERVICE_ROLE_KEY` (ฝั่ง Server เท่านั้น ห้ามใช้ prefix `NEXT_PUBLIC_`)
- `STUDENT_ADMIN_EMAILS`

API ตรวจ token ผ่าน `supabase.auth.getUser()` และตรวจอีเมลกับ allowlist ทุกคำขอ ไม่เชื่อ role ที่ส่งมาจาก Browser

## ความสามารถและข้อจำกัด

- ชุมนุม: แก้ชื่อ, ทำเครื่องหมายตรวจทาน, เพิ่มรายการ, ปิด/คืนรายการแบบ soft-delete
- กลุ่มสมัคร: เลือกชุมนุมปลายทาง, บันทึกข้อเสนอ, ยืนยันการจับคู่ หรือยืนยันว่าไม่มีชุมนุม
- ครูที่ปรึกษา: แก้ชื่อจากคำสั่ง, เลือกครูจากทะเบียนกลาง, ยืนยันการจับคู่, เพิ่มรายการ, ปิด/คืนรายการ
- ประวัติ: บันทึกผู้ดำเนินการ, เวลา, ประเภทการเปลี่ยนแปลง และรายการที่แก้ไข
- ใช้ optimistic concurrency เพื่อลดการเขียนทับเมื่อข้อมูลเปลี่ยนจากผู้ดูแลคนอื่น
- ไม่มี hard delete; ปิดรายการเพื่อรักษาประวัติ
- ไม่แก้ข้อมูลนักเรียนหรือรายชื่อใน `club_activities`
- ไม่เปิดสิทธิ์ครูจากการกดยืนยันในหน้านี้
- ยังไม่มีการนำเข้ากลุ่มสมัครใหม่จาก Excel ในหน้านี้; ใช้รายการที่สร้างไว้ใน SA-33 เป็นฐาน

## หมายเหตุการทดสอบ

Patch ผ่าน Static Test และ TypeScript transpile/syntax checks ในสภาพแวดล้อมจัดทำ Patch แล้ว แต่ยังไม่ได้รันกับ Supabase จริงหรือ Build ทั้งโปรเจกต์ เนื่องจากไม่มี `node_modules` ของเครื่องผู้ใช้ในสภาพแวดล้อมนี้ ต้องทดสอบ Localhost หลังติดตั้งก่อน Deploy
