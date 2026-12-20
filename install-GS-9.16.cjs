'use strict';
// GS 9.16 web-only installer. Does not connect to Supabase or run SQL.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const project = process.cwd();
const target = path.join(project, 'src','components','group-sports','SportsAdminFullControl.tsx');
const patch = path.join(__dirname, 'patch-files','SportsAdminFullControl.tsx');
const root = path.join(project,'.gs916-backups');
const expected = '89416954c148842533e2f22d4489f78e5027fa47e1379ae6305727e858e60a65';
const patched = 'c521820f837400552ba6c43946f7e76e877ddc45b956def32fa37279f7073020';
const checksum = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const cmd=process.argv[2]||'--apply';
const info = s => process.stdout.write(s+'\n');
try {
 if (!fs.existsSync(target)) throw new Error('STOP: ไม่พบ SportsAdminFullControl.tsx ในโฟลเดอร์โปรเจกต์');
 if (!fs.existsSync(patch) || checksum(patch)!==patched) throw new Error('STOP: แพตช์ไม่ครบหรือไฟล์เสีย');
 const current=checksum(target);
 if (cmd==='--check') {
  if (current===expected) info('GS916_CHECK_OK 1 file to update');
  else if(current===patched) info('GS916_ALREADY_INSTALLED');
  else throw new Error('STOP: ไฟล์หน้าแอดมินเปลี่ยนจากเวอร์ชันที่ตรวจไว้ ป้องกันการเขียนทับ');
 } else if(cmd==='--undo') {
  const pointer=path.join(root,'latest.json');
  if(!fs.existsSync(pointer)) throw new Error('STOP: ไม่พบสำเนาสำหรับย้อนกลับ');
  const meta=JSON.parse(fs.readFileSync(pointer,'utf8'));
  const back=path.join(root,meta.folder,'SportsAdminFullControl.tsx');
  if(!fs.existsSync(back) || checksum(back)!==expected) throw new Error('STOP: สำเนาก่อนแก้ไขไม่ถูกต้อง');
  if(current!==patched) throw new Error('STOP: ไฟล์หน้าแอดมินเปลี่ยนแล้ว ไม่ย้อนทับการแก้ไขใหม่');
  fs.copyFileSync(back,target);info('GS916_UNDO_OK 1 file restored');
 } else if(cmd==='--apply') {
  if (current===patched) {info('GS916_ALREADY_INSTALLED');process.exit(0);}
  if (current!==expected) throw new Error('STOP: SHA256 ของไฟล์เดิมไม่ตรง ห้ามเขียนทับ');
  fs.mkdirSync(root,{recursive:true});
  const folder=`backup-${new Date().toISOString().replace(/[:.]/g,'-')}`;
  const saved=path.join(root,folder);fs.mkdirSync(saved);
  fs.copyFileSync(target,path.join(saved,'SportsAdminFullControl.tsx'));
  fs.writeFileSync(path.join(root,'latest.json'),JSON.stringify({folder,sha256:expected},null,2));
  fs.copyFileSync(patch,target);
  if(checksum(target)!==patched) { fs.copyFileSync(path.join(saved,'SportsAdminFullControl.tsx'),target);throw new Error('STOP: ติดตั้งไม่สมบูรณ์ คืนไฟล์เดิมแล้ว'); }
  info('GS916_READY 1 file updated');
  info('Backup: '+saved);
 } else throw new Error('ใช้ --check, --apply หรือ --undo เท่านั้น');
} catch(e) { console.error(e.message);process.exitCode=1; }
