// Run from project root: node tests/sa31-uniform-grade-filter-test.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const pagePath = path.join(process.cwd(), "src/app/teacher/uniform/page.tsx");
const page = fs.readFileSync(pagePath, "utf8");

// Grade choices must come from the server-authorized assignments,
// not from a hard-coded list of every grade.
assert.match(page, /\{assignedActivities\.map\(\(act\) => \(/);
assert.doesNotMatch(page, /ทั้งหมด\s*\(ม\.1\s*-\s*ม\.3\)/);
assert.doesNotMatch(page, /\["ม\.1",\s*"ม\.2",\s*"ม\.3"\]/);
assert.doesNotMatch(page, /activeGradeFilter/);
assert.doesNotMatch(page, /setActiveGradeFilter/);
assert.match(page, /เฉพาะระดับชั้นที่ได้รับมอบหมาย/);

console.log("PASS_SA31_UNIFORM_GRADE_FILTER");
