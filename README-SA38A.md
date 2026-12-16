# SA-38A — Security baseline (read-only)

## วิธีใช้งาน
1. เปิด Supabase SQL Editor ของ student-activity-app ที่ใช้ร่วมกับกีฬากลุ่ม
2. รันไฟล์ SA-38A-security-readiness-readonly.sql ทั้งไฟล์ (ไม่มี Apply)
3. Export ผลทั้งหมดเป็น CSV ส่งกลับมา ไม่ต้องส่ง API key, .env.local หรือข้อมูลนักเรียน
4. ยังไม่ต้องแก้โค้ดหรือเปิด auto-provision / RLS หรือ Deploy

## ข้อค้นพบจากซอร์ส
- หน้า student/uniform ยังอ่าน profiles และ uniform_activities ด้วยรหัสหรือชื่อ และ upsert โดยตรง; ต้องย้ายเป็น Server API ที่ใช้ตัวตนที่ตรวจสอบแล้ว กรองปีและไม่อนุญาตแก้สังกัดเองก่อนเปิด RLS
- หน้าจิตอาสารุ่นเดิมอ่าน/เขียน volunteer_records และ profiles จาก browser; SA-21 เชื่อม master identity แล้วแต่ยังต้องเปลี่ยนเส้นทางการเขียน
- หน้า import เดิมยังเขียน club_activities, uniform_activities, teachers และตารางอื่นโดยตรง; แยกย้ายหรือปิดเฉพาะเส้นทางเก่าหลังทดสอบ
- profiles เป็นฐานบทบาทร่วมกับหน้าล็อกอินและระบบกีฬากลุ่ม ต้องตรวจ INSERT/UPDATE column grants และ policy ก่อนเปลี่ยนสิทธิ์ ห้ามตั้งบทบาทจาก client
- SA-35.2 การสร้าง Profile จริงยังปิดไว้; ต้องมีหลักฐานสถานะครูที่ได้รับอนุมัติและทดสอบสิทธิ์ครบ ไม่ใช้เพียง RLS enabled เป็นเกณฑ์
- พัก 12 คนสังกัดซ้ำและ 44 คนไม่มีสังกัดไว้ตามคำสั่ง ไม่แก้ข้อมูลในการตรวจนี้

## ลำดับถัดไป
SA-38B: ย้าย browser reads/writes ไปยัง API ที่จำกัด scope และปิดเส้นทางเขียนที่ไม่ควรเปิด พร้อม regression test; SA-38C: ทดสอบ RLS/privileges แบบ rollback, ตรวจ anonymous/student/teacher/admin และ sports; SA-38D: เปิด provisioning แบบอนุมัติและป้องกันการยกระดับสิทธิ์ หลังผ่านการทดสอบทั้งหมด

## ข้อจำกัด
ตรวจ snapshot ZIP ต้นฉบับและ Patch ที่มีถึง SA-37.2 ไม่ใช่ฐานข้อมูล live. SQL ตรวจ metadata เท่านั้น ไม่อ่านข้อมูลรายบุคคล; policy expression อาจมีค่าที่ฝังในนโยบาย โปรดตรวจไม่ให้มีข้อมูลลับก่อนส่ง. RPC candidate อาศัยชื่อและการค้นหาข้อความใน source ของฟังก์ชัน จึงอาจมี false positive/ตกหล่นจาก dynamic SQL และ indirect calls. ผล READY แปลว่ารายงานสร้างได้ ไม่ใช่ระบบปลอดภัยแล้ว. ตรวจ SQL เชิงโครงสร้างเท่านั้น ยังไม่ได้รัน PostgreSQL จริง.

## รายการอ้างอิงตารางจากซอร์ส (literal .from เท่านั้น)
| ไฟล์ | ลักษณะ | ตาราง |
|---|---|---|
| `src/app/activities/page.tsx` | Browser/shared; review call sites | `activities`, `enrollments`, `profiles`, `system_settings` |
| `src/app/admin/uniform-import/UniformImportClientView.tsx` | Browser/shared; review call sites | `uniform_activities` |
| `src/app/admin/volunteer/page.tsx` | Browser/shared; review call sites | `volunteer_records` |
| `src/app/admin/volunteer-reports/page.tsx` | Browser/shared; review call sites | `profiles`, `student_database`, `volunteer_records` |
| `src/app/api/admin/clubs/route.ts` | Server API | `sa_club_registry_audit_24b` |
| `src/app/api/admin/registration-settings/route.ts` | Server API | `system_settings` |
| `src/app/api/admin/teachers/route.ts` | Server API | `system_settings` |
| `src/app/api/admin/uniform/route.ts` | Server API | `profiles`, `sa_uniform_registry_audit_24b`, `teachers` |
| `src/app/api/admin/uniform/students/route.ts` | Server API | `profiles`, `sa_uniform_student_move_audit_24b` |
| `src/app/api/teacher/activity-preview/route.ts` | Server API | `attendance_records`, `profiles`, `sa_teacher_directory_22b` |
| `src/app/auth/complete/page.tsx` | Browser/shared; review call sites | `profiles`, `sports_user_roles` |
| `src/app/dashboard/page.tsx` | Browser/shared; review call sites | `activities`, `enrollments`, `profiles` |
| `src/app/dashboard/volunteer/page.tsx` | Browser/shared; review call sites | `volunteer_records` |
| `src/app/public/page.tsx` | Browser/shared; review call sites | `profiles` |
| `src/app/student/uniform/page.tsx` | Browser/shared; review call sites | `profiles`, `uniform_activities` |
| `src/app/teacher/club/import/page.tsx` | Browser/shared; review call sites | `club_activities` |
| `src/app/teacher/dashboard/page.tsx` | Browser/shared; review call sites | `uniform_activities`, `uniform_teachers` |
| `src/app/teacher/volunteer/page.tsx` | Browser/shared; review call sites | `profiles`, `volunteer_records` |
| `src/app/volunteer/page.tsx` | Browser/shared; review call sites | `profiles`, `volunteer_records` |
| `src/components/admin/AdminHeader.tsx` | Browser/shared; review call sites | `activities`, `enrollments`, `profiles` |
| `src/components/admin/AdminImports.tsx` | Browser/shared; review call sites | `activities`, `club_activities`, `teachers`, `uniform_activities`, `uniform_teachers` |
| `src/components/admin/AdminOverview.tsx` | Browser/shared; review call sites | `system_settings`, `volunteer_records` |
| `src/components/admin/AdminSettings.tsx` | Browser/shared; review call sites | `system_settings` |
| `src/components/admin/AdminSpecialDates.tsx` | Browser/shared; review call sites | `special_dates` |
| `src/hooks/useUserRole.ts` | Browser/shared; review call sites | `profiles` |
| `src/lib/attendance.ts` | Browser/shared; review call sites | `attendance_records`, `special_dates` |
