# SA-38B.2B — Registry RPC Audit & Direct Access Rollback

ใช้ต่อจาก SA-38B.2A ที่ Build ผ่านแล้ว ไม่ต้องวางโค้ดหรือ npm install. รอบนี้ไม่มี Apply/COMMIT และไม่ลบข้อมูล

## ขั้นตอน
1. รัน `sql act/01-SA-38B.2B-registry-rpc-audit-readonly.sql` ทั้งไฟล์ใน Supabase SQL Editor. Export CSV (ตรวจข้อความนิยามฟังก์ชันว่ามี secret หรือไม่ก่อนส่ง). ต้องมี READY_SA38B2B_REGISTRY_RPC_AUDIT_READONLY ใน 00_SUMMARY และ target_tables=4.
2. สำรองฐานข้อมูล และรัน `sql act/02-SA-38B.2B-registry-direct-access-rollback-test.sql` ทั้งไฟล์ในช่วงใช้งานน้อย. มีการขอ lock ตารางชั่วคราว (timeout 3 วินาที; statement timeout 45 วินาที). ถ้าติด lock ให้หยุด ไม่เพิ่ม timeout โดยไม่ตรวจสอบ. ห้ามเปลี่ยน ROLLBACK เป็น COMMIT. ไม่รันบางช่วงของไฟล์.
3. ส่ง CSV ของ 01 และภาพผล 02. หากเกิดข้อผิดพลาด ให้ส่งข้อความ error และหาก session ยังเปิด transaction ให้ ROLLBACK ก่อน. ไม่มีการทดสอบ RPC ด้วยข้อมูลบุคคลจริงใน SQL นี้.

## ผลที่ต้องการจาก 02
- PASS_SA38B2B_REGISTRY_ACCESS_ROLLBACK
- target_tables=4
- remaining_client_table_column_grants=0
- service_grants_unchanged=true
- public_routines_unchanged=true
- rls_unchanged=true
- rollback_only=true

## หลักฐานจากรายงานเดิม (CSV query 12)
- student_database: anon/authenticated มี SELECT, REFERENCES, TRIGGER, TRUNCATE
- teachers: anon/authenticated มี SELECT, INSERT, UPDATE, DELETE, REFERENCES, TRIGGER, TRUNCATE
- classroom_advisors: anon/authenticated มี SELECT
- sa_teacher_directory_22b: anon/authenticated ไม่มีสิทธิ์ตารางที่ตรวจแล้ว
- RPC sa_advisor_my_class_23a() และ ckw_parade_student_2569(text) เป็น SECURITY DEFINER และ authenticated เรียกได้. นิยามใน source SA-13 และ migration 090 ใช้ auth.uid() ตรวจบัญชีและ scope แต่ต้องตรวจนิยามที่ติดตั้งจริง. ฟังก์ชัน actor ของพาเหรดรุ่นเดิมมี fallback สำหรับชื่อบัญชีอักษรอังกฤษ จึงต้องทบทวนก่อนถือว่าปลอดภัยครบ.
- ตรวจ source ZIP เดิมซ้อน Patch ถึง SA-38B.2A: การอ้างชื่อทะเบียนในเส้นทางอ่านข้อมูลหลักที่ตรวจพบอยู่ใน Server API; AdminOverview มีเพียง comment และเรียก loadAdminStudentMaster. การค้นหาข้อความไม่ครอบคลุม dynamic references หรือ source ที่เปลี่ยนบนเครื่อง/Production.

## ข้อจำกัด
01 เป็นการสำรวจ candidate ด้วย regex และ dependency ของ PostgreSQL ไม่ใช่ call graph ที่สมบูรณ์. ส่งนิยามเฉพาะ RPC ที่รู้จัก 3 ตัว ไม่อ่านข้อมูลครู/นักเรียนรายบุคคล. 02 ทดสอบถอน table/column grants ของ PUBLIC, anon, authenticated แบบ RESTRICT; ตรวจ effective grants, ACL อื่น, service_role, RLS flags, และ hash/ACL/execute ของ public routines. ไม่แก้ข้อมูลรายบุคคล ไม่แก้ RPC ไม่เปิด RLS. ผล PASS ไม่ใช่หลักฐานว่า RPC ทำงานจริงหรือไม่มีช่องทางทางอ้อม. ไม่ได้รัน PostgreSQL จริงใน environment ที่สร้างไฟล์; ตรวจโครงสร้างและ zip เท่านั้น.

ก่อน Apply จริงต้องตรวจผล 01/02, ยืนยัน deployment SA-38B.2A หรือใหม่กว่าบน Vercel, ทดสอบ login ด้วย admin/teacher/student จริง, ทดสอบ my-class และ parade ตามสิทธิ์, รวมถึงตรวจทางเข้าผ่าน RPC/View และสำรอง ACL. Production กับ localhost ใช้ฐานร่วมกัน. ไม่แตะข้อมูล 56 คนที่รอสำรวจ บัญชี admin จริง หรือระบบกีฬากลุ่ม.
