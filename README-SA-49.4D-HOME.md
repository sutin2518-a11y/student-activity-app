# SA-49.4D-HOME — แพตช์สำหรับโค้ดที่บ้าน Commit c69c0a5 (SA-49.4C)

## เหตุที่แพตช์เดิมติดตั้งไม่ได้
จากการเทียบโค้ด `student-activity-app-SA49.4C-home.zip` พบว่า 9 ไฟล์เดิมต่างจากแพตช์ก่อนหน้า โดย 8 ไฟล์มีเนื้อหาโปรแกรมเดียวกับฐานเก่าแต่รูปแบบ line endings ต่างกันเป็น Windows CRLF ส่วนหน้า `academic-year` เป็น SA-49.4C รุ่นใหม่ จึงต้องสร้างไฟล์เป้าหมายและชุด SHA-256 ใหม่ **ตรงกับ ZIP ที่คุณส่ง**

## ข้อควรระวัง
- สคริปต์มีซอร์สแพตช์ในตัว ไม่ต้องวางโฟลเดอร์ `patch` ในโปรเจกต์
- **แตก ZIP นอกโฟลเดอร์โปรเจกต์ก่อน** เช่น Downloads แล้วคัดลอก `install-SA-49.4D-HOME.cjs` เพียงไฟล์เดียวไปไว้ใน root ของ `student-activity-app`
- ต้องอยู่ฐาน Commit `c69c0a5` ของ SA-49.4C และ 10 ไฟล์ที่แตะต้องตรงกับ ZIP ที่ส่งมา หากมีการแก้ใดเพิ่มเติม จะหยุดเอง ไม่มี `--force`
- ก่อนติดตั้ง ตรวจ GitHub Desktop หากมีงานที่ยังไม่ได้ Commit ให้สำรองไว้ก่อน
- **ไม่ต้องรัน SQL เพิ่ม ไม่ต้อง npm install ซ้ำ** เมื่อ npm ci ผ่านแล้ว
- ถ้ามีไฟล์จากการแตก ZIP เดิมอยู่ในโปรเจกต์ เช่น `patch/`, `manifest.json` ที่แก้ และ `README-SA-49.4D.md` อย่า Commit ไฟล์เหล่านั้นโดยไม่ตั้งใจ และอย่าใช้ `git add .`

## ติดตั้งผ่าน CMD/Terminal ใน VS Code
```cmd
node install-SA-49.4D-HOME.cjs --check
node install-SA-49.4D-HOME.cjs --apply
node install-SA-49.4D-HOME.cjs --verify
node install-SA-49.4D-HOME.cjs --test
npm run build
```
**สำคัญ:** หาก `--check` ขึ้น CHANGED_OR_UNKNOWN ให้หยุดไว้ อย่าสั่ง --apply

## หลัง Build ผ่าน
เปิด GitHub Desktop แล้วเลือก Commit เฉพาะ **10 ไฟล์ source** ที่แพตช์แก้ (ดูใน `manifest-home.json`)
ไม่รวม `install-SA-49.4D-HOME.cjs`, `patch/`, `manifest.json`, SQL Audit หรือ README ที่แตกมาทดสอบ
Push และตรวจ Vercel Ready จากนั้นทดสอบเมนูชุมนุม เครื่องแบบ จิตอาสา และหน้า /admin/academic-year

## สำรองและย้อนกลับ
ระบบสำรองเฉพาะ 10 ไฟล์ที่ต้องแก้ไว้ข้างนอกโปรเจกต์ใน `../.sa49-4d-home-backups/student-activity-app/`
ย้อนกลับ (หากยังไม่ได้แก้ไขไฟล์ต่อ):
```cmd
node install-SA-49.4D-HOME.cjs --rollback
npm run build
```
การย้อนกลับไม่แตะฐานข้อมูล และไม่ย้อนกลับ SA-49.4C หรือ Commit ก่อนหน้า

## สถานะและขอบเขต
- ใช้ปฏิทินโรงเรียนที่ยืนยันแล้ว วันที่ 25 ต.ค. 2569 เป็นภาคเรียน 1 และวันที่ 26 ต.ค. 2569 เป็นภาคเรียน 2
- เพิ่มการตรวจปีการศึกษากลางเทียบกับทะเบียน 2569 และป้องกันการบันทึกปีผิด
- ไม่เปิดสลับปี 2570 ไม่แก้ผลประเมินหรือข้อมูลจิตอาสาย้อนหลัง
- `--test` ตรวจ Syntax ผ่าน transpilation และทดสอบ logic; **ยังต้องรัน `npm run build` บนเครื่องคุณ** เพื่อยืนยัน TypeScript/Next.js production
