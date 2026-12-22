กีฬากลุ่มหลังจบการแข่งขัน
ใช้กับ โปรเจค ระบบกิจกรรม.zip ที่แนบเมื่อ 22 ธันวาคม 2569
1. เก็บสำเนาต้นฉบับหรือ commit ก่อน ถ้ามีการแก้ไฟล์หลังจากส่ง ZIP ให้เทียบ diff ก่อนรวม
2. แตก ZIP นี้แล้วคัดลอกเฉพาะโฟลเดอร์ src ไปผสานกับ src เดิมในโครงการที่มี package.json ให้แทนที่เฉพาะไฟล์ชื่อเดียวกัน ห้ามลบ src เดิม
3. ในโครงการที่ติดตั้ง dependencies ตรงกับ lockfile แล้ว รัน npm run build และทดสอบบน preview ก่อน deploy ไม่ต้องรัน SQL
4. เปิดหน้าผล กรีฑา โรงเรียน และเกียรติบัตร ตรวจว่ามีข้อมูลเมื่อเปิด จากนั้นเปิด Network ล้างรายการ รอ 3 นาทีโดยไม่คลิก ต้องไม่มีการโหลดผลหรือทะเบียนตามรอบ สลับแท็บกลับมาตรวจซ้ำ ลองรีเฟรชหน้าและเปิดเกียรติบัตรเดิม ทดสอบเปลี่ยนบัญชีในสภาพแวดล้อมทดสอบ
5. ย้อนกลับโดยคืนไฟล์ในรายการจากต้นฉบับแล้ว build และ deploy อีกครั้ง

ปิดการดึงข้อมูลกีฬาตามรอบและการติดตามการเปลี่ยนแปลงตารางแบบสดในหน้าที่แก้ ภาพตัวอย่างเลื่อนด้วยปุ่ม ส่วนหน้าคลังภาพยังเล่นสไลด์ได้เมื่อกดเล่นเอง การเปลี่ยนบัญชี การเลือกเมนู การบันทึก และการรีเฟรชยังเรียกข้อมูลได้ตามหน้าที่ แคชสาธารณะเดิมยังทำงาน การเปิดหน้าอาจเรียกหลายคำขอ
ตรวจไวยากรณ์แล้ว ยังไม่ได้ build หรือทดสอบกับ Supabase จริง ไม่ได้แก้กระบวนการนอกเว็บ
รายชื่อไฟล์ที่แทนที่
src/app/group-sports/esports/page.tsx
src/app/group-sports/esports/sessions/page.tsx
src/components/group-sports/AthleticsDashboard.tsx
src/components/group-sports/BasketballDashboard.tsx
src/components/group-sports/BoxingDashboard.tsx
src/components/group-sports/CentralSportsStandings.tsx
src/components/group-sports/CertificatesDashboard.tsx
src/components/group-sports/FutsalDashboard.tsx
src/components/group-sports/GalleryPreview.tsx
src/components/group-sports/GroupSportsDashboard.tsx
src/components/group-sports/OpeningCeremonyManager.tsx
src/components/group-sports/PetanqueDashboard.tsx
src/components/group-sports/RegisteredSchoolsList.tsx
src/components/group-sports/SchoolInformationHub.tsx
src/components/group-sports/SchoolRegistrationStats.tsx
src/components/group-sports/SchoolSubmissionsContent.tsx
src/components/group-sports/SportsGamesHome.tsx
src/components/group-sports/SportsScheduleContent.tsx
src/components/group-sports/TableTennisDashboard-updated.tsx
src/components/group-sports/TableTennisDashboard.tsx
src/components/group-sports/TakrawDashboard.tsx
src/components/group-sports/VolleyballDashboard.tsx