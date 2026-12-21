# SA-49.4D-HOME v2 — ปรับตัวติดตั้งสำหรับ Git checkout ที่บ้าน

ฐานโปรเจกต์: SA-49.4C Commit c69c0a5 ของผู้ใช้

สาเหตุ: ตัวติดตั้งก่อนหน้าตรวจ SHA-256 แบบไบต์ต่อไบต์ จึงไม่รองรับการใช้ CRLF/LF คนละแบบในไฟล์ `.ts` และ `.tsx` ของ Windows/Git; ขณะที่การแตกชุดแพตช์เก่าไว้ใน `student-activity-app/patch` ทำให้ TypeScript ใน `npm run build` ตรวจไฟล์แพตช์ซ้ำ และรายงาน TS2307 จาก imports ที่ไม่ตรงกับตำแหน่งจริง

## ก่อนติดตั้ง — ป้องกัน TypeScript ตรวจไฟล์ใน `patch/`

ในโฟลเดอร์โปรเจกต์เปิดไฟล์ `tsconfig.json` ด้วย VS Code แก้ไขเฉพาะบรรทัด

```json
"exclude": ["node_modules"]
```

เป็น

```json
"exclude": ["node_modules", "patch/**"]
```

และ Save วิธีนี้ปลอดภัยกว่าลบหรือย้ายโฟลเดอร์ `patch/` เพราะบางไฟล์อาจอยู่ใน Git อยู่แล้ว การแก้ `tsconfig.json` ป้องกันไม่ให้ TypeScript นำไฟล์แพตช์เก่ามาตรวจใน Build อีก และสามารถ Commit `tsconfig.json` เพื่อให้ Vercel ใช้การตั้งค่านี้ด้วย

อย่าเลือก Commit `manifest.json`, โค้ดใน `patch/` ที่แยกมาทดสอบ หรือไฟล์ติดตั้งเก่า

## ติดตั้ง
1. แตกไฟล์ ZIP ชุดนี้ไว้ภายนอกโฟลเดอร์โปรเจกต์
2. คัดลอกเฉพาะ `install-SA-49.4D-HOME-v2.cjs` ไปที่ root ของโปรเจกต์
3. รันทีละคำสั่ง (ห้ามทำขั้นต่อไปถ้าขั้นก่อนหน้าล้มเหลว):

```cmd
node install-SA-49.4D-HOME-v2.cjs --check
node install-SA-49.4D-HOME-v2.cjs --apply
node install-SA-49.4D-HOME-v2.cjs --verify
node install-SA-49.4D-HOME-v2.cjs --test
npm run build
```

**ถ้า `--check` ขึ้น CHANGED_OR_UNKNOWN ให้หยุด** ตัวติดตั้งจะยอมรับเฉพาะโค้ดเดิมที่ตรงกับ ZIP SA-49.4C-home โดยอนุญาตความแตกต่างเฉพาะ CRLF/LF และไม่ใช้ force

## หลัง Build ผ่าน
Commit เฉพาะไฟล์ src/ ที่เปลี่ยนจากการติดตั้ง (10 ไฟล์) และ `tsconfig.json` ที่เพิ่มการยกเว้น `patch/**` ไม่รวม manifest.json, patch/, install...cjs หรือไฟล์ชั่วคราวอื่น ๆ ถ้ามี จากนั้น Push และตรวจ Vercel Ready

## ทดสอบและย้อนกลับ
Rollback (เฉพาะเมื่อติดตั้งชุด v2 แล้ว และยังไม่ได้แก้ไฟล์ต่อ):
```cmd
node install-SA-49.4D-HOME-v2.cjs --rollback
```
สำรองอยู่ภายนอกโปรเจกต์ที่ `..\.sa49-4d-home-v2-backups\student-activity-app\` ขณะติดตั้งแพตช์ไม่แก้ฐานข้อมูล ไม่เปลี่ยนปี 2569 และยังไม่เปิดปี 2570

**ข้อจำกัด:** การทดสอบในชุดเป็น syntax/logic และการติดตั้งเท่านั้น; ผล Build Production ต้องตรวจจากคอมพิวเตอร์ของผู้ใช้จริง
