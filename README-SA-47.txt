SA-47 — หน้าแรกและระบบจำบัญชีแบบปลอดภัย (CKW, 21 ธันวาคม 2569)

แก้: ปุ่มกลับหน้าหลักของชุมนุม/เครื่องแบบ/จิตอาสา/แนะแนวและหน้าเกี่ยวข้องให้เป็น / (หน้าหลักระบบกิจกรรม)
ปรับ: หน้าแรกจำโปรไฟล์ที่เคยตรวจสอบแล้วใน sessionStorage (บัญชีเดียวกัน, 3 นาที) และจำตัวเลขนักเรียนในหน่วยความจำ 1 นาที
สำคัญ: Cache นี้ใช้แสดงชื่อ/เมนูเท่านั้น ไม่ใช่การยืนยันสิทธิ์ ข้อมูลนักเรียน/การเช็กชื่อ/การอนุมัติยังตรวจ JWT และสิทธิ์จาก API+RLS ทุกครั้ง
ไม่เก็บ access_token/refresh_token ใน cache ใหม่ ไม่แก้ Supabase SQL ไม่เปลี่ยนกีฬากลุ่ม

ติดตั้ง: วาง install-SA-47.cjs ไว้ข้าง package.json ที่ D:\ระบบ\student-activity-app
เปิด CMD ในโปรเจกต์:
 node install-SA-47.cjs --check
 node install-SA-47.cjs --apply
 node install-SA-47.cjs --verify
 node install-SA-47.cjs --test
 npm run build
ถ้า --check ขึ้น STOP ให้หยุดก่อน ไม่ต้องใช้ --apply; ส่งข้อความ STOP มาให้ตรวจ
หาก Build ผ่าน ตรวจ Git diff, Commit เฉพาะไฟล์ src, Push origin, ตรวจ Vercel Ready
Backup สำหรับ --rollback เก็บภายนอกโครงการที่ %USERPROFILE%\.ckw-sa-backups\SA-47

การทดสอบหลัง Deploy:
- หน้าแรก / เห็นชื่อจากบัญชีที่ล็อกอินแล้วเมื่อกลับจากเมนู ไม่แสดงรอตรวจโปรไฟล์ทุกครั้งภายใน 3 นาที
- /teacher/club, /teacher/uniform, /teacher/volunteer ปุ่มกลับไป /
- /student/club, /student/uniform, /student/volunteer, /student/guidance ปุ่มกลับไป /
- /teacher/my-class และ /teacher/club/preview ปุ่มกลับไป /
- เปลี่ยนบัญชี/ออกจากระบบ: cache ชื่อเดิมต้องไม่ถูกนำมาใช้กับบัญชีใหม่
- หน้าที่ต้องเช็กชื่อยังต้องโหลดรายชื่อจริงจากเซิร์ฟเวอร์ (SA45 API ใช้คำขอเดียวสำหรับรายการเริ่มต้นแล้ว)
- กรณีไม่เห็นผล ตรวจว่าตัว Deploy เป็น commit ล่าสุดและรีเฟรชเว็บไซต์แบบ hard reload
