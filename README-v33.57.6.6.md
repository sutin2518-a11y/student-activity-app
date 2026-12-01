# v33.57.6.6 — SweetAlert confirmation for athletics registration

## แก้ปัญหา
เปลี่ยน `window.confirm()` ในฟอร์มสมัครหลายรายการและเมนูหลักกรีฑา เป็น `sportsConfirm()` ซึ่งใช้ SweetAlert2 และสไตล์ธีมกีฬากลุ่มที่มีอยู่ในโปรเจกต์

## ไฟล์ที่แก้ (2 ไฟล์)
- `src/components/group-sports/AthleticsSchoolSheet.tsx`
- `src/components/group-sports/AthleticsDashboard.tsx`

## ติดตั้ง
1. สำรองไฟล์ต้นฉบับทั้ง 2 ไฟล์หรือ Commit ใน GitHub Desktop ก่อน
2. แตก ZIP แล้วคัดลอก **ไฟล์ 2 ไฟล์นี้เท่านั้น** ไปวางทับตาม path ด้านบน ใช้กับโค้ด v33.57.6.5 ที่ Build ผ่านแล้ว
3. ห้ามนำ `GroupSportsDashboard.tsx` หรือไฟล์อื่นจากรุ่นเก่ามาทับ
4. รัน `npm run build` หากผ่าน ให้รัน `npm run dev`
5. ในกรีฑา > ลงทะเบียนนักกีฬา > สมัครหลายรายการ ให้กรอกชื่อ/เลือกรายการ แล้วย้อนกลับหรือเปลี่ยนโรงเรียน/รุ่น → เห็น SweetAlert2 แบบธีมระบบ, กด ยกเลิก แล้วข้อมูลต้องอยู่ครบ; กด ยืนยัน จึงจะออก
6. ลองสลับเมนูหลักกรีฑาและกลับหน้ากีฬากลุ่มในระหว่างมีฉบับร่าง ให้เป็น SweetAlert2 เช่นกัน
7. ทดลองบันทึกแทนโรงเรียนด้วยแม่แอดมิน — กล่องยืนยันก็ใช้ SweetAlert2 และไม่ได้ปรับคำสั่งบันทึก

**ข้อจำกัดของเบราว์เซอร์:** เมื่อกด Refresh / ปิดแท็บ / ออกจากโดเมนโดยตรง เบราว์เซอร์ไม่อนุญาตให้ใช้ SweetAlert2 แทน dialog `beforeunload`; คำเตือนมาตรฐานยังคงทำงานเพื่อป้องกันข้อมูลสูญหาย

**SQL:** ไม่ต้องรัน SQL เพิ่ม, ไม่เปลี่ยนข้อมูลใน Supabase

**Prerequisite:** โปรเจกต์มี `sweetalert2` และ `src/lib/group-sports/sports-dialog.ts` อยู่แล้ว (ตามโครงสร้างเดิม)

**ตรวจสอบ:** ผ่าน TypeScript/TSX syntax parsing (TypeScript transpilation), ตรวจจุดเรียก confirm และ flow. ยังไม่ได้ยืนยัน Next.js Production Build กับโปรเจกต์จริงบนเครื่องโรงเรียน
