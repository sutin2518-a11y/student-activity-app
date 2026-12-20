/** SA-43A.1 guarded patch installer (no dependencies). */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const ROOT=process.cwd(),PAYLOAD=path.join(__dirname,'patch-files'),BACKUPS=path.join(ROOT,'.sa43a-backups');
const TARGETS=[
  ['src/app/api/sa43-volunteer/route.ts',null],
  ['src/lib/sa43-volunteer-client.ts',null],
  ['src/app/volunteer/page.tsx','2e5e89b0557c53086cfcd0971c0635af0395ee684d4b47b2bb1e7ed937706663'],
  ['src/app/teacher/volunteer/page.tsx','1bd80ec1f58edbe2de54563be6b06e5117a5a0798469bfa0aa827eb69df1a513'],
  ['src/app/admin/volunteer/page.tsx','5fba82d5b30356f96d327c680965a8491fdfc6923f09c5dfbd16fe55eefc9586'],
  ['src/app/admin/volunteer-reports/page.tsx','ed2833bb3dd7231f73ed529a7836f7c52773f64b420d4984f598105fff362fb6'],
];
const sha=d=>crypto.createHash('sha256').update(d).digest('hex');
const digest=f=>fs.existsSync(f)?sha(fs.readFileSync(f)):null;
const safePath=p=>path.join(ROOT,p);
const readManifest=()=>{const p=path.join(BACKUPS,'latest.json');if(!fs.existsSync(p))throw Error('ไม่พบ manifest สำหรับย้อนกลับ');return JSON.parse(fs.readFileSync(p,'utf8'));};
function check(){
 if(!fs.existsSync(path.join(ROOT,'package.json')))throw Error('ต้องรันคำสั่งในโฟลเดอร์ student-activity-app (มี package.json)');
 let unexpected=0,done=0;
 for(const [rel,original] of TARGETS){
   const expected=digest(path.join(PAYLOAD,rel));if(!expected)throw Error('ไฟล์แพตช์ไม่ครบ: '+rel);
   const existing=digest(safePath(rel));let state;
   if(existing===expected){state='ติดตั้งแล้ว';done++;}
   else if(existing===original){state='พร้อมติดตั้ง';}
   else if(existing===null&&original===null){state='ไฟล์ใหม่';}
   else{unexpected++;state='ต่างจากต้นฉบับ—หยุดก่อนทับ';}
   console.log(`[${state}] ${rel}`);
 }
 if(unexpected)throw Error('ไม่ติดตั้ง เพราะพบโค้ดต่างจากรุ่นอ้างอิง '+unexpected+' ไฟล์ (ป้องกันการทับงานที่แก้ไว้)');
 return done===TARGETS.length;
}
function apply(){
 const complete=check();if(complete){console.log('SA-43A ติดตั้งอยู่แล้ว ไม่เขียนไฟล์ซ้ำ');return;}
 const files=TARGETS.map(([rel])=>({rel,original:digest(safePath(rel)),patched:digest(path.join(PAYLOAD,rel))}));
 const dir=path.join(BACKUPS,'run-'+new Date().toISOString().replace(/[:.]/g,'-'));
 fs.mkdirSync(dir,{recursive:true});
 for(const x of files)if(x.original){const to=path.join(dir,x.rel);fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(safePath(x.rel),to);}
 const manifest={patch:'SA-43A.1',backup:dir,files};
 fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(manifest,null,2));
 const written=[];
 try{
   for(const x of files){if(x.original===x.patched)continue;
     const target=safePath(x.rel),tmp=target+'.sa43a.tmp';fs.mkdirSync(path.dirname(target),{recursive:true});
     fs.copyFileSync(path.join(PAYLOAD,x.rel),tmp);fs.renameSync(tmp,target);written.push(x);
   }
   fs.writeFileSync(path.join(BACKUPS,'latest.json'),JSON.stringify(manifest,null,2));
 }catch(e){
   for(const x of written.reverse()){const target=safePath(x.rel);
     if(x.original)fs.copyFileSync(path.join(dir,x.rel),target);
     else fs.unlinkSync(target);
   }
   throw e;
 }
 console.log('SA-43A.1 ติดตั้งครบแล้ว; Backup:',dir);
}
function rollback(){
 const m=readManifest();
 for(const x of m.files){const now=digest(safePath(x.rel));if(now!==x.patched)throw Error('โค้ดถูกแก้เพิ่มเติมหลังติดตั้ง: '+x.rel+' — ไม่ย้อนกลับอัตโนมัติ');}
 for(const x of m.files){const target=safePath(x.rel);if(x.original){const backup=path.join(m.backup,x.rel);if(digest(backup)!==x.original)throw Error('Backup ไม่ตรง hash: '+x.rel);}}
 for(const x of m.files){const target=safePath(x.rel);if(x.original)fs.copyFileSync(path.join(m.backup,x.rel),target);else if(fs.existsSync(target))fs.unlinkSync(target);}
 fs.unlinkSync(path.join(BACKUPS,'latest.json'));
 console.log('คืนไฟล์ก่อนติดตั้ง SA-43A.1 แล้ว (ไม่ยุ่งฐานข้อมูล)');
}
try{
 const cmd=process.argv[2];if(cmd==='--check'){check();}
 else if(cmd==='--apply')apply();else if(cmd==='--rollback')rollback();
 else{console.log('Usage: node install-SA-43A.cjs --check | --apply | --rollback');process.exitCode=2;}
}catch(e){console.error('SA-43A:',e instanceof Error?e.message:e);process.exitCode=1;}
