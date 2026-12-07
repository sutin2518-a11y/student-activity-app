const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const file = path.resolve('src/app/group-sports/esports/page.tsx');
if (!fs.existsSync(file)) throw new Error('STOP: run from project root; missing ' + file);
const original = fs.readFileSync(file, 'utf8');
let updated = original;
const marker = '/* ROV_FEMALE_KO_DISPLAY_V1 */';
if (original.includes(marker)) { console.log('READY: already patched; no changes.'); process.exit(0); }
function once(re, fn, label) {
  const hits = [...updated.matchAll(re)];
  if (hits.length !== 1) throw new Error('STOP: expected exactly one ' + label + ', found ' + hits.length + '. No files changed.');
  updated = updated.replace(re, fn);
}
// Only unlock the render branch when the female bracket already exists.
// Do not call or change the bracket-generation RPC.
once(/\{gender\s*===\s*"หญิง"\s*\?\s*(<div\b[^>]*>ยังไม่เปิดสร้างสาย Knockout สำหรับทีมหญิง[^<]*<\/div>\s*:\s*<>)/g,
  (_, branch) => '{gender === "หญิง" && currentKnockoutMatches.length === 0 ? ' + branch.replace(/ยังไม่เปิดสร้างสาย Knockout สำหรับทีมหญิง[^<]*/, 'ยังไม่มีข้อมูลสาย Knockout ทีมหญิงที่บัญชีนี้เข้าถึงได้ กรุณารีเฟรชข้อมูล หรือติดต่อผู้ดูแลหากยังไม่พบรายการ'), 'female render gate');
// Prevent the legacy generator from rewriting the approved male routes.
once(/\{admin\s*&&\s*gender\s*===\s*"ชาย"\s*&&\s*(<button\b[^>]*onClick=\{\(\)\s*=>\s*void generateKnockout\(\)\}[^>]*>)/g,
  (_, button) => '{admin && gender === "ชาย" && currentKnockoutMatches.length === 0 && ' + button, 'legacy generator button');
// Remove stale instructions, without changing the cards or their team filters.
updated = updated.replace(/ระบบเตรียมคู่รอบ 8 ทีม 4 คู่ รอบรองชนะเลิศ 2 คู่ รอบชิงชนะเลิศ และชิงอันดับ 3 ให้แล้ว การจับคู่เริ่มต้นยังเว้นว่างเพื่อให้ผู้ดูแลใส่ทีมตามผังที่คณะกรรมการยืนยัน/g,
  'แสดงสายการแข่งขันตามข้อมูลที่จัดไว้ ผู้ชนะจะถูกส่งต่อไปยังรอบถัดไปตามผังที่กำหนด โปรดตรวจสอบคู่แข่งขันก่อนบันทึกผล');
// Insert a harmless JSX comment next to the exact patched condition.
updated = updated.replace('{gender === "หญิง" && currentKnockoutMatches.length === 0 ?', '{' + marker + '}\n        {gender === "หญิง" && currentKnockoutMatches.length === 0 ?');
if (updated === original || !updated.includes(marker)) throw new Error('STOP: no verified change.');
const backup = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rov-female-ui-')), 'page.tsx');
fs.writeFileSync(backup, original, 'utf8');
fs.writeFileSync(file, updated, 'utf8');
console.log('READY: show existing female bracket; hide legacy generate button when male bracket exists.');
console.log('Backup: ' + backup);
