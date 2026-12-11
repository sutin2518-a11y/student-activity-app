Patch v33.59.4L.4.1 — Certificate Build Compatibility Fix
สำหรับเครื่องที่วาง Patch L.4 แล้วพบ Export isCurrentFixedFields doesn't exist

รวมไฟล์หน้าทะเบียนเลขจาก L.4 (ไม่ย้อนกลับไปรุ่นเดิม) และไฟล์แม่แบบที่ตรงกันจาก L.3/L.3.1 รวม 6 ไฟล์ใน src และ public
- ไม่เปลี่ยน SQL 42/43 ไม่จัดสรรเลข ไม่แก้ฐานข้อมูล
- ไม่เปลี่ยนวิธีจัดกลุ่มเลขตามกีฬา เริ่ม 8261 และรันต่อท้ายทะเบียนกลาง
- ใช้แม่แบบจริงและตัวอักษรรุ่น L.3.1 ตามเดิม

ติดตั้ง: แตก ZIP วาง src และ public ทับที่รากโปรเจกต์ student-activity-app แล้ว npm run build
หาก SQL 43 สำเร็จแล้วไม่ต้องรันซ้ำ หากยังไม่ได้ติดตั้งให้ทำตามขั้นตอน SQL 42/43 เดิมก่อนเปิดจัดสรรเลขจริง
Build ผ่านแล้วจึง Commit / Push / Deploy
Summary: v33.59.4L.4.1 - Certificate Build Compatibility Fix

ตรวจสอบแล้ว: TypeScript strict type check เฉพาะ helper 2 ไฟล์และ certificates.ts จากโปรเจกต์ต้นฉบับ, transpile 4 ไฟล์ TS/TSX, ตรวจ named imports ระหว่างไฟล์ใน Patch
ยังไม่ได้ Build Next.js ทั้งโปรเจกต์หรือทดสอบ Production
