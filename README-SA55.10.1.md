# SA55.10.1 — แก้ Build TypeScript สำหรับ SA55.10

แพตช์นี้แก้เฉพาะ `src/app/api/rotc/route.ts` และไม่เปลี่ยนฐานข้อมูลหรือการประเมิน

## สาเหตุ
- แถว 245: `Map` ไม่ทราบชนิดของผล RPC `sa_rotc_term_progress` จึงมองค่าเป็น `{}` และไม่พบ `.year_passed` (TS2339)
- แถว 489, 491: `Map.get()` อาจคืนค่า `undefined` จึงต้องตรวจค่าให้ TypeScript มั่นใจ ก่อนอ่าน `.company` / `.training_year` (TS18048)

## ติดตั้ง
1. สำรองไฟล์ `src/app/api/rotc/route.ts` เดิม
2. แตกไฟล์ ZIP นี้และคัดลอก `src/app/api/rotc/route.ts` ทับไฟล์เดิมของ SA55.10
3. ใน CMD: `cd /d D:\ระบบ\student-activity-app`
4. รัน `npm run build`
5. ถ้า Build ผ่าน จึง `npm run start`

**ไม่ต้องรัน SQL เพิ่ม ไม่ต้องนำเข้า Excel ซ้ำ** การแก้ไขเป็นชนิดข้อมูลใน TypeScript เท่านั้น

### การตรวจสอบ
ตรวจสอบว่าสามตำแหน่งดังกล่าวมีชนิดข้อมูลระบุชัด และมีการป้องกัน `undefined`; ยังไม่ได้ยืนยัน Production Build เต็มระบบในเครื่องของโรงเรียน
