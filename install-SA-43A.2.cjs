/** SA-43A.2: guarded, code-only installer for projects with SA-43A.1.2 installed. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const ROOT=process.cwd(),P=path.join(__dirname,'patch-files'),BASE=path.join(__dirname,'baseline-SA43A2.json');
const BACKUPS=path.join(ROOT,'.sa43a2-backups');
const SHA=data=>crypto.createHash('sha256').update(data).digest('hex');
const fileHash=f=>fs.existsSync(f)?SHA(fs.readFileSync(f)):null;
function targets(){
  const values=JSON.parse(fs.readFileSync(BASE,'utf8'));
  return Object.entries(values).map(([rel,previous])=>({rel,previous,next:fileHash(path.join(P,rel)),dest:path.join(ROOT,rel)}));
}
function scan(){
  if(!fs.existsSync(path.join(ROOT,'package.json')))throw Error('ให้เปิด Terminal ที่โฟลเดอร์ student-activity-app ซึ่งมี package.json');
  let blocked=0;const state=targets().map(t=>{
    if(!t.next)throw Error('ไฟล์แพตช์ไม่ครบ: '+t.rel);
    const current=fileHash(t.dest);
    const state=current===t.next?'installed':current===t.previous?'ready':'conflict';
    if(state==='conflict')blocked++;
    console.log(`${state==='installed'?'✅':state==='ready'?'🟠':'❌'} [${state}] ${t.rel}`);
    return {...t,current,state};
  });
  if(blocked)throw Error('พบโค้ดไม่ตรงรุ่นอ้างอิง '+blocked+' ไฟล์ (ไม่เขียนทับ); ให้ใช้ Git ตรวจความต่างก่อน');
  return state;
}
function write(target,data){const dir=path.dirname(target);fs.mkdirSync(dir,{recursive:true});const temp=target+'.sa43a2.tmp';try{fs.writeFileSync(temp,data);fs.renameSync(temp,target);}finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}}
function install(){
  const state=scan(),changing=state.filter(t=>t.state==='ready');
  if(!changing.length){console.log('SA-43A.2 ติดตั้งแล้ว');return;}
  const dir=path.join(BACKUPS,'run-'+new Date().toISOString().replace(/[:.]/g,'-'));
  fs.mkdirSync(dir,{recursive:true});
  const manifest={version:'SA-43A.2',backup:dir,files:changing.map(t=>({rel:t.rel,before:t.current,after:t.next}))};
  for(const t of changing)if(t.current){const dest=path.join(dir,t.rel);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(t.dest,dest);}
  fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(manifest,null,2));
  const done=[];
  try{
    for(const t of changing){write(t.dest,fs.readFileSync(path.join(P,t.rel)));done.push(t);}
    fs.mkdirSync(BACKUPS,{recursive:true});
    fs.writeFileSync(path.join(BACKUPS,'latest.json'),JSON.stringify(manifest,null,2));
  }catch(e){for(const t of done.reverse()){if(t.current)write(t.dest,fs.readFileSync(path.join(dir,t.rel)));else if(fs.existsSync(t.dest))fs.unlinkSync(t.dest);}throw e;}
  console.log('✅ SA-43A.2 ติดตั้งโค้ดแล้ว; สำรองใน '+dir);
}
function rollback(){
  const mFile=path.join(BACKUPS,'latest.json');if(!fs.existsSync(mFile))throw Error('ไม่พบข้อมูลสำรอง SA-43A.2');
  const m=JSON.parse(fs.readFileSync(mFile,'utf8'));
  if(m.version!=='SA-43A.2')throw Error('ข้อมูลสำรองไม่ตรงแพตช์');
  for(const f of m.files){
    const dest=path.join(ROOT,f.rel);
    if(fileHash(dest)!==f.after)throw Error('ไฟล์ถูกแก้หลังติดตั้ง หยุดย้อนกลับ: '+f.rel);
    if(f.before&&fileHash(path.join(m.backup,f.rel))!==f.before)throw Error('สำเนาไฟล์ไม่ตรงค่าแฮช: '+f.rel);
  }
  for(const f of m.files){const dest=path.join(ROOT,f.rel);if(f.before)write(dest,fs.readFileSync(path.join(m.backup,f.rel)));else if(fs.existsSync(dest))fs.unlinkSync(dest);}
  fs.unlinkSync(mFile);console.log('✅ คืนโค้ดก่อน SA-43A.2 แล้ว (ไม่แตะฐานข้อมูล)');
}
try{
  switch(process.argv[2]){
    case '--check':scan();break;
    case '--apply':install();break;
    case '--rollback':rollback();break;
    default:console.error('ใช้ node install-SA-43A.2.cjs --check | --apply | --rollback');process.exitCode=2;
  }
}catch(e){console.error('❌ '+(e instanceof Error?e.message:e));process.exitCode=1;}
