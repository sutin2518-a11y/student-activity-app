SA-49.3A.1 — Compatible Central Academic Calendar Installer
===============================================================
กรณี SA-49.3A รุ่นแรก STOP: Source differs or patch already applied:
src/app/api/teacher/club-attendance/route.ts

สาเหตุ: ตัวติดตั้งเดิมต้องพบข้อความเก่าเหมือนต้นฉบับทุกตัวอักษร จึงหยุดหากโค้ดชุมนุมเปลี่ยนไปก่อนหน้า
รุ่น 49.3A.1 ยอมรับความต่างด้านช่องว่างและเงื่อนไขปี 2569 รูปแบบเก่าที่ตรวจสอบได้
แต่ยังหยุดหากพบการแก้ตรรกะที่จับคู่ไม่ได้ เพื่อปกป้องโค้ดโรงเรียน

วิธีติดตั้ง
1) เปิด GitHub Desktop ตรวจว่าอยู่โฟลเดอร์ student-activity-app ถูกต้อง
2) แตก ZIP และคัดลอก install-SA-49.3A.1.cjs เพียงไฟล์เดียวไว้ข้าง package.json
3) เปิด CMD ที่ D:\ระบบ\student-activity-app แล้วรันทีละขั้น

node install-SA-49.3A.1.cjs --check
node install-SA-49.3A.1.cjs --apply
node install-SA-49.3A.1.cjs --verify
node install-SA-49.3A.1.cjs --test
npm run build

อย่ารัน --apply หรือคำสั่งต่อไป หาก --check ขึ้น STOP
หากยัง STOP กรุณาส่งไฟล์ src/app/api/teacher/club-attendance/route.ts เวอร์ชันในเครื่องโรงเรียนมาให้ตรวจและทำแพตช์เฉพาะเวอร์ชัน ไม่ให้แก้ด้วยการลบไฟล์หรือวางทับ

SQL:
หลังจาก --apply ผ่าน ให้เปิด Supabase SQL Editor แล้วรัน SA49.3A-Academic-Calendar.sql ที่แนบอยู่ใน ZIP เพียงครั้งเดียว
ถ้ารัน SQL เดิมสำเร็จแล้วไม่ต้องรันซ้ำ ตรวจผล READY_SA49_3A_ACADEMIC_CALENDAR

หมายเหตุ:
- --check ไม่แก้ไฟล์ SQL หรือข้อมูลใด ๆ
- --apply ตรวจทุกไฟล์ก่อนแก้ แล้วสำรองต้นฉบับใน .sa-patches/SA-49.3A
- --rollback ใช้เฉพาะโค้ด (ไม่ย้อนฐานข้อมูล) และจะปฏิเสธหากตรวจพบมีการแก้ไฟล์ต่อจากแพตช์
- ไม่ลบชุมนุม นักเรียน เช็กชื่อ หรือผลประเมิน
- ผู้ออกแบบยังไม่ได้ทดสอบ Full Build กับเครื่องโรงเรียนและ Supabase จริง
