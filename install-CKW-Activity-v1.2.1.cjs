#!/usr/bin/env node
/** CKW Activity v1.2.1: unobstructed attendance save action + cold-load timings. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = process.cwd();
const action = process.argv[2] || '--check';
const changes = [
  'src/app/ckw-activity/work/[task]/page.tsx',
  'src/app/api/teacher/uniform-attendance/route.ts',
];
const backupDir = path.resolve(root, '..', '.ckw-activity-v12-backup');
const manifestPath = path.join(backupDir, 'manifest.json');
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
function fail(msg) { throw new Error(msg); }
function read(rel) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) fail(`ไม่พบไฟล์: ${rel} (ต้องติดตั้ง PWA v1.1 และ Performance v1 ก่อน)`);
  return fs.readFileSync(file, 'utf8');
}
function eolOf(s) { return s.includes('\r\n') ? '\r\n' : '\n'; }
function normalize(s) { return s.replace(/\r\n/g, '\n'); }
// Allow a UTF-8 BOM, blank lines, or comments before the directive. Next.js
// requires the directive before imports or any executable statement.
function validClientDirective(s) {
  return /^\uFEFF?(?:\s|\/\/[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)*["']use client["']\s*;?/.test(s);
}
function patchUI(src) {
  const marker = 'CKW-V1.2-WORK-NAV-REMOVED';
  if (src.includes(marker)) return src;
  if (!validClientDirective(src)) fail('ไม่พบ "use client" ในตำแหน่งคำสั่งแรกของหน้า PWA (หากมี import มาก่อน ให้ย้าย "use client" ขึ้นก่อน import)');
  const nav = /\s*<nav\s+aria-label="เมนู CKW Activity"[\s\S]*?<\/nav>/g;
  const matches = src.match(nav) || [];
  if (matches.length !== 1) fail(`ต้องพบแถบนำทางของ PWA หนึ่งชุด พบ ${matches.length} ชุด; หยุดเพื่อตรวจสอบ`);
  if (!src.includes('ckw-mobile-work') || !src.includes('CkwActivityTaskContent')) fail('ไม่พบโครงสร้างหน้าแอปที่คาดไว้');
  return src.replace(nav, `\n      {/* ${marker}: หน้าทำงานใช้ปุ่มบันทึกเดิมที่ยึดล่างจอ และปุ่มกลับแอปที่หัวหน้า */}`);
}
function patchApi(src) {
  if (src.includes('CKW-V1.2-SERVER-TIMING')) return src;
  const begin = 'export async function GET(req: NextRequest) {';
  const end = 'export async function POST(req: NextRequest) {';
  const idx = src.indexOf(begin), stop = src.indexOf(end);
  if (idx < 0 || stop <= idx || src.indexOf(begin, idx+1) >= 0) fail('ไม่พบ GET และ POST เดิมตามที่คาดไว้');
  const pre = src.slice(0, idx), post = src.slice(stop);
  let get = src.slice(idx, stop);
  const anchor = '    const ctx = await context(req);';
  if (get.split(anchor).length !== 2) fail('รูปแบบ context ใน GET แตกต่าง; หยุดเพื่อตรวจสอบ');
  get = get.replace(anchor, `    // CKW-V1.2-SERVER-TIMING: วัดเวลาแยกส่วนสิทธิ์และข้อมูล โดยไม่แก้ Query หรือสิทธิ์\n    const started = performance.now();\n    const ctx = await context(req);\n    const contextMs = performance.now() - started;\n    const timedReply = (body: unknown) => {\n      const response = reply(body);\n      const dataMs = Math.max(0, performance.now() - started - contextMs);\n      response.headers.set(\"Server-Timing\", \`context;dur=\${contextMs.toFixed(1)}, data;dur=\${dataMs.toFixed(1)}\`);\n      return response;\n    };`);
  const count = (get.match(/return reply\(/g) || []).length;
  if (count !== 3) fail(`ใน GET คาดว่าจะมี reply สามตำแหน่ง แต่พบ ${count}; หยุดเพื่อตรวจสอบ`);
  get = get.replace(/return reply\(/g,'return timedReply(');
  return pre + get + post;
}
function plan() {
  if (!fs.existsSync(path.join(root, 'package.json'))) fail('เปิด Terminal ในโฟลเดอร์หลัก student-activity-app ก่อน');
  return changes.map(rel => {
    const original = read(rel), eol = eolOf(original), norm = normalize(original);
    const changed = (rel.includes('/ckw-activity/') ? patchUI(norm) : patchApi(norm)).replace(/\n/g,eol);
    return {rel,original,changed,status:original===changed?'already-patched':'ready-to-patch'};
  });
}
function restore() {
  if (!fs.existsSync(manifestPath)) fail('ไม่พบไฟล์สำรองของแพตช์นี้');
  const manifest = JSON.parse(fs.readFileSync(manifestPath,'utf8'));
  for(const item of manifest.files) {
    if (sha(fs.readFileSync(path.join(root,item.rel))) !== item.postHash) fail(`${item.rel} มีการแก้หลังติดตั้ง หยุด Rollback เพื่อรักษาการแก้ไขนั้น`);
  }
  for(const item of manifest.files) {
    fs.copyFileSync(path.join(backupDir, item.rel), path.join(root,item.rel));
  }
  console.log('ROLLBACK PASS; เรียก npm run build เพื่อตรวจผล');
}
try {
  if (action==='--rollback') {restore(); process.exit(0);}
  if (!['--check','--apply','--verify','--test'].includes(action)) fail('ใช้ --check | --apply | --verify | --test | --rollback');
  const files = plan();
  if (action==='--check') {
    files.forEach(f=>console.log(`${f.status}  ${f.rel}`));
    console.log('CHECK PASS — ไม่ได้แก้ไฟล์'); process.exit(0);
  }
  if (action==='--verify' || action==='--test') {
    if (files.some(f=>f.status!=='already-patched')) fail('แพตช์ยังไม่ครบ; ต้อง --apply ก่อน');
    if (action==='--test') {
      const ui=normalize(files[0].original), api=normalize(files[1].original);
      if (ui.includes('<nav aria-label="เมนู CKW Activity"')) fail('ยังมีแถบนำทางบังปุ่มบันทึก');
      if (!ui.includes('Suspense') || !validClientDirective(ui)) fail('หน้า PWA client / Suspense ไม่ถูกต้อง');
      if (!api.includes('response.headers.set("Server-Timing"')) fail('ไม่มีตัววัดเวลา API');
      if (!api.includes('return reply({ status: "SAVED"')) fail('ส่วน POST บันทึกถูกแก้โดยไม่ตั้งใจ');
    }
    console.log(`${action==='--test'?'TEST':'VERIFY'} PASS (ตรวจซอร์ส; ต้อง npm run build เพิ่ม)`);
    process.exit(0);
  }
  if (files.every(f=>f.status==='already-patched')) {console.log('ติดตั้งแล้ว ไม่ต้องแก้ซ้ำ');process.exit(0);}
  if (fs.existsSync(manifestPath)) fail('มีสำเนาสำหรับการติดตั้งครั้งก่อนแล้ว ให้ตรวจหรือย้ายสำเนาก่อนติดตั้งซ้ำ');
  fs.mkdirSync(backupDir,{recursive:true});
  const manifest = {installedAt: new Date().toISOString(),files:[]};
  for (const item of files) {
    if (item.status==='already-patched') continue;
    const dest=path.join(backupDir,item.rel);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.writeFileSync(dest,item.original);
    manifest.files.push({rel:item.rel,postHash:sha(item.changed)});
  }
  // All edits prepared before any original is overwritten; source-only, no database changes.
  try {
    for (const item of files) if (item.status!=='already-patched') fs.writeFileSync(path.join(root,item.rel),item.changed);
    fs.writeFileSync(manifestPath,JSON.stringify(manifest,null,2));
  } catch(e) {
    for (const item of manifest.files) fs.copyFileSync(path.join(backupDir,item.rel),path.join(root,item.rel));
    throw e;
  }
  console.log(`APPLY PASS — แก้ ${manifest.files.length} ไฟล์; สำรองนอกโปรเจกต์ ${backupDir}`);
} catch(e) { console.error('STOPPED:',e.message);process.exit(1); }
