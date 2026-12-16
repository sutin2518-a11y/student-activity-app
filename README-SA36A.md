# SA-36A — ทะเบียนครูกิจกรรมเครื่องแบบ (Admin CRUD)
ฐาน: SA-35.2 + SA-34.3 + SA-31.2, ปีการศึกษา 2569

## ติดตั้งตามลำดับ
1. สำรองฐานข้อมูลและเก็บสำเนาโค้ดปัจจุบัน หยุด dev server
2. รัน `sql act/SA-36-uniform-registry-rollback-test.sql` ใน Supabase SQL Editor
   คาด PASS_SA36_UNIFORM_ROLLBACK, roster_total=140, active_rows=140, activity_heads=1, audit_rows=0
   SQL ทดสอบ DDL, baseline และ privileges แล้ว rollback ทั้งหมด ไม่ทดสอบ RPC mutation จริง
3. เมื่อผลถูกต้อง รัน `sql act/SA-36-uniform-registry-apply.sql` ครั้งเดียว คาด READY_SA36_UNIFORM_ADMIN พร้อมยอดเดิม
4. วางทับ src และ tests ในโปรเจกต์เดิม (ต้องติดตั้ง SQL ก่อน เพราะ API เครื่องแบบใช้ is_active ใหม่)
5. node tests/sa36-uniform-admin-test.cjs
   node tests/sa31-uniform-preview-test.cjs
   node tests/sa35-2-teacher-onboarding-test.cjs
   npm run build
   npm run dev
6. เข้าด้วยบัญชีแอดมินที่มี profiles.role=admin และอยู่ใน STUDENT_ADMIN_EMAILS และ Google โรงเรียน เปิด http://localhost:3000/admin/uniform
7. ตรวจยอด 140 การมอบหมายและแท็บกลุ่ม กอง หมู่ (จำนวนแถว ไม่ใช่คนไม่ซ้ำ) ก่อนทดลองแก้ไขจริง

## ขอบเขต
- เพิ่ม/แก้ไข/ปิด/เปิดรายการมอบหมายครู (ไม่ลบถาวร) พร้อม revision ตรวจข้อมูลเก่าและ audit
- หัวหน้างาน ACTIVITY_HEAD เดิมได้รับการป้องกัน ไม่ใช้เป็นสิทธิ์ครูผู้สอน
- การมอบหมายมีผลกับสิทธิ์ดูรายชื่อใน SA-36 Preview หลังบันทึก ไม่ได้เปิดสิทธิ์บันทึกผลจริง
- สิทธิ์ตามกิจกรรม/ระดับชั้น ยังไม่จำกัดกลุ่ม กอง หมู่; ไม่แก้ไขสังกัดนักเรียนหรือเปิด Profile อัตโนมัติ
- ยอดข้อมูลพร้อมเป็นเพียงการตรวจความครบถ้วนของทะเบียน ไม่รับรองว่า Profile เปิดแล้ว/ครูยังปฏิบัติงาน
- API ตรวจบัญชี Google, role และ allowlist ฝั่ง server; RPC ให้เฉพาะ service_role, audit เป็น private
- ไม่ Deploy จนกว่าทดสอบ RLS และ API ทั้งระบบเสร็จ; หากมี SA-31/SA-35 ที่เผยแพร่บน Production ซึ่งอ่านทะเบียน SA-30 อยู่ ต้องตรวจให้แน่ใจว่าเส้นทางดังกล่าวใช้ is_active ก่อนปิดรายการจริง เพราะโค้ดเก่าไม่รู้จัก is_active
- หาก SQL แจ้ง SA36_BASELINE_CHANGED ให้หยุด ไม่แก้เลข baseline เอง; หาก SA36_ALREADY_INSTALLED ไม่ต้องรัน Apply ซ้ำ
- ไม่แตะระบบกีฬากลุ่ม

## ผลตรวจในสภาพแวดล้อมผู้จัดทำ
Mock SA-36, SA-31, SA-35 และ SA-35.2 ผ่าน; transpile TypeScript ผ่าน; ยังไม่ได้รัน SQL หรือ Build ทั้งโปรเจกต์กับ dependencies จริง
