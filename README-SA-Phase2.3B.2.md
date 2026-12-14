# SA Phase 2.3B.2 — Activity Only (UI)

อ้างอิง student-activity-latest.zip และ admin/layout.tsx จาก Phase 2.1 ซึ่งมีเมนูทะเบียนครูแล้ว ตรวจสอบรายชื่อไฟล์ของ Patch SA ถัดมาว่าไม่ทับไฟล์ทั้ง 5 นี้

- หยุด dev server, ตรวจ GitHub Desktop ว่าไม่มีการแก้ไขไฟล์ทั้ง 5 ที่ยังไม่ได้สำรอง
- นำ src ไปวางรวมกับโปรเจกต์เดิม (ห้ามลบ src เดิม)
- npm run build แล้ว npm run dev
- ตรวจหน้าหลัก / และ /admin ว่าไม่แสดงเช็คชื่อประจำวัน
- เปิด /teacher/attendance และ /teacher/summary ต้องถูกส่งไป /teacher
- ตรวจ /teacher/club และ /teacher/uniform รวมถึง /teacher/volunteer และ /student/guidance ว่ายังเปิดได้ (ใช้บัญชีที่มีสิทธิ์)
- ตรวจ /group-sports ว่ายังเปิดได้

ไม่ต้องรัน SQL ไม่ต้อง npm install ไม่แก้ .env.local ไม่แก้สิทธิ์บัญชี ไม่ลบ attendance_records หรือข้อมูลเดิม

ข้อจำกัด: ปิดการใช้งานผ่านหน้าเว็บเท่านั้น ไม่ได้เพิกถอนสิทธิ์ PostgREST หรือเปลี่ยน RLS ของ attendance_records การปิดสิทธิ์ระดับฐานข้อมูลต้องตรวจเงื่อนไขแยกข้อมูลรายวัน/รายกิจกรรมก่อน ไม่รับรองความปลอดภัยทั้งหมด ปัญหา 403 ของทะเบียนนักเรียนและครูที่เครื่องบ้านยังไม่ได้แก้

ยังไม่ได้ Build ทั้งโปรเจกต์หรือทดสอบกับ Supabase จริง
