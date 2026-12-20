/** SA-43A.1.1 — scoped Next.js 16 prerender fix, no dependencies */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = process.cwd();
const rel = path.join('src','app','volunteer','page.tsx');
const file = path.join(root,rel);
const backupRoot = path.join(root,'.sa43a-prerender-fix-backups');
const hash = s=>crypto.createHash('sha256').update(s).digest('hex');
const replacements = [
  {
    old:'[day,setDay]=useState(todayThailand()),',
    next:'[day,setDay]=useState(""),[today,setToday]=useState(""),',
  },
  {
    old:'useEffect(()=>{void load();let timeout:',
    next:'useEffect(()=>{const localDay=todayThailand();setToday(localDay);setDay(prev=>prev||localDay);void load();let timeout:',
  },
  {
    old:'max={todayThailand()} value={day}',
    next:'max={today||undefined} value={day}',
  },
];
function occurrences(haystack,needle){return haystack.split(needle).length-1;}
function analyze(s){
  const old = replacements.map(r=>occurrences(s,r.old));
  const next = replacements.map(r=>occurrences(s,r.next));
  if(old.every(n=>n===1)&&next.every(n=>n===0))return 'original';
  if(old.every(n=>n===0)&&next.every(n=>n===1))return 'patched';
  throw Error('ไม่พบรูปแบบโค้ด SA-43A.1 ที่คาดไว้ หรือไฟล์แก้ไขไปบางส่วนแล้ว: หยุดเพื่อไม่เขียนทับงานอื่น');
}
function read(){if(!fs.existsSync(path.join(root,'package.json')))throw Error('ต้องรันในโฟลเดอร์ student-activity-app');if(!fs.existsSync(file))throw Error('ไม่พบไฟล์ '+rel);return fs.readFileSync(file,'utf8');}
function atomicWrite(text){const tmp=file+'.sa43-fix.tmp';try{fs.writeFileSync(tmp,text,'utf8');fs.renameSync(tmp,file);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}}
function check(){const s=read();const state=analyze(s);console.log(state==='patched'?'✅ ติดตั้งแก้ไขแล้ว':'✅ พร้อมติดตั้งแก้ Build — ไม่มีโค้ดที่ขัดกับแพตช์');console.log(rel);return state;}
function apply(){const s=read(),state=analyze(s);if(state==='patched'){console.log('ติดตั้งแล้ว ไม่แก้ไฟล์ซ้ำ');return;}
  const updated=replacements.reduce((s,r)=>s.replace(r.old,r.next),s);
  if(analyze(updated)!=='patched')throw Error('แพตช์ผิดรูปแบบ หยุดก่อนบันทึก');
  const dir=path.join(backupRoot,'run-'+new Date().toISOString().replace(/[:.]/g,'-'));
  fs.mkdirSync(dir,{recursive:true});
  const backup=path.join(dir,'page.tsx');fs.writeFileSync(backup,s,'utf8');
  const manifest={patch:'SA-43A.1.1',path:rel,backup,shaBefore:hash(s),shaAfter:hash(updated)};
  fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(manifest,null,2));
  atomicWrite(updated);
  fs.writeFileSync(path.join(backupRoot,'latest.json'),JSON.stringify(manifest,null,2));
  console.log('✅ SA-43A.1.1 แก้แล้ว 3 จุดในไฟล์เดียว สำรองต้นฉบับที่',backup);
}
function rollback(){const manifestFile=path.join(backupRoot,'latest.json');if(!fs.existsSync(manifestFile))throw Error('ไม่พบข้อมูลสำรองสำหรับย้อนกลับ');
  const manifest=JSON.parse(fs.readFileSync(manifestFile,'utf8'));
  if(manifest.patch!=='SA-43A.1.1'||manifest.path!==rel)throw Error('ข้อมูลสำรองไม่ตรงชุด');
  const current=read();if(hash(current)!==manifest.shaAfter)throw Error('ไฟล์ถูกแก้เพิ่มเติมหลังติดตั้ง จึงไม่ย้อนกลับทับโค้ดใหม่');
  const backup=fs.readFileSync(manifest.backup,'utf8');if(hash(backup)!==manifest.shaBefore)throw Error('ไฟล์สำรองไม่ถูกต้อง');
  atomicWrite(backup);fs.unlinkSync(manifestFile);console.log('✅ คืนไฟล์เดิมแล้ว');
}
try{const cmd=process.argv[2];if(cmd==='--check')check();else if(cmd==='--apply')apply();else if(cmd==='--rollback')rollback();else{console.error('ใช้ --check | --apply | --rollback');process.exitCode=2;}}
catch(e){console.error('❌',e instanceof Error?e.message:e);process.exitCode=1;}
