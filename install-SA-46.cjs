#!/usr/bin/env node
// SA-46 — Fix club attendance back link to the activity-system homepage.
// No dependencies, no database writes, no authentication changes.
'use strict';
const fs = require('fs');
const path = require('path');
const mode = process.argv[2] || '--check';
const root = process.cwd();
const relative = 'src/app/teacher/club/page.tsx';
const target = path.join(root, ...relative.split('/'));
const backupRoot = path.join(root, '.sa-patch-backups', 'SA-46');
const backup = path.join(backupRoot, 'teacher-club-page.tsx.bak');
const oldLink = 'href={identity?.admin?"/admin/clubs":"/teacher"} onClick={e=>{if(!canLeave())e.preventDefault();}} className="text-xs underline">← กลับเมนูหลัก</Link>';
const newLink = 'href="/" onClick={e=>{if(!canLeave())e.preventDefault();}} className="text-xs underline">← กลับหน้าหลักระบบกิจกรรม</Link>';
const fail = (message) => { console.error('STOP:', message); process.exit(1); };
const load = () => {
  if (!fs.existsSync(target)) fail('ไม่พบ ' + relative + ' กรุณาตรวจโฟลเดอร์โปรเจกต์');
  return fs.readFileSync(target,'utf8');
};
const count = (s,needle) => s.split(needle).length - 1;
function inspect(s){
  const oldCount = count(s,oldLink), newCount = count(s,newLink);
  if(oldCount===1 && newCount===0) return 'ready';
  if(oldCount===0 && newCount===1) return 'installed';
  fail('โค้ดต้นทางต่างจากที่คาดไว้ เพื่อความปลอดภัยไม่เขียนทับ กรุณาส่งภาพ/เนื้อหาบรรทัดปุ่มกลับ');
}
if (!['--check','--apply','--verify','--rollback'].includes(mode)) {
  fail('ใช้คำสั่ง --check, --apply, --verify หรือ --rollback');
}
if (mode === '--rollback') {
  if(!fs.existsSync(backup)) fail('ไม่พบไฟล์สำรอง SA-46');
  const current = load();
  if(inspect(current)!=='installed') fail('ไฟล์ปัจจุบันถูกแก้เพิ่มเติม หยุดเพื่อป้องกันข้อมูลสูญหาย');
  const original = fs.readFileSync(backup,'utf8');
  if(inspect(original)!=='ready') fail('ไฟล์สำรองไม่ตรงรุ่น');
  fs.writeFileSync(target,original,'utf8');
  console.log('ROLLED BACK SA-46 — คืนโค้ดเดิมจากไฟล์สำรอง');
  process.exit(0);
}
const current = load();
const state = inspect(current);
if(mode==='--check') {
  console.log(state==='installed'?'ALREADY INSTALLED SA-46':'READY SA-46 — เปลี่ยนปุ่มกลับจาก /teacher เป็น / เท่านั้น');
  process.exit(0);
}
if(mode==='--verify') {
  if(state!=='installed') fail('SA-46 ยังไม่ได้ติดตั้ง');
  console.log('VERIFIED SA-46 — ปุ่มกลับชุมนุมไปหน้า / พร้อมยืนยันการออกหากยังไม่บันทึก');
  process.exit(0);
}
if(state==='installed') { console.log('ALREADY INSTALLED SA-46');process.exit(0); }
fs.mkdirSync(backupRoot,{recursive:true});
if(fs.existsSync(backup)) {
  if(fs.readFileSync(backup,'utf8')!==current) fail('พบไฟล์สำรองเก่าที่ไม่ตรงรุ่น ไม่เขียนทับ');
} else {
  fs.writeFileSync(backup,current,{flag:'wx'});
}
fs.writeFileSync(target,current.replace(oldLink,newLink),'utf8');
if(inspect(load())!=='installed') fail('การตรวจสอบหลังติดตั้งไม่ผ่าน');
console.log('APPLIED SA-46 — แก้ 1 ลิงก์ใน ' + relative);
