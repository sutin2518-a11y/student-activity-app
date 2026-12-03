# v33.57.16.1 — TypeScript build hotfix

ใช้ต่อจาก v33.57.16 เท่านั้น คัดลอก src และ tests วางทับโปรเจกต์เดิม
แก้เฉพาะ athleticsMoveOptions ใน GroupSportsDashboard.tsx: ตรวจว่า athlete_count เป็นจำนวนเต็มก่อนเปรียบเทียบ เพื่อแก้ TS18048 และไม่เปิดให้ย้ายใบสมัครเมื่อไม่ทราบจำนวนสมาชิก ไม่เปลี่ยนกติกาการย้ายรายการเดิม

รัน node tests/check-v33.57.16.1.cjs แล้ว node tests/check-v33.57.16.cjs และ npm run build
ไม่ต้องรัน SQL เพิ่มสำหรับ hotfix นี้ หากยังไม่ติดตั้ง SQL 088 ให้ดำเนินการตามขั้นตอนเดิมของ v33.57.16 หลัง Build ผ่าน

ตรวจแล้ว: strict TypeScript เฉพาะฟังก์ชันจริงและ runtime 4/4; v33.57.16 parser/static 14/14. ยังไม่ได้ตรวจ Full Build หรือ SQL บน Supabase จริง
