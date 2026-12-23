# SA55.10.11 Post-Pull Integrated Files

ประกอบจาก SA55.10.11 เดิม (SQL/README/tests) และ ROTC_Merge_Resolved_SA55.10.11.zip (TS/TSX ทั้งสามไฟล์) ที่แก้ Conflict ระหว่างโค้ดโรงเรียนกับโค้ดที่บ้านแล้ว

**นำไปใช้กับ branch ใหม่ที่แยกจาก main ล่าสุดหลัง Pull origin เรียบร้อยเท่านั้น** และต้องไม่มี local changes ค้างก่อนแตกทับ

1. git switch main และ git status -sb (ต้อง clean)
2. git switch -c feature-SA55.10.11 (ถ้าสร้างแล้วข้าม)
3. สำรองโครงการ แล้วแตก ZIP นี้ทับ project root เพื่อแทนที่ 7 ไฟล์ตามตำแหน่ง
4. git status -sb
5. node tests\sa55.10.11-rotc-admin.cjs
6. npm run build
7. เมื่อผ่าน: git add README-SA55.10.11.md sql/SA55/20-sa551011-rotc-admin-announcer.sql sql/SA55/21-sa551011-verify-readonly.sql tests/sa55.10.11-rotc-admin.cjs src/app/api/rotc/route.ts src/app/rotc/page.tsx src/lib/rotc/server.ts
8. git diff --cached --check
9. git commit -m "Integrate SA55.10.11 ROTC admin with school main"
10. git status -sb

ไม่ต้อง Pull/Merge อีก ไม่ต้อง Push หรือ Deploy จนกว่าจะผ่าน Build และทดสอบ.
ไม่ต้องรัน SQL ซ้ำถ้า SA55.10.11 migration รันผ่านแล้ว.
ถ้า Git แสดง Conflict markers ในโค้ดหรือ Build ล้มเหลว ให้หยุดและส่ง error มา ไม่ Commit.
ข้อจำกัด: เป็นการรวมไฟล์ที่เคยตรวจ static syntax/mock tests ไม่ใช่หลักฐานว่า Production Build ผ่าน.
