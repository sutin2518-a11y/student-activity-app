# SA-38B.2A — Secure Student & Teacher Registry API

ใช้กับ student-activity-app หลัง SA-38B.1.1 และ SA-38B.1.4. ใช้ snapshot เดิม + patch ต่อเนื่อง; ไม่ต้องส่ง ZIP โปรเจกต์ใหม่

## ติดตั้ง
1. หยุด dev server, สำรอง/commit งานในเครื่องก่อน, แตก ZIP และวาง `src` กับ `tests` ทับโปรเจกต์เดิม
2. `node tests/sa38b2-registry-api-test.cjs`
3. `node tests/sa31-uniform-preview-test.cjs`
4. `npm run build` แล้ว `npm run dev`
5. บัญชีแอดมินจริง: ทดสอบ /admin, /admin/students, /admin/teachers, /admin/volunteer-reports, /admin/uniform, /admin/clubs. ดูยอดนักเรียนและการค้นหา/กรองข้อมูล โดยไม่ต้องสร้างหรือลบข้อมูลจริงเพื่อทดสอบ
6. ทดสอบบัญชีครูที่ได้รับมอบหมายที่ /teacher/club, /teacher/uniform, /teacher/my-class; ยืนยันว่าครูไม่สามารถเปิด /admin หรือ API ทะเบียนทั้งหมด. บัญชีไม่มีสิทธิ์และไม่ได้ login ต้องถูกปฏิเสธจาก API (403/401); ทดสอบด้วยบัญชีของโรงเรียนเท่านั้น
7. ทดสอบ /group-sports และส่วนที่เกี่ยวกับขบวนพาเหรดบนระบบที่ได้รับอนุญาต
8. SQL `sql act/SA-38B.2-registry-cutover-audit-readonly.sql` เป็นทางเลือกสำหรับเตรียมขั้นถัดไป: รันแล้ว Export CSV ทั้งชุด ไม่แก้ฐานข้อมูล

## สิ่งที่เปลี่ยน
- API /api/admin/students และ /api/admin/teachers: ตรวจ Auth token, บัญชี Google โรงเรียนที่ยืนยันแล้ว, STUDENT_ADMIN_EMAILS และ profiles.role=admin จาก Server ก่อนอ่าน/เขียน. Service key อยู่ฝั่ง Server. Cache-Control no-store/private, Vary Authorization. ไม่แก้สัญญา CRUD/RPC เดิม
- หน้า admin dashboard และ volunteer report ดึงทะเบียนนักเรียนจาก API เดิม (mode=master, keyset paging) และใช้เฉพาะ is_active=true; แจ้งข้อผิดพลาดแทนการแสดงยอด 0 เมื่อ master load ไม่สำเร็จ
- Admin dashboard จำกัด admin เท่านั้น. การนำเข้าครูแบบเก่าจาก AdminImports เปลี่ยนเป็นลิงก์ไปทะเบียนครูกลาง (มี CSV/CRUD อยู่แล้ว)
- Uniform preview ใช้ service client อ่าน student_database เฉพาะรหัสจากสังกัดที่ตรวจสิทธิ์แล้ว; การตรวจสังกัดและประวัติยังคงเดิม. Club preview และ advisor RPC เดิมคงไว้
- ไม่เปลี่ยน Combobox เดิม, ไม่แตะกีฬา/ข้อมูลนักเรียนรอสำรวจ/บัญชีจริงหรือทดลอง

## ผลทดสอบ
รันสำเร็จใน snapshot ที่ซ้อน patch: SA38B2 mock (รวม pagination 1201 รายการ, denied auth, role, missing token, write denial, existing admin RPC); SA31 mock (assert service-only master read), SA31.2 static, SA35 mock, SA35.2 mock, SA36 mock, SA37.1 mock, SA38B1.1 mock. TypeScript transpile syntax 8 ไฟล์ผ่าน. ยังไม่ได้ Full Build, ตรวจ type ทั้งโปรเจกต์, ทดสอบ UI จริง, รัน SQL หรือเชื่อมต่อ Supabase จริง.

## ขอบเขตและความปลอดภัย
Patch นี้ **ยังไม่ปิด direct grants ของทะเบียน** และยังไม่เปิด RLS. การย้าย API เป็นการเตรียมพร้อมเท่านั้น. ไม่ควรถือว่าข้อมูลปลอดภัยครบจนกว่าจะตัดสิทธิ์ที่ฐานข้อมูลและตรวจสิทธิ์ทุกบทบาท. Dashboard ยังอ่าน uniform_activities, club_activities, volunteer_records และ system_settings ตามเดิม; volunteer report ยังอ่าน profiles และ volunteer_records แบบเดิม (พักเขียนตาม SA-38B.1.1). งานเหล่านี้จะย้ายในขั้นถัดไป. ไม่เปลี่ยน production public dashboard ที่ยังมีตัวเลขเดิม. หน้า dashboard ปรับนับนักเรียน active ซึ่งอาจต่างจากยอดที่เคยนับรวม inactive. รายงาน CSV SQL มีเฉพาะ metadata ไม่อ่านรายบุคคล; เป็นการสำรวจ candidate RPC/view โดย regex/pg_depend อาจตกหล่น dynamic SQL, nested calls, functions ใน schema อื่น. พบ dependency ใน SQL migration ของพาเหรด 089/090 และ SA-13 advisor RPC จึงต้องตรวจจากฐานจริงก่อน revoke. ไม่ต้องรัน Apply ใด ๆ ในรอบนี้. ไม่ Deploy หรือ revoke สิทธิ์โดยไม่ตรวจ Production และสำรองสิทธิ์.
