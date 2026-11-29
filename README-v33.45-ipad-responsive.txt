v33.45 — iPad Responsive Dashboard

วัตถุประสงค์
- iPad แนวนอน (Landscape): แสดง Dashboard 3 คอลัมน์พร้อมกัน
  1) ศูนย์ติดตามการแข่งขัน
  2) ภาพกิจกรรมการแข่งขัน
  3) สรุปเหรียญรางวัลรายโรงเรียน
- iPad แนวตั้ง (Portrait): แสดง 2 คอลัมน์ด้านบน (ศูนย์ติดตาม + สรุปเหรียญ)
  และวางภาพกิจกรรมเต็มความกว้างด้านล่าง
- จอคอมพิวเตอร์ยังคง 3 คอลัมน์ตามเดิม
- มือถือยังคงเรียงแนวตั้งตาม breakpoint เดิม
- ไม่เปลี่ยนแถบผลการแข่งขันล่าสุดสีน้ำเงินเข้มด้านบน
- ไม่เปลี่ยนข้อมูล, API, Supabase, SQL, การลงทะเบียน หรือผลการแข่งขัน

ไฟล์ที่แก้ไข
src/components/group-sports/sports-games-home.css

วิธีติดตั้ง
1. สำรองไฟล์ CSS เดิม
2. แตก ZIP และนำไฟล์ sports-games-home.css ไปวางทับที่
   src/components/group-sports/sports-games-home.css
3. รัน npm run build
4. หาก Build ผ่าน ให้รัน npm run dev และทดสอบบน iPad ทั้งแนวนอนและแนวตั้ง
5. หากต้องการทดสอบจากคอมพิวเตอร์ ให้ใช้ Responsive Design Mode และเลือก iPad
   พร้อมจำลอง touch/coarse pointer และหมุน orientation เป็น landscape/portrait

ไม่มี SQL migration สำหรับเวอร์ชันนี้
