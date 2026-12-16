# SA-38B.1.2 — Profile RPC / indirect write-path audit

1. เปิด Supabase SQL Editor ของ student-activity-app
2. รัน SA-38B.1.2-profile-rpc-audit-readonly.sql ทั้งไฟล์ แล้ว Export CSV ผลลัพธ์ทั้งหมด
3. ตรวจดูข้อมูลนิยาม SQL ในแถว 04_REVIEW_DEFINITION และนิยาม view/trigger/rule ว่าไม่มี secret, access token หรือรหัสผ่านฝังอยู่ หากมีให้ปิดทับเฉพาะความลับก่อนส่งผลกลับมาตรวจ
4. ผล READY_SA38B12_PROFILE_RPC_AUDIT_READONLY หมายถึงรายงานสร้างสำเร็จเท่านั้น ไม่ได้หมายความว่าไม่มีช่องโหว่

ไม่ต้องวาง src ไม่ต้อง build ไม่ต้องรัน SQL apply ไม่ต้อง deploy และไม่ต้องแก้ข้อมูลนักเรียนที่รอสำรวจ 56 คน

## เหตุผลและขอบเขต
รายงาน SA-38A CSV (12) ระบุ profiles ยังไม่เปิด RLS และมี INSERT/UPDATE/TRIGGER สำหรับ anon/authenticated; SA-38B.1 rollback ผ่านแล้ว แต่ไม่ได้ revoke จริง. จากรายงานเดิมมี RPC ที่อ้าง profiles 5 รายการ รวม sports_is_admin() และ ckw_parade_actor_2569(). Source migration 090 แสดง ckw_parade_actor_2569 อ่าน profiles.role เพื่อระบุสิทธิ์. ไม่ revoke EXECUTE ฟังก์ชันกีฬาแบบเหมารวม. SA-38B.1.1 บน localhost แสดงผลได้ แต่ production อาจยังใช้ code เก่า.

รายงานใหม่ตรวจ effective grants ของ profiles, policies, functions/procedures, นิยามเฉพาะกลุ่มเกี่ยวข้องและผู้เรียกที่พบเบื้องต้น, views ที่พึ่ง profiles, rules, triggers รวม auth.users และ foreign keys. ไม่อ่านข้อมูลแถวบุคคลหรือเรียก RPC จริง. การค้นข้อความและ pg_depend ไม่รับประกันว่าจะพบ dynamic SQL หรือ wrapper ทุกชั้น; callable หมายถึง USAGE+EXECUTE ที่ระดับ PostgreSQL ไม่ใช่ยืนยันว่า PostgREST เปิด schema นั้นหรือเรียกสำเร็จ. ค่า dml/dynamic hints อาจพบคำใน comment หรือคำประกาศ privilege. ตรวจ source และ deployment จริงก่อนตัดสินใจ.

## ก่อนปิดสิทธิ์จริง (ขั้นถัดไปหลังตรวจ CSV)
- จำแนก routine ที่อ่าน profiles กับ routine ที่เขียน หรือเปิดทางเขียนทางอ้อม; ตรวจ trigger/rule และ callable wrapper ที่เกี่ยวข้อง และทำ patch เฉพาะที่จำเป็น
- ตรวจทั้ง production และ localhost รวม external integrations; ยืนยันบัญชีครู/นักเรียนและเมนูกีฬากลุ่มที่ต้อง login ไม่ใช่แค่หน้าสาธารณะ; ทดสอบ API ปฏิเสธ Token ไม่ถูกต้อง
- สำรองฐานข้อมูลและ ACL; ประสาน cutover ให้โค้ดที่ไม่พึ่งการเขียน profiles จาก client อยู่ใน production ก่อน revoke จริง. ต้องมีชุด rollback เฉพาะ grant เดิมและทดสอบบทบาท
- ยังไม่เปิด provisioning SA-35.2; ยังไม่เปลี่ยน profiles.role, RLS, RPC หรือข้อมูลจริง

ตรวจไฟล์แบบ static: แบ่งคำสั่งได้ 4 คำสั่ง (BEGIN READ ONLY, SET LOCAL, SELECT CTE, COMMIT) และตรวจ ZIP. ไม่มี PostgreSQL server ใน container จึงยังไม่ได้ validate SQL กับฐานจริงหรือทดสอบ RPC. ไม่รวมไฟล์ Apply เพื่อไม่ให้ปิดสิทธิ์ก่อนตรวจผลและ cutover.
