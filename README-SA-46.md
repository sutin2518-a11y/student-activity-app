# SA-46 — ปุ่มกลับจากหน้าเช็กชื่อชุมนุม ไปหน้าแรกระบบกิจกรรม

## แก้อะไร
- `src/app/teacher/club/page.tsx` 1 จุด: จาก `identity?.admin ? "/admin/clubs" : "/teacher"` เป็น `/`
- เปลี่ยนชื่อปุ่มจาก “← กลับเมนูหลัก” เป็น “← กลับหน้าหลักระบบกิจกรรม”
- รักษา `canLeave()` ซึ่งเตือนเมื่อมีการเช็กชื่อที่ยังไม่ได้บันทึก
- ไม่แก้หน้า `/teacher` เมนูอื่น สิทธิ์ Google Workspace หรือ Supabase

## ติดตั้ง
แตก ZIP แล้วนำ `install-SA-46.cjs` ไปไว้ในโฟลเดอร์โปรเจกต์เดียวกับ `package.json`

```cmd
cd /d "D:\ระบบ\student-activity-app"
node install-SA-46.cjs --check
node install-SA-46.cjs --apply
node install-SA-46.cjs --verify
npm run build
```

เมื่อ Build ผ่าน ให้ Commit และ Push origin ผ่าน GitHub Desktop แล้วตรวจ Deployment ใน Vercel ให้ Ready

หาก `--check` แสดง STOP ห้ามรัน `--apply` เพราะโค้ดในเครื่องไม่ตรงกับแพตช์ที่ตรวจไว้
ย้อนกลับด้วย `node install-SA-46.cjs --rollback` เฉพาะเมื่อไฟล์ยังไม่ถูกแก้ต่อ

หมายเหตุ: แพตช์นี้ไม่แก้การเข้าสู่ระบบ ไม่แก้ SQL และไม่บันทึกหรือเปลี่ยนผลเช็กชื่อใด ๆ
