// Run from project root: node tests/sa31-2-admin-uniform-access-test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const page = fs.readFileSync(path.join(process.cwd(), 'src/app/teacher/uniform/page.tsx'), 'utf8');
const route = fs.readFileSync(path.join(process.cwd(), 'src/app/api/teacher/activity-preview/route.ts'), 'utf8');

// Teacher UI is driven by server-authorized activity assignments; no hard-coded grade picker.
assert.match(page, /assignedActivities\.map\(\(act\) => \(/);
assert.doesNotMatch(page, /ทั้งหมด\s*\(ม\.1\s*-\s*ม\.3\)/);
assert.doesNotMatch(page, /\["ม\.1",\s*"ม\.2",\s*"ม\.3"\]/);

// Admin access is server-verified using both the stored profile role and server allowlist.
assert.match(route, /from\("profiles"\)\.select\("role,full_name"\)/);
assert.match(route, /profileRole\s*===\s*"admin"/);
assert.match(route, /STUDENT_ADMIN_EMAILS/);
assert.match(route, /adminEmails\.includes\(email\)/);
assert.match(route, /accessMode:"ADMIN_ALL"/);
assert.match(route, /accessMode:"TEACHER_ASSIGNED"/);
assert.match(route, /return \{caller:privateClient,teacherName:/);
assert.match(route, /sa_uniform_teacher_registry_24b/);
assert.match(route, /uniform_activities/);

// Admin UI is clearly identified and is read-only; teacher assignment path remains separate.
assert.match(page, /ผู้ดูแลระบบ · ทุกระดับชั้น \(อ่านอย่างเดียว\)/);
assert.match(page, /สิทธิ์ผู้ดูแลระบบ ไม่ถือเป็นการมอบหมายการสอน/);
assert.match(page, /disabled=\{isAdminViewer\}/);
assert.match(page, /โหมดผู้ดูแลระบบ: อ่านข้อมูลเท่านั้น/);
assert.match(page, /เฉพาะระดับชั้นที่ได้รับมอบหมาย/);

console.log('PASS_SA31_2_ADMIN_UNIFORM_ACCESS');
