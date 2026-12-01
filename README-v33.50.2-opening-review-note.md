# v33.50.2 / SQL 078 — แก้ Error ตรวจรับเอกสารพิธีเปิด

## อาการ
หน้า `/group-sports/opening/manage` เมื่อกด **รับรอง** เอกสาร Word ที่โรงเรียนส่งแล้ว
ขึ้น `null value in column "review_note" of relation "sports_school_submissions" violates not-null constraint`.

## สาเหตุที่ยืนยันจาก SQL 072
`public.sports_opening_review(...)` เดิมกำหนด `review_note = NULL` เมื่อสถานะเป็น `accepted`
แต่ตารางจริงบังคับ `review_note NOT NULL`.

## สิ่งที่แก้
แก้เพียงคำสั่งอัปเดต `sports_school_submissions.review_note` ใน RPC `sports_opening_review` ให้:
- **รับรอง:** เก็บ `review_note = ''` แทน `NULL`
- **ส่งคืน:** บังคับระบุเหตุผลจริง แล้วบันทึกเหตุผลนั้น
- ตรวจสิทธิ์, เช็ก revision, audit, คงรูปแบบเดิม
- ไม่แก้ schema, ไม่อัปเดตเรคอร์ดเก่า, ไม่ลบไฟล์ Word, ไม่แตะคะแนนหรือทะเบียนนักกีฬา

## การติดตั้ง (แนะนำทดสอบ staging ก่อน)
1. สำรองฐานข้อมูลหรือยืนยันว่ามีวิธีคืนค่าก่อนรัน SQL ใน production.
2. Supabase > SQL Editor > เปิดไฟล์ `supabase/migrations/202612010078_sports_opening_review_note_not_null_fix.sql` ทั้งไฟล์ แล้วกด Run.
3. ผลสำเร็จควรขึ้น `SQL 078 READY: ...`.
4. รีเฟรชหน้า `/group-sports/opening/manage`; ตรวจรับไฟล์ทดสอบที่ได้รับอนุญาตจริง **1 โรงเรียน**.
5. ตรวจสถานะ `รับรองแล้ว` และการดาวน์โหลดไฟล์ Word, แล้วทดสอบ `ส่งคืนแก้ไข` พร้อมเหตุผลใน staging.

**ข้อควรระวัง:** หากขึ้น `STOP:` อย่าลบ guard หรือฝืนรัน แจ้งข้อความพร้อมผลตรวจโครงสร้างก่อน.
หากยังขึ้น Error เดิมตอน *อัปโหลดเอกสารจากบัญชีโรงเรียน* ไม่ใช่ตอน *รับรองเอกสาร* ต้องตรวจ RPC การส่งเอกสารคนละจุด ไม่ควรเปลี่ยน `NOT NULL` โดยไม่ตรวจ.

## ขอบเขต
เป็น **SQL-only hotfix** ไม่ต้องวางไฟล์ TSX, ไม่ต้องรัน npm build; การรัน SQL สำเร็จไม่ได้ยืนยันว่าทดสอบหน้าจอจริงผ่าน.
