# v33.57.16.4.1 — ExcelJS conditional formatting build hotfix

ใช้ต่อจาก v33.57.16.4 โดยคัดลอก src วางทับโปรเจกต์เดิม
แก้เฉพาะ athletics-bulk-template.ts: เพิ่ม priority 1–4 ให้ expression rules ทั้งสี่ในแต่ละชีต (TS2322)
ไม่เปลี่ยนสูตร สี เงื่อนไข โครงสร้าง Excel หรือตัวอ่านไฟล์ ไม่ต้องรัน SQL หรือ npm install เพิ่ม

ทดสอบจากโฟลเดอร์โปรเจกต์:

```bash
node tests/check-v33.57.16.4.cjs
npm run build
```

ทดสอบดาวน์โหลด Excel ใหม่และเลือก 1/2 เพื่อตรวจสี รวมถึงผลตรวจท้ายตาราง
การตรวจที่เครื่องจัดทำ: เปรียบเทียบไฟล์กับต้นฉบับ, ตรวจ priority ครบ 4 ค่า, ชุดทดสอบ static/parser เดิม; ไม่ได้ทดสอบ Full Build หรือ ExcelJS จริง
