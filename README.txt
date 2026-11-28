Score Report Cards v4.1 — Official result ticker
สำหรับ student-activity-app ที่ติดตั้ง Score Report v4 แล้ว

แถบผลการแข่งขันล่าสุดเลื่อนจากขวาไปซ้าย เหนือศูนย์ติดตามการแข่งขัน
- แสดงผลทางการล่าสุดไม่เกิน 12 คู่ ทุกกีฬา ไม่ขึ้นกับตัวกรองด้านล่าง
- ใช้ ReportScorePair / SchoolEmblem / รหัสโรงเรียนเดิม
- ไม่แสดงคะแนน LIVE หรือรอผลทางการในแถบผลล่าสุด
- มวยที่ไม่มีคะแนนตัวเลขแสดงผลตัดสินและชื่อผู้ชนะถ้ามี
- กรีฑา/ผลประเภทบุคคลยังใช้หน้ารายงานเดิม
- ไม่มีผล: แสดงข้อความรอผล; มีคู่เดียว: แสดงคงที่; หลายคู่: เลื่อนต่อเนื่อง
- hover หยุดชั่วคราว, ปุ่มหยุดเลื่อน/เลื่อนต่อ, รองรับการลดการเคลื่อนไหวของระบบ
- คลิกการ์ดเปิดหน้ากีฬาผ่าน goMatch เดิม (ไม่ได้เพิ่ม deep link รายคู่)
- ใช้ข้อมูลที่โหลดอยู่แล้ว ไม่เพิ่ม RPC / polling / SQL

วิธีติดตั้ง:
1. ถ้ายังไม่ได้ลง v4 ให้ติดตั้ง v4 และ SQL 066 ตามคู่มือ v4 ก่อน
2. แตก ZIP วาง install-score-report-v41.cjs ที่โฟลเดอร์ student-activity-app
3. Ctrl+C หยุดเซิร์ฟเวอร์ local แล้ว node install-score-report-v41.cjs
4. หาก CHECK READY - no files changed. ให้ node install-score-report-v41.cjs --apply
5. npm run build แล้ว npm run start
6. เปิด /group-sports ตรวจการแสดงผลทั้ง desktop และ mobile ก่อน commit/push

ไฟล์ที่แก้: src/components/group-sports/SportsGamesHome.tsx และ score-report.css
ตัวติดตั้งตรวจ anchor ก่อนเขียน สำรองไฟล์ใน temp และแจ้ง path หลังติดตั้ง
หาก ERROR ให้หยุดและส่งภาพข้อความ ห้ามฝืนแก้หรือติดตั้ง v4 ซ้ำทับ v4.1
ทดสอบ dry run, apply, repeat, TypeScript transpilation, CSS parse, เงื่อนไขเลือกผล และตรวจว่าโค้ด v4 ส่วนรายงานและการควบคุมเดิมไม่เปลี่ยน
ยังไม่ได้ทดสอบ production build ทั้งโปรเจกต์หรือ browser/Supabase จริง
