# SA-38B.3A — Activity Security API (read-path migration)

ฐาน: student-activity-app-SA-Phase2.4A-Hotfix1.zip + Patch SA ต่อเนื่องถึง SA-38B.2A. SA-38B.2C Apply พักไว้ตามข้อตกลง ไม่ต้องรัน SQL ใด ๆ ในรอบนี้.

## เปลี่ยนแปลง
- AdminOverview ดึงเฉพาะรหัสสมาชิกจาก GET /api/admin/activity-membership?year=2569 ผ่าน Bearer token; Server ตรวจ Supabase Auth, Google identity, verified school email, STUDENT_ADMIN_EMAILS และ profiles.role=admin ก่อน query ด้วย service role; ไม่มี POST หรือ client fallback. ดึงทีละ 500 แถว เรียง id และตัดรหัสซ้ำ; ชุมนุมกรองปี เครื่องแบบนับสะสมตามหน้าเดิม ใช้คอลัมน์หลัก student_id / student_id_card ไม่ดึงข้อมูลทั้งแถว. ตรวจยอดจริงกับ Dashboard เดิมหลังติดตั้ง.
- Uniform preview อ่าน profile / ทะเบียน / ประวัติผ่าน service role หลังตรวจ scope; ไม่ขยายสิทธิ์กลุ่ม/กอง/หมู่. ปฏิเสธบัญชีที่มี role อื่นนอกเหนือจาก teacher/admin, ตรวจคู่ทะเบียนครูแบบไม่กำกวม. ครูที่ไม่มี profile แต่ผ่าน directory และได้รับมอบหมายจริงยังคงเข้าถึง preview เครื่องแบบตามเงื่อนไข SA-31 เดิม (ต่างจากชุมนุม SA-35.2 ที่ยังรอเปิดบัญชี). ไม่เปิดบันทึกผลจริงหรือแก้ประวัติเดิม. ประวัติเครื่องแบบเดิมยังไม่แยกปีและไม่ใช่ผลประเมินปัจจุบัน.
- พักหน้าจัดสังกัดเครื่องแบบด้วยตนเองของนักเรียน, ค้นผลสาธารณะด้วยรหัสนักเรียน, สรุปผลนักเรียนเก่า, หน้านำเข้า CSV เครื่องแบบและชุมนุมเดิม (รวมถึงการล้างข้อมูลเก่า), AdminImports เดิม. คง URL เดิม พร้อมข้อความอธิบายและลิงก์กลับไปหน้าใช้งานปัจจุบัน; ไม่ลบข้อมูลหรือเปลี่ยนสิทธิ์ฐานข้อมูล. หน้าครู dashboard รุ่นทดลองแนะนำให้ใช้ /teacher/uniform. เมนู CRUD ทะเบียนชุมนุม/เครื่องแบบล่าสุดไม่ได้แก้ไข. การนำเข้า CSV แบบปลอดภัยและผลประเมินนักเรียนจะพัฒนาภายหลัง.
- ยังไม่ได้ย้ายการอ่าน system_settings และ volunteer_records จาก AdminOverview, ไม่แก้ legacy activities/enrollments และ RPC อื่น; สิทธิ์ตรงฐานข้อมูลยังเปิดตามเดิม จึงไม่ใช่การปิดช่องโหว่ DB จริง. ไม่แก้ไฟล์กีฬากลุ่มหรือ auth callback; ไม่ deploy ในรอบนี้.

## ติดตั้ง (Windows CMD)
1. หยุด dev server Ctrl+C, สำรองไฟล์ใน Git ก่อนวางทับ src และ tests.
2. `node tests/sa38b3a-activity-security-test.cjs`
3. `node tests/sa31-uniform-preview-test.cjs`
4. `npm run build` แล้ว `npm run dev`.
5. ทดสอบ /admin ปี 2569 (ยอดเทียบกับเดิม), /admin/clubs, /admin/uniform, /teacher/club, /teacher/uniform ด้วย admin และครูจริง. ทดสอบ /api/admin/activity-membership?year=2569 โดยไม่ส่ง Bearer token ต้อง 401 (เปิด URL ตรงในเบราว์เซอร์ไม่ใช่การทดสอบสิทธิ์ admin). /student/uniform, /public, /admin/uniform-import, /teacher/club/import ต้องแสดงข้อความพักงาน ไม่มีปุ่มเขียนจริง. /group-sports เปิดตามเดิม.
6. หาก Build หรือข้อมูลผิด หยุดและคืนไฟล์จาก Git ที่สำรองก่อนวางทับ; ไม่มี SQL ให้ย้อนกลับ.

## ผลทดสอบในเครื่องจัดทำ
PASS_SA38B3A_ACTIVITY_SECURITY_MOCK (รวม TypeScript transpile syntax, no-token/invalid-token, wrong email/role, missing verification, 1201 keys, year filter, cumulative uniform, no-cache, error handling)
PASS_SA31_UNIFORM_PREVIEW_MOCK (ปรับ mock ให้ต้องใช้ service role, ตรวจบัญชี student, directory ซ้ำ, ครูไม่มี profile ตาม SA-31 เดิม, ปิด assignment, ไม่เข้าถึงนอก scope)
PASS_SA38B2_REGISTRY_API_MOCK
PASS_SA35_CLUB_ACCESS_MOCK
PASS_SA35_2_TEACHER_ONBOARDING_MOCK
PASS_SA38B11_PROFILE_API_MOCK
ยังไม่ได้ Full Build / live DB / Production. ไม่ต้องแก้ .env.local, ไม่ต้อง npm install หาก dependency เดิมครบ, ไม่ต้องรัน SQL.

ขั้นถัดไป SA-38B.3B: audit RPC/สิทธิ์ตารางกิจกรรม ตรวจเส้นทาง legacy ที่เหลือ และเตรียม Rollback ก่อนปิดสิทธิ์จริง โดยต้องตรวจ production ทั้งสองระบบก่อน cutover.
