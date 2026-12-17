SA-39D — ประเมินผลชุมนุมรายบุคคล ผ/มผ (ปีการศึกษา 2569)
ฐาน: SA-39C Hotfix2 ซึ่งผู้ใช้ยืนยัน Build ผ่าน

ติดตั้ง:
1. สำรองฐานข้อมูลและโค้ด หยุด Dev Server
2. Supabase SQL Editor รัน sql act/00-SA-39D-evaluation-rollback-test.sql
   คาดหวัง PASS_SA39D_EVALUATION_ROLLBACK, evaluation_groups=0, audit_rows=0, rollback_only=true
3. เมื่อผ่าน รัน sql act/01-SA-39D-evaluation-apply.sql
   คาดหวัง READY_SA39D_EVALUATION, evaluation_groups=0, audit_rows=0, rollback_only=false
   หากติดตั้งแล้ว อย่ารันซ้ำ สคริปต์จะปฏิเสธโดยไม่ลบข้อมูลเดิม
4. นำ src และ tests ไปวางทับโปรเจกต์เดิม (SQL ไม่ต้องวางใน src)
5. node tests/sa39a-club-attendance-test.cjs
   ต้องพบ PASS_SA39D_EVALUATION_MOCK พร้อม PASS เดิม 6 รายการ
6. node tests/sa39-perf2-on-demand-test.cjs
   node tests/sa39c-prerender-date-test.cjs
   npm run build
   npm run dev
7. http://localhost:3000/teacher/club/evaluation
   ครู: เลือกภาคเรียนและช่วงวันที่หลักฐาน กดแสดงผล เลือกผลตามเกณฑ์โรงเรียนเอง
   ทดสอบบันทึกเฉพาะผลจริงที่มีสิทธิ์และได้รับอนุญาต (ไม่ใช้ข้อมูลสมมติใน production)
   เปิดใหม่ ตรวจผลและภาคเรียนแยกกัน ทดสอบบัญชีครูอื่น และแอดมินอ่านอย่างเดียว
   ทดสอบ /teacher/club, /teacher/club/summary, /admin/club-attendance ด้วย
8. เมื่อผ่าน Commit/Push ขึ้น Vercel และทดสอบด้วยบัญชีจริง

ขอบเขต: ตารางผลประเมินใหม่ sa39d_club_evaluations และ audit แยกจากผลเช็กชื่อ
RLS เปิดและไม่มีสิทธิ์ client โดยตรง ใช้ API เดิมตรวจบัญชีและการมอบหมายทุกคำขอ
ผลประเมิน PASS/FAIL/PENDING ต่อกลุ่มสมัคร ปี ภาคเรียน ไม่แปลงจำนวนครั้งเป็นชั่วโมง
ยังไม่มีปฏิทินภาคเรียนหรือเกณฑ์โรงเรียนที่ยืนยันแล้ว ผู้ใช้เลือกช่วงหลักฐานเอง
ช่วงหลักฐานในผลบันทึกคือช่วงที่เลือกครั้งล่าสุด ไม่ใช่วันเริ่ม/สิ้นสุดภาคเรียนอย่างเป็นทางการ
วันที่ไม่มีบันทึกไม่ถือว่าขาด ไม่มีผลอัตโนมัติ แอดมินอ่านอย่างเดียวในรุ่นนี้
ข้อมูลที่ทะเบียนขัดแย้งไม่รวมในการประเมิน ต้องตรวจทะเบียนก่อน ผลเก่านอกทะเบียนคงไว้
ไม่ส่งงานวิชาการ ไม่เปลี่ยนตารางผลเดิม ไม่แก้กีฬา ไม่ถอนสิทธิ์ตารางอื่น
ป้องกัน revision เก่าเขียนทับ และเก็บ snapshot ผู้บันทึก/เวลาใน audit ทุกการบันทึก

ตรวจสอบก่อนส่ง: ทดสอบ Mock รวม 9 ข้อความ PASS และ tsc strict ของ route ด้วย stubs ผ่าน
ยังไม่ได้รัน SQL บน PostgreSQL จริง หรือ Full Build ด้วย dependencies จริง ไม่รับรองก่อนทดสอบบนเครื่องโรงเรียน
