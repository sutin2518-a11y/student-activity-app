SA-48 • CKW — Activity card statistics (admin only) + Guidance card name

ฐานโค้ด: SA-44.3 + SA-47; ไม่มีการเปลี่ยนรูป สี และโครงสร้างการ์ด

การติดตั้งบนเครื่องโรงเรียน
1. คัดลอก install-SA-48.cjs ไว้ข้าง package.json (ไม่ต้องคัดลอก patch-files)
2. node install-SA-48.cjs --check  (ต้องเห็น READY SA-48; ถ้าขึ้น STOP ให้หยุด)
3. node install-SA-48.cjs --apply
4. node install-SA-48.cjs --verify
5. node install-SA-48.cjs --test
6. Supabase SQL Editor: รันไฟล์ sql/SA48/SA48-Home-Activity-Statistics.sql หนึ่งครั้ง
7. ตรวจผล SELECT sa48_home_activity_stats() ใน SQL Editor ว่าแสดง JSON ตัวเลขครบ
8. npm run build (ต้องผ่าน)
9. GitHub Desktop Commit / Push -> ตรวจ Vercel Ready

การ์ดผู้ดูแลระบบ:
- ชุมนุม: นักเรียนใช้งานที่อยู่ใน club_activities ปีการศึกษาปัจจุบัน (student_id เทียบกับทะเบียนกลาง)
- เครื่องแบบ: นักเรียน ม.1–3 ที่มีสังกัดใน uniform_activities ไม่จำกัดปีตามนโยบายทะเบียนเดิม
- เพื่อสังคมฯ: จำนวนนักเรียนใช้งานที่มีรายการ participated ใน sa43_social_records ปีปัจจุบัน และกิจกรรมรออนุมัติแบบ DISTINCT event_key
- แนะแนว: อยู่ระหว่างพัฒนาระบบ ไม่มีตัวเลขสมมติ ไม่ใช่ศูนย์ผู้ดูแลระบบ

ข้อมูลสถิติเป็นสรุปจำนวนเท่านั้น ไม่เปิดเผยรายชื่อหรือนักเรียนรายบุคคล ผ่าน route ที่ตรวจ Google email, allowlist, profile role=admin
SQL เพิ่มฟังก์ชัน read-only ที่ให้ service_role เรียกได้เท่านั้น ไม่แตะข้อมูลเดิม
ส่วนผู้ใช้ครูและนักเรียนยังใช้หน้าเดิม ไม่มีการอ่านสถิติเฉพาะผู้ดูแลระบบ
ส่วนตัวเลขสรุปด้านบนสุดยังใช้ /api/sa-home เดิมเหมือนก่อน

ข้อจำกัด:
- ตัวเลขกิจกรรมเพื่อสังคมฯ อ้างอิง SA-43 (ระบบใหม่) เท่านั้น ไม่รวม legacy volunteer_records
- หากฐานข้อมูล/SQL มีปัญหา การ์ดจะแสดง “สถิติยังไม่พร้อม” ไม่แสดง 0 ปลอม
- ยังไม่ได้เชื่อมฐานจริง/ทดสอบ Full Build บนเครื่องโรงเรียน
- ไม่จำเป็นต้องตั้งค่า Resend หรือเปิดส่งอีเมล

Rollback code: node install-SA-48.cjs --rollback
Rollback code ไม่ลบ SQL function ใน Supabase (ไม่กระทบข้อมูล)
