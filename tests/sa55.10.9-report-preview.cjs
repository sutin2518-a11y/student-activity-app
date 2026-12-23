/* SA55.10.9: offline code-integrity smoke test. No API calls, no database writes. */
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const file = path.join(__dirname,'../src/app/rotc/page.tsx');
const src = fs.readFileSync(file,'utf8');
for (const marker of [
  'ดูรายชื่อก่อนดาวน์โหลด', 'showReportPreview', 'reportPreviewLoading',
  'reportSelectedRef.current!==selectedId', 'reportFilteredRows',
  'reportDisplayedRows', 'reportPreviewStatus', 'reportPreviewSearch',
  'api("report",{activity:reportId})',
  'ดาวน์โหลด Excel (.xlsx)', '📥 CSV', 'พิมพ์ / บันทึก PDF'
]) assert.ok(src.includes(marker), `ขาดส่วนงาน: ${marker}`);
// The preview calls the same report endpoint as the existing exports.
assert.match(src, /const showReportPreview=async[\s\S]*?await getReportData\(\)/);
assert.match(src, /const exportXlsx=async[\s\S]*?await getReportData\(\)/);
assert.match(src, /const printReport=async[\s\S]*?await getReportData\(\)/);
assert.match(src, /setReportId\(e\.target\.value\);setReportPreview\(null\)/);
assert.match(src, /aria-label="รายชื่อก่อนดาวน์โหลด"/);
console.log('PASS: SA55.10.9 report preview, status filters, stale-request guard and existing export actions');
