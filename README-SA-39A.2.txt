SA-39A.2 — Compact Club Attendance & Read Performance
ใช้ต่อจาก SA-39A Hotfix1 และ SA-38-PERF.1.1 ที่ติดตั้งแล้ว
สำรองโค้ดเดิม แล้ววางทับ src และ tests จาก ZIP ในโฟลเดอร์โปรเจกต์
node tests/sa39a-club-attendance-test.cjs
คาดหวัง PASS_SA39A_CLUB_ATTENDANCE_MOCK และ PASS_SA39A2_COMBINED_LOAD_MOCK
npm run build
npm run dev
ทดสอบ http://localhost:3000/teacher/club ด้วยบัญชีครูจริงที่มีชุมนุมเดียว และบัญชีแอดมินที่มีหลายชุมนุม
เมื่อ Build ผ่าน ให้ Commit/Push แล้วทดสอบบน Vercel ด้วยบัญชีครูจริง
ไม่ต้องรัน SQL ไม่เปลี่ยนตาราง/สิทธิ์/RLS และไม่แก้ auth redirect หรือระบบกีฬา
ครูชุมนุมเดียว: โหลด identity + roster + marks ใน GET เดียว, ไม่แสดงช่องเลือก/ค้นหาชุมนุม
หลายชุมนุม: dropdown, ค้นหาเมื่อมีมากกว่า 10 รายการ; แสดงชื่อทางทะเบียนและแยกชื่อกลุ่มเดิมเฉพาะเมื่อชื่อซ้ำ
ตรวจสิทธิ์และข้อมูลปัจจุบันฝั่ง server ทุก GET/POST, ไม่ cache ข้อมูลส่วนบุคคลข้ามบัญชี
ยังตรวจทะเบียนทั้งปีเพื่อป้องกันการลงทะเบียนขัดแย้ง; อ่านเป็นหน้าโดยใช้ count จริงและรองรับกรณี count ไม่กลับมา
อ่านการมอบหมายและทะเบียนครูพร้อมกัน, อ่านผลเดิมพร้อม roster, อ่าน master เป็น batch พร้อมกันไม่เกิน 4 ชุด
ทดสอบ mock ผ่าน รวมกรณี cap=2, count=null, เปลี่ยนชื่อชุมนุม, ป้องกันข้ามชุมนุม, revision conflict และบัญชีไม่มี Profile
ยังไม่ได้รัน full Next.js build หรือวัดความเร็วบน Vercel/Supabase จริง
