# SA-49.4B — Admin Central Academic Year (SAFE PREPARATION)

สถานะ: แพตช์หน้าแอดมินสำหรับ **เตรียมปีการศึกษา** (ไม่ใช่การสลับปีทั้งระบบ)

อ้างอิงซอร์สจริงจาก `student-activity-app-SA49.4.zip` ที่ผู้ใช้ส่งวันที่ 21 ธันวาคม 2569

## เพิ่มอะไร

- เมนู Admin -> `จัดการปีการศึกษากลาง` `/admin/academic-year`
- หน้าแอดมินแสดงปีการศึกษากลาง, ปีทะเบียนเดิม, รายการปีที่เตรียมไว้, สถานะยืนยันปฏิทิน
- API `/api/admin/academic-year`: GET ข้อมูลสำหรับแอดมิน และ POST เพื่อ **เตรียมปีเพิ่ม** เท่านั้น
- บังคับ Google Workspace (`@chiangkham.ac.th`) + ยืนยันอีเมล + provider Google + profile.role admin + `STUDENT_ADMIN_EMAILS` ทุกคำขอ
- ยืนยัน SweetAlert ก่อนสร้างปีใหม่
- **ไม่มี** API สลับปีที่ใช้งาน, ไม่มีการแก้ `system_settings`, ไม่มีการแก้ผลประเมิน/รายชื่อ/ตารางกิจกรรม
- เมนูลิงก์ไปยังปฏิทิน SA-49.3A ที่มีอยู่เดิม

## ข้อจำกัดสำคัญ

ขณะนี้หลาย API ยังมี `2569` แบบคงที่ในโค้ด (เช่น เมนูทะเบียนเครื่องแบบ, กฎชุมนุม, ตัวอย่างกิจกรรมและการตรวจตัวตนบางจุด) และบางฟังก์ชันอ่านปีจาก `system_settings` แต่ SA-49.3A คำนวณปี/ภาคเรียนจากปฏิทิน ดังนั้นการสลับปีจริงก่อนย้ายโค้ดเป็น multi-year อาจเกิดข้อมูลข้ามปี/ไม่พบข้อมูล แม้ `npm run build` จะผ่าน

SA-49.4B จึง **ไม่อนุญาตการเปลี่ยนปีปฏิบัติการจริง**. ปี 2570 ที่สร้างไว้เป็น metadata สำหรับเตรียมงานเท่านั้น

## การติดตั้ง (CMD / Terminal ใน VS Code)

1. **สำรองโค้ดและฐานข้อมูล** ก่อนติดตั้ง
2. แตกไฟล์ ZIP นี้; คัดลอก **ไฟล์ `install-SA-49.4B.cjs` เพียงไฟล์เดียว** ไปใน `D:\ระบบ\student-activity-app` (ไม่ต้องคัดลอกโฟลเดอร์ src จาก ZIP)
3. เปิด Terminal ในโปรเจกต์ แล้วรัน:

```cmd
node install-SA-49.4B.cjs --check
node install-SA-49.4B.cjs --apply
node install-SA-49.4B.cjs --verify
node install-SA-49.4B.cjs --test
npm run build
```

4. Supabase SQL Editor: ถ้ายังไม่ได้รัน Foundation ให้รันไฟล์ที่ **มีอยู่แล้วในโปรเจกต์** `supabase/migrations/20261221_sa49_4_central_academic_year_foundation.sql` หนึ่งครั้ง หลังสำรองฐานข้อมูล หากเคยรันแล้วไม่ต้องรันซ้ำ
5. เปิดเว็บ `https://student-activity-app-1.vercel.app/admin/academic-year` หลัง Deploy แล้วเข้าสู่ระบบด้วยแอดมินเพื่อทดสอบ
6. หาก Build ผ่านและเช็กสิทธิ์/ข้อมูลแล้วจึง Commit และ Push ด้วย GitHub Desktop

### ทดสอบ

- ผู้ใช้ทั่วไปต้องไม่สามารถ GET/POST `/api/admin/academic-year` (HTTP 401/403)
- แอดมินเห็นปี `2569` (ถ้าค่า Foundation และทะเบียนเดิมเป็น 2569)
- เพิ่ม `2570` แล้วต้องเห็นสถานะ `เตรียมไว้`; หน้า Home และกิจกรรมยังอ้างปีเดิม
- กดเพิ่มปีเดิมซ้ำต้องไม่ทำให้ข้อมูลเปลี่ยน
- ตรวจว่าเปิดหน้า `/admin/academic-calendar` ได้เช่นเดิม
- ทดสอบ Supabase จริงและ Vercel เพิ่มต่างหาก — เครื่องมือ --test ตรวจไฟล์และ invariant เท่านั้น

## ย้อนกลับเฉพาะซอร์ส

```cmd
node install-SA-49.4B.cjs --rollback
```

Rollback คืนไฟล์ที่แก้จาก backup ใน `LOCALAPPDATA\CKW-SA-backups\SA-49.4B` (หากไฟล์ถูกแก้หลังติดตั้งจะปฏิเสธการย้อนกลับ เพื่อไม่ลบงานใหม่) **ไม่ลบข้อมูลปีที่สร้างใน Supabase**

## หมายเหตุ

- ไม่มีไฟล์ `.env.local` หรือ credential อยู่ในแพตช์
- ไม่แก้หน้า Group Sports หรือสิทธิ์เดิม
- SQL foundation เป็นส่วนที่มีอยู่แล้วในโปรเจกต์ต้นฉบับ; แพตช์นี้ไม่สร้าง migration ใหม่และไม่รัน SQL เอง
