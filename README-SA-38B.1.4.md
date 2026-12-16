# SA-38B.1.4 — Profile Write Protection

ใช้เฉพาะ SQL ไม่ต้องวาง src ไม่เปลี่ยน RLS หรือฟังก์ชันกีฬากลุ่ม ไม่ลบ Profile/Auth/ทะเบียนนักเรียน รวมทั้ง 5 บัญชีทดลอง (แยกงานล้างข้อมูลภายหลัง เพราะมี FK จิตอาสาและห้องเรียน)

## ขั้นตอน
1. สำรองฐานข้อมูลตามนโยบายโรงเรียน รัน 01 ใน Supabase SQL Editor ด้วย postgres เจ้าของตาราง บันทึก CSV/ข้อความ restore_sql ไว้ส่วนตัว ห้ามรัน restore_sql ตอนนี้ ถ้า supported_grant_structure=false หรือจำนวน grants=0 ให้หยุด
2. รัน 02 ทั้งไฟล์ ผล PASS_SA38B14_PROFILE_WRITE_ROLLBACK, remaining_client_write_grants=0, read_and_service_unchanged=true, profile_rows_unchanged=true, sports_function_unchanged=true, rollback_only=true. เก็บ restore_sql ด้วยและเทียบกับ 01 หากไม่ตรงให้หยุด ตรวจใหม่. ห้ามเปลี่ยน ROLLBACK เป็น COMMIT.
3. ก่อน Apply: ยืนยันว่า Production (Vercel) ใช้ SA-38B.1.1 หรือใหม่กว่า, environment ที่จำเป็นมีอยู่ (ไม่ส่ง secret), ทดสอบแอดมินจริงและบัญชีครู/นักเรียนที่ใช้ได้, หน้ารายงานจิตอาสา (การเขียนเดิมถูกพัก), และหน้ากีฬา/บัญชีกรรมการ/เกียรติบัตรแบบอ่านข้อมูล ไม่สร้างผลแข่งทดสอบในระบบจริง. ตรวจว่าการเชื่อมต่ออื่นไม่ได้เขียน profiles โดยตรง. จัดช่วงบำรุงรักษา. หาก Production ยังไม่พร้อม ห้าม Apply; ช่องโหว่ยังคงอยู่ ควรจำกัดการเข้าถึงและเร่งแก้โดยผู้ดูแล ไม่ถือว่าระบบปลอดภัย.
4. เมื่อผ่านข้อ 3 และตรวจผล 01–02 แล้วเท่านั้น เปิด 03 และแก้ production_ready CONSTANT boolean := false เป็น true เพื่อยืนยันความพร้อมด้วยตนเอง. รันทั้งไฟล์ (อย่าเลือกบางส่วน). ผล READY_SA38B14_PROFILE_WRITE_PROTECTED. SQL ตรวจสิทธิ์และแถวทั้งหมดก่อน commit; หากมี error ให้หยุดและ ROLLBACK หาก session ยังอยู่ใน transaction.
5. รัน 04 ในแท็บใหม่ ตรวจ remaining_client_write_grants=0, service_role_all_required=true, sports_admin_function_exists=true; profiles_rls ยัง false ตามเดิม. ทดสอบ Production และ localhost ซ้ำ. จำนวน profile ตามฐานข้อมูล ณ เวลารัน (ล่าสุด 6/แอดมิน 1) ไม่บังคับให้ลบหรือสร้างเพิ่ม.

## การคืนสิทธิ์กรณีฉุกเฉิน
ใช้ restore_sql ที่ export จาก 01 และยืนยันตรงกับผล 03 เท่านั้น โดยผู้ดูแลใน maintenance window. ไม่ใช้ถ้าสิทธิ์มีการเปลี่ยนแปลงหลัง Apply โดยยังไม่ได้ตรวจทาน. การคืนสิทธิ์เปิดช่องโหว่เดิมกลับมา จึงควรแก้โค้ดก่อนและจำกัดการเข้าถึง; ไม่ใช่ขั้นตอนปกติ. ไม่มี GRANT ALL หรือการคืนสิทธิ์ DELETE/TRUNCATE หากเดิมไม่ได้มี. ไม่มีการลบข้อมูลใด ๆ ในชุดนี้.

## ขอบเขตและข้อจำกัด
REVOKE เฉพาะ direct table/column grants ที่ระบุจาก PUBLIC, anon, authenticated; RESTRICT ไม่ cascade. ตรวจ effective grants รวมสิทธิ์ที่สืบทอด; หากยังเขียนได้จะหยุดและย้อนธุรกรรม. ตรวจ direct ACL ที่ไม่เกี่ยวข้อง, สิทธิ์ SELECT/REFERENCES และ service_role แบบรายตาราง/คอลัมน์, ข้อมูล Profile และ RLS/นิยาม sports_is_admin() ไม่เปลี่ยน. ไม่ยืนยันว่าทุก RPC หรือ trigger ปลอดภัย ไม่ปิดสิทธิ์อ่าน Profile หรือเปิด RLS ในรอบนี้. ผลตรวจ Source/CSV เดิมไม่ใช่หลักฐานว่า production ผ่าน. ยังไม่ได้รัน PostgreSQL จริงใน container.
