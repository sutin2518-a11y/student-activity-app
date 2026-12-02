# v33.57.14.2 — ExcelJS protection round-trip test hotfix
ใช้ต่อจาก v33.57.14.1 ที่ติดตั้ง exceljs@4.4.0 แล้ว
คัดลอก tests ไปวางทับในรากโปรเจกต์เดิม ไม่เปลี่ยน src, SQL, package.json หรือข้อมูลจริง

สาเหตุ: ExcelJS 4.4.0 protection-xform.js ละเว้นค่า locked=true ซึ่งเป็นค่าเริ่มต้นของ Excel และอ่านกลับเป็น undefined. ชุดทดสอบเดิมอ่าน .protection.locked ตรงๆ จึงเกิด TypeError.
อ้างอิง https://github.com/exceljs/exceljs/blob/v4.4.0/lib/xlsx/xform/style/protection-xform.js
แก้ให้ตรวจ locked แบบ effective default และยังบังคับตรวจ unlocked=false แบบชัดเจน รวมทั้งการป้องกันครบทั้ง 4 ชีตและ dropdown หลัง serialize.

รัน node tests/check-v33.57.14.1.cjs (ชื่อเดิม)
เมื่อผ่านครบ 11/11 จึงรัน npm run build และ npm run dev แล้วดาวน์โหลดเทมเพลตจริง ตรวจการล็อก/กรอกเซลล์ใน Excel
ไม่ต้องรัน SQL ไม่ต้อง npm audit fix --force
ข้อจำกัด: เครื่องจัดทำแพตช์นี้ไม่มี exceljs/xlsx จึงตรวจได้เฉพาะ static/parser; ยังไม่ได้รัน round-trip จริงหรือ Full Build.
