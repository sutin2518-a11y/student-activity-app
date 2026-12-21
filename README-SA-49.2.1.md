# SA-49.2.1 — Fix TypeScript Build Error (volunteer semester evaluation)

แพตช์แก้ข้อผิดพลาด `TS2352` ใน `src/app/api/teacher/volunteer-evaluation/route.ts` บรรทัด 27

ต้นเหตุ: ชื่อ table/column ที่เป็น string ทำให้ Supabase TypeScript inference มอง `data` เป็น `GenericStringError[]` และไม่อนุญาตแปลงเป็น `Row[]` ตรง ๆ

แก้ไข: รับรายการเป็น `unknown[]` จากนั้นตรวจแต่ละรายการเป็น object ที่ไม่ใช่ array ก่อนจัดเก็บเป็น `Row` จึงรักษาการตรวจข้อมูล runtime เพิ่มเติมด้วย

## ขั้นตอนติดตั้ง

นำ `install-SA-49.2.1.cjs` ไปวางข้าง `package.json` ใน `D:\ระบบ\student-activity-app` แล้วรันใน CMD:

```cmd
node install-SA-49.2.1.cjs --check
node install-SA-49.2.1.cjs --apply
node install-SA-49.2.1.cjs --verify
node install-SA-49.2.1.cjs --test
npm run build
```

ถ้า `--check` ขึ้น `STOP` อย่าดำเนินการต่อ ระบบจะไม่เขียนทับไฟล์ที่เปลี่ยนรูปแบบจาก SA-49.2 เดิม

**ไม่ต้องรัน SQL ซ้ำ** ถ้า SA-49.2 SQL ทำสำเร็จแล้ว; แต่ถ้ายังไม่ได้รัน SQL ของ SA-49.2 ต้องติดตั้ง SQL เดิมก่อนใช้งานจริง

ถ้าต้องการย้อนกลับ `node install-SA-49.2.1.cjs --rollback` โดยระบบเก็บสำเนาเดิมนอกโปรเจกต์ (`LOCALAPPDATA/CKW-SA-backups/SA-49.2.1`) และปฏิเสธการย้อนกลับถ้ามีการแก้โค้ดหลังติดตั้ง

### ขอบเขต
แก้เฉพาะ TypeScript API 1 ไฟล์ ไม่เปลี่ยน SQL สิทธิ์ครู รายชื่อ ผลประเมิน หรือการบันทึก
ทดสอบ syntax, static invariants และวงจรติดตั้ง/verify/test/rollback บนสำเนาโค้ด; `npm run build` ต้องรันบนเครื่องโรงเรียนเพื่อยืนยันทั้งโครงการ
