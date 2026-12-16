# SA-38B.1.1 — Secure Profile API / legacy write freeze

Prerequisite: SA-37.1/37.2 and SA-38B.1 rollback test. This patch is code only, no SQL Apply.

## ติดตั้ง
1. หยุด dev server (Ctrl+C) และสำรองไฟล์ที่แก้ด้วย Git
2. วาง src และ tests ทับโปรเจกต์เดิม
3. node tests/sa38b11-profile-api-test.cjs
4. npm run build
5. npm run dev

## ทดสอบจริง
- /admin ด้วยบัญชีแอดมินที่อยู่ใน STUDENT_ADMIN_EMAILS และ profile.role=admin: เปิดได้ตามเดิม
- /admin/uniform และ /admin/clubs: ทะเบียนเดิมแสดงได้
- /admin/volunteer-reports: อ่านรายงานได้เฉพาะแอดมินที่ผ่าน API; ปุ่ม ผ/มผ รายบุคคล/กลุ่ม/ทั้งห้อง ถูกปิดชั่วคราว
- /teacher/volunteer: เปิดบัญชีครูที่ปรึกษาจริง ตรวจรายชื่อเดิมได้ ยังไม่เปิดบันทึก
- /teacher/club: ทดสอบครู E-Sports และครูใหม่ (ยังรอเปิดใช้งาน); ไม่มีการสร้าง Profile ใหม่
- /group-sports: smoke test เมนูและบัญชีกรรมการเดิม (ไม่ได้แก้ไฟล์กีฬากลุ่ม)
- /api/profile/me เปิดโดยไม่มี Authorization header ต้องได้ 401; ห้ามส่ง Token หรือ secret มาทางแชท

## ขอบเขต
GET /api/profile/me ตรวจ access token ผ่าน Supabase auth.getUser, ตรวจอีเมลโรงเรียนและ verified Google identity, อ่าน profile ของ user.id ที่ได้จาก auth เท่านั้น; แอดมินต้องตรงกับ STUDENT_ADMIN_EMAILS; response เฉพาะ id/full_name/role, private/no-store. ไม่มี API เขียนหรือสร้างบัญชีในรอบนี้. Hook useUserRole ใช้ API นี้แทนการอ่าน profiles โดยตรง และ reset เมื่อเปลี่ยน session. ใช้ env เดิมที่ API SA-36 ใช้.

ลบคำสั่งเขียน profiles ในหน้า teacher/volunteer, admin/volunteer-reports, AdminHeader (component เดิมที่ไม่พบผู้เรียกใน snapshot). ปิดการประเมิน/เลื่อนชั้นปี legacy ที่ไม่ปลอดภัย; ไม่สร้าง profile นักเรียนที่ไม่ได้ผูกบัญชีจริง และไม่เปลี่ยน student identity bridge SA-21. การสร้างบัญชีครูใหม่คงเป็น Preview ตาม SA-35.2; ยังไม่เปิด flag หรือ SQL provisioning.

การอ่านรายงานเดิมยังใช้ client queries หลังตรวจ UI; UI guard ไม่ใช่ RLS. หน้าอื่นและ RPC เดิมยังต้องย้ายและทดสอบ. การตรวจ literal .from('profiles').insert/update/upsert/delete ใน src ที่ overlay แล้วไม่พบ แต่ไม่ได้รับรอง dynamic queries, RPC, triggers, deployment เก่าหรือ external integrations. ยังไม่ได้ปิด grants จริง จึงยังไม่ถือว่าช่องโหว่ปิดแล้ว. ห้าม Deploy หรือรัน Apply จนตรวจ compatibility และทางอ้อมก่อน. หาก build ผ่านและ smoke tests ผ่าน ให้ทบทวน RPC/trigger และวางแผน deploy/cutover พร้อม revoke grants ใน maintenance window; ไม่แก้สิทธิ์กีฬาโดยพลการ.

ผลทดสอบใน container: mock API, syntax transpile 5 files, SA31, SA35.2, SA37.1 ผ่าน. ไม่ได้ full build (ไม่มี dependencies โปรเจกต์จริง) และไม่ได้เข้าฐานข้อมูลจริง. ไม่มี SQL หรือการเปลี่ยนข้อมูลนักเรียน 56 คน.
