# v33.57.11.1 — School login from embedded registration

ฐาน: v33.57.11 + v33.57.10.1. ใช้ทับ v33.57.11 ได้โดยตรง

## อาการและต้นเหตุ
SportRegistrationEmbed แสดง GroupSportsDashboard ภายใน iframe; ลิงก์เข้าสู่ระบบเดิมไม่มี target จึงเปิด Login ใน iframe และฟอร์มอาจอยู่นอกส่วนที่เห็นบนหน้าจอ

## การแก้ไข
- ลิงก์เข้าสู่ระบบในฟอร์ม embedded ใช้ native anchor target="_top" เพื่อออกจาก iframe; ลิงก์กลับหน้าจัดการกีฬาก็เช่นกัน
- สำหรับกรีฑา ส่ง return=athletics-registration; หลัง setSession สำเร็จ เปิดหน้าลงทะเบียนกรีฑาที่ระดับหน้าต่างหลักโดยโหลดใหม่
- ไม่รับ URL ปลายทางจาก query โดยตรง; รับเฉพาะ token ที่กำหนด ค่าอื่นกลับหน้ากีฬากลุ่มตามเดิม
- ไม่แก้ไข API login, การตรวจสิทธิ์, การลงทะเบียน, lazy search, SQL หรือข้อมูลเดิม

## ติดตั้ง
คัดลอก src และ tests ทับโปรเจกต์เดิม แล้วรัน:

    node tests/check-v33.57.11.1.cjs
    node tests/check-v33.57.11.cjs
    npm run build

ทดสอบ localhost ด้วยบัญชีที่ออกจากระบบแล้ว: เปิด /group-sports/athletics?tab=registration > เข้าสู่ระบบโรงเรียน > ตรวจว่า URL หลักเป็น /group-sports/login?return=athletics-registration และฟอร์มอยู่เต็มหน้า > เข้าสู่ระบบด้วยบัญชีโรงเรียนที่ได้รับสิทธิ์ > กลับหน้าลงทะเบียนกรีฑา > ค้นหาใบสมัครเฉพาะโรงเรียนของตน. ทดสอบลิงก์ login ปกติด้วยว่าไปหน้ากีฬากลุ่มตามเดิม. ไม่ต้องสร้างใบสมัครทดลองบน production.

ผลตรวจในแพตช์: TSX syntax, static link checks, fixed redirect token logic, v33.57.11 14/14 และ v33.57.10.1 static ผ่าน; ยังไม่ได้รัน Full Build หรือทดสอบ browser/login จริง (ไม่มี dependencies Next.js ในสภาพแวดล้อมตรวจสอบ)

Commit: v33.57.11.1 - Fix embedded school login navigation
