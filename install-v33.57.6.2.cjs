#!/usr/bin/env node
// v33.57.6.3 installer hotfix. Accepts the known v33.57.5 receipt type and backs it up before replacing.
// Exact-source repair for the three files the operator supplied.
// No SQL is run by this installer. It never writes .env.local or other app data.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = process.cwd();
const folder = 'v33.57.6.2-payload';
const files = [
  "src/components/group-sports/GroupSportsDashboard.tsx",
  "src/components/group-sports/SportRegistrationEmbed.tsx",
  "src/components/group-sports/AthleticsSchoolSheet.tsx",
  "src/components/group-sports/AthleticsRelayRosterPicker.tsx",
  "src/lib/group-sports/athletics-relay-roster.ts",
  "src/lib/group-sports/athletics-registration-receipt.ts"
];
const expectedOriginal = {
  "src/components/group-sports/GroupSportsDashboard.tsx": "1b12b987c2f1c8ae7c61c83839e3dba72747b764b83befe299d388fef2c64e68",
  "src/components/group-sports/SportRegistrationEmbed.tsx": "745457f2b829a58e818ed295601a0a8c240093d53d361cacc4f19daa6ae67b2b",
  "src/components/group-sports/AthleticsSchoolSheet.tsx": "006f5bcc5fcae43371321238968f911b9e7940b74d6773b2626c62f918614085",
  "src/lib/group-sports/athletics-registration-receipt.ts": "a4984d4aa9924f0eb6c37e6accc49b0b57910096e076ff4c10e247f930a72625",
};
const expectedPatched = {
  "src/components/group-sports/GroupSportsDashboard.tsx": "7905408d78b02b7ff28e4f05f872d79e0098ced8a638f84ec45fccba3f4846b4",
  "src/components/group-sports/SportRegistrationEmbed.tsx": "f2654df329e8cdf70d854cbcae7011ed429490824374a97622d52258f8e2c7f6",
  "src/components/group-sports/AthleticsSchoolSheet.tsx": "78b7db646c91cddc7ce28ba344d21ea6ac949788f4f9c792e835ee35267d1b87",
  "src/components/group-sports/AthleticsRelayRosterPicker.tsx": "1a38727126c4928e6ed68133c4fc441114e53d1fe137a978f189b2f9f04f73d8",
  "src/lib/group-sports/athletics-relay-roster.ts": "0400a1e87ef0667fd882db8dfa38edb7c2e617dcf42d54d84d373e7fd74598e7",
  "src/lib/group-sports/athletics-registration-receipt.ts": "66d3a3dff36f312a4e7538515f5f7bb63f5bdcea7a254e34ec49bd8aab3bd0ab"
};
function norm(b){return b.toString('utf8').replace(/\r\n/g,'\n');}
function hash(b){return crypto.createHash('sha256').update(norm(b),'utf8').digest('hex');}
function abort(msg){throw Error('STOP: '+msg+'; ไม่มีไฟล์ในโปรเจกต์ถูกเปลี่ยน');}
if (!fs.existsSync(path.join(root,'package.json')) || !fs.existsSync(path.join(root,'src','components','group-sports','GroupSportsDashboard.tsx'))) {
  abort('ต้องรันคำสั่งจากโฟลเดอร์หลัก student-activity-app');
}
const plans=[];
for(const p of files){
 const payload=path.join(root,folder,p), target=path.join(root,p);
 if(!fs.existsSync(payload))abort('ไม่พบไฟล์ Patch '+payload);
 const bytes=fs.readFileSync(payload), h=hash(bytes);
 if(h!==expectedPatched[p])abort('ไฟล์ใน ZIP ผิดจากที่ตรวจสอบ: '+p);
 if(fs.existsSync(target)){
   const before=fs.readFileSync(target), got=hash(before);
   if(got===h){plans.push({p,target,bytes,before,skip:true});continue;}
   if(expectedOriginal[p] && got===expectedOriginal[p]){plans.push({p,target,bytes,before,skip:false});continue;}
   abort('ไฟล์เครื่องคุณเปลี่ยนจากไฟล์ที่ส่งมาแล้ว: '+p+' กรุณาส่งไฟล์ล่าสุดอีกครั้ง');
 }
 if(expectedOriginal[p] && p !== 'src/lib/group-sports/athletics-registration-receipt.ts') abort('ไม่พบไฟล์เดิมที่จำเป็น: '+p);
 plans.push({p,target,bytes,before:null,skip:false});
}
const changes=plans.filter(x=>!x.skip);
if(!changes.length){console.log('v33.57.6.2 already installed; no files changed');process.exit(0);}
// Store backups OUTSIDE the Git repository (same parent as project).
const stamp=new Date().toISOString().replace(/[:.]/g,'-');
const backup=path.join(path.dirname(root),'student-activity-app-backup-v33.57.6.2',stamp);
for(const item of changes){
 if(!item.before) continue;
 const dst=path.join(backup,item.p);
 fs.mkdirSync(path.dirname(dst),{recursive:true});
 fs.writeFileSync(dst,item.before);
}
const written=[];
try{
 for(const item of changes){
   fs.mkdirSync(path.dirname(item.target),{recursive:true});
   const tmp=item.target+'.v335762-tmp';
   fs.writeFileSync(tmp,item.bytes);
   fs.renameSync(tmp,item.target);
   written.push(item);
 }
}catch(error){
 for(const item of written.reverse()){
  try{if(item.before)fs.writeFileSync(item.target,item.before);else fs.unlinkSync(item.target);}catch{}
 }
 throw Error('ติดตั้งไม่สำเร็จและพยายามคืนค่าไฟล์แล้ว: '+String(error));
}
console.log('Applied v33.57.6.2 to '+changes.length+' files ('+plans.filter(p=>p.skip).length+' were already current).');
console.log('Backups: '+backup);
console.log('NEXT: npm run build. Do not run SQL 079 until the build passes and staging DB is tested.');
