# SA-38B.2C.1–C.2 — Staged Registry Access Protection
ต่อจาก SA-38B.2B (Rollback เดิมผ่าน 4 ตาราง / 24 effective table grants) และ SA-38B.3A. ไม่เปลี่ยนแปลงข้อมูลหรือโค้ดกีฬา ไม่เปิด RLS ไม่ลบบัญชี ไม่แก้ RPC.

## ก่อนติดตั้ง
สำรองฐานข้อมูล และตรวจ Vercel Production ว่าใช้ SA-38B.2A หรือใหม่กว่า (รวม Patch ล่าสุดที่ Build ผ่าน). ทดสอบการเข้าระบบ admin, ทะเบียนนักเรียน/ครู, ครูจริงในหน้าชุมนุม/เครื่องแบบ/ห้องเรียน และระบบกีฬากลุ่มด้วยบัญชีโรงเรียน. ไม่ถือว่าหน้าสาธารณะเพียงอย่างเดียวเป็นการทดสอบครบ. ผู้ใช้ยืนยันว่ามีสำเนารายชื่อพาเหรดแล้ว จึงไม่ต้องรอสำรวจรายชื่อใหม่ แต่ยังมีความเสี่ยงต่อฟังก์ชันที่เรียกทะเบียนเดิม. อย่า deploy Patch ที่ยังไม่ผ่าน Build. 

## ขั้น 1: ถอนสิทธิ์เขียน
1. รัน 01 ทั้งไฟล์, Export CSV เก็บ `restore_sql` และ `acl_fingerprint` (ต้อง target_tables=4 และ supported_grant_structure=true).
2. รัน 02 ทั้งไฟล์ในช่วงผู้ใช้น้อย. ต้อง PASS_SA38B2C1_REGISTRY_WRITE_ROLLBACK, remaining_client_write_grants=0, client_read_and_references_unchanged=true, service_grants_unchanged=true, public_routines_unchanged=true, rollback_only=true. ยังไม่ปิดจริง.
3. เมื่อยืนยัน Production พร้อมและสำรองแล้วเท่านั้น เปิด 03 แก้ production_ready เป็น true และแทน PASTE_FINGERPRINT_FROM_STEP_01 ด้วย fingerprint ล่าสุดจาก 01 (ไม่ต้องใส่รหัสผ่าน). รันทั้งไฟล์. ต้อง READY_SA38B2C1_REGISTRY_WRITE_PROTECTED, remaining_client_write_grants=0, rollback_only=false. Transaction มี lock timeout 3 วินาที และตรวจ ACL ก่อน/หลัง. ถ้า error ให้หยุดและ ROLLBACK หาก session ยังอยู่ใน transaction.
4. รัน 04 ต้อง PASS_SA38B2C1_WRITE_POSTCHECK_READONLY. ทดสอบ admin CRUD ที่ปลอดภัย/การเข้าถึงของครู/ระบบลงทะเบียนนักกีฬาด้วยบัญชีจริง โดยไม่สร้างรายการทดลองในข้อมูลการแข่งขันที่เสร็จสิ้นแล้ว. ยังอ่านทะเบียนจาก Client ได้ตามเดิม.

## ขั้น 2: ถอนสิทธิ์อ่านและสิทธิ์ตรงที่เหลือ
5. เมื่อขั้น 1 ผ่านครบ รัน 05 และ Export CSV ใหม่ (ACL เปลี่ยนแล้ว ห้ามใช้ fingerprint เก่าจาก 01).
6. เมื่อยืนยัน Production พร้อมรองรับการถอนสิทธิ์อ่านด้วย ให้แก้ production_ready เป็น true และแทน PASTE_FINGERPRINT_FROM_STEP_01 ด้วย fingerprint จาก 05 ในไฟล์ 06. รันทั้งไฟล์. คาด READY_SA38B2C_REGISTRY_ACCESS_PROTECTED และ remaining_client_table_column_grants=0.
7. รัน 07 ต้อง PASS_SA38B2C_POSTCHECK_READONLY; ทดสอบบัญชีจริงอีกครั้ง. ตรวจการเข้าถึงผ่าน RPC และ RLS แยกใน SA-38 ต่อไป.

## การคืนสิทธิ์ฉุกเฉิน
เก็บ CSV ของ 01 และ 05 แยกกัน. restore_sql จาก 05 คืนสถานะก่อนขั้น 2 (ยังปิดเขียน); จาก 01 คืนสถานะก่อนทั้งสองขั้น (เปิดช่องโหว่เดิมด้วย). ใช้เฉพาะเมื่อจำเป็น หลังตรวจว่าไม่มีการแก้ ACL อื่นระหว่างนั้น. ไม่รัน restore_sql เพื่อทดสอบทั่วไป. 

## ขอบเขตและข้อจำกัด
4 ตาราง: public.student_database, public.teachers, public.classroom_advisors, public.sa_teacher_directory_22b. ขั้นแรกถอน INSERT UPDATE DELETE TRUNCATE TRIGGER รวมสิทธิ์ระดับคอลัมน์ INSERT/UPDATE; รักษา SELECT/REFERENCES; ขั้นสองถอนสิทธิ์ตรงที่เหลือ. ไม่เปลี่ยน sports_* หรือ profiles หรือข้อมูลสังกัด 56 คน. ไม่รับรองว่าทุก RPC ปลอดภัยหรือทำงานหลังถอนสิทธิ์จนทดสอบจริง. SQL ขั้น 1 ดัดแปลงจาก SQL เดิมที่ทดสอบผ่าน; ตรวจเชิงสถิติเบื้องต้นเท่านั้น ยังไม่ได้รัน PostgreSQL จริง. ขั้น 2 ใช้ SQL Apply/Postcheck เดิมไม่เปลี่ยน. ไม่ต้องวาง src หรือ npm install สำหรับชุด SQL นี้.
