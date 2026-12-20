#!/usr/bin/env node
// SA-43A.2.2: visibility/contrast fix, no DB writes or permission changes.
// Self-contained: no patch-files directory required.
'use strict';
const fs=require('fs');
const path=require('path');
const crypto=require('crypto');
const manifest={"version":"SA-43A.2.2","changes":[{"file":"src/app/admin/volunteer/page.tsx","rules":[{"before":"className=\"rounded-xl bg-rose-700 text-white px-4 py-2 text-sm\" href=\"/teacher/volunteer\"","after":"className=\"rounded-xl bg-rose-700 text-white px-4 py-2 text-sm\" style={{backgroundColor:\"#9f1239\",color:\"#ffffff\"}} href=\"/teacher/volunteer\""},{"before":"className=\"rounded-xl bg-orange-600 text-white px-4 py-2 text-sm\" href=\"/admin/volunteer-special\"","after":"className=\"rounded-xl bg-orange-600 text-white px-4 py-2 text-sm\" style={{backgroundColor:\"#c2410c\",color:\"#ffffff\"}} href=\"/admin/volunteer-special\""},{"before":"className={`rounded-xl px-3 py-2 text-sm ${status===s?\"bg-rose-700 text-white\":\"bg-slate-100\"}`}","after":"className={`rounded-xl px-3 py-2 text-sm ${status===s?\"bg-rose-700 text-white\":\"bg-slate-100\"}`} style={status===s?{backgroundColor:\"#9f1239\",color:\"#ffffff\"}:{backgroundColor:\"#f1f5f9\",color:\"#0f172a\"}}"},{"before":"className={`rounded-lg px-3 py-2 text-sm ${source===\"new\"?\"bg-slate-800 text-white\":\"bg-slate-100\"}`}","after":"className={`rounded-lg px-3 py-2 text-sm ${source===\"new\"?\"bg-slate-800 text-white\":\"bg-slate-100\"}`} style={source===\"new\"?{backgroundColor:\"#1e293b\",color:\"#ffffff\"}:{backgroundColor:\"#f1f5f9\",color:\"#0f172a\"}}"},{"before":"className={`rounded-lg px-3 py-2 text-sm ${source===\"legacy\"?\"bg-slate-800 text-white\":\"bg-slate-100\"}`}","after":"className={`rounded-lg px-3 py-2 text-sm ${source===\"legacy\"?\"bg-slate-800 text-white\":\"bg-slate-100\"}`} style={source===\"legacy\"?{backgroundColor:\"#1e293b\",color:\"#ffffff\"}:{backgroundColor:\"#f1f5f9\",color:\"#0f172a\"}}"},{"before":"className=\"rounded-lg bg-green-600 text-white px-3 py-2 text-xs disabled:opacity-50\"","after":"className=\"rounded-lg bg-green-600 text-white px-3 py-2 text-xs disabled:opacity-50\" style={{backgroundColor:\"#15803d\",color:\"#ffffff\"}}"},{"before":"colSpan={6}>ไม่พบรายการในสถานะนี้</td>","after":"colSpan={6}>{status===\"PENDING\"?\"ยังไม่มีคำขอรออนุมัติ — กิจกรรมที่ครูบันทึกให้จะแสดงในแท็บอนุมัติแล้ว\":\"ไม่พบรายการในสถานะนี้\"}</td>"}]},{"file":"src/app/teacher/volunteer/page.tsx","rules":[{"before":"className=\"rounded-lg bg-green-600 text-white px-3 py-2 text-sm\"","after":"className=\"rounded-lg bg-green-600 text-white px-3 py-2 text-sm\" style={{backgroundColor:\"#15803d\",color:\"#ffffff\"}}"}]},{"file":"src/app/volunteer/page.tsx","rules":[{"before":"className=\"w-full rounded-xl bg-rose-700 py-3 text-white font-semibold disabled:opacity-50\"","after":"className=\"w-full rounded-xl bg-rose-700 py-3 text-white font-semibold disabled:opacity-50\" style={{backgroundColor:\"#9f1239\",color:\"#ffffff\"}}"},{"before":">{error} <button className=\"underline ml-2\" onClick={()=>void load()}>ลองใหม่</button></div>","after":">{error}{error.includes(\"เฉพาะนักเรียน\")&&<p className=\"mt-2 text-sm\">หน้านี้ใช้กับบัญชีนักเรียนที่เชื่อมทะเบียนกลางเท่านั้น หากเข้าสู่ระบบด้วยบัญชีแอดมิน ให้บันทึกกิจกรรมผ่านหน้าจัดการของแอดมินแทน โดยไม่ใช้บัญชีนักเรียนอื่นแทนตัวเอง <a className=\"ml-1 underline font-semibold\" href=\"/admin/volunteer\">ไปหน้าจัดการแอดมิน</a></p>} <button className=\"underline ml-2\" onClick={()=>void load()}>ลองใหม่</button></div>"}]},{"file":"src/components/sa43/SocialGroupAttendanceForm.tsx","rules":[{"before":"className=\"w-full rounded-xl bg-rose-700 text-white py-3 font-semibold disabled:opacity-40\"","after":"className=\"w-full rounded-xl bg-rose-700 text-white py-3 font-semibold disabled:opacity-40\" style={{backgroundColor:\"#9f1239\",color:\"#ffffff\"}}"}]},{"file":"src/app/admin/volunteer-reports/page.tsx","rules":[{"before":"className=\"rounded-xl bg-rose-700 px-5 py-3 text-white text-sm disabled:opacity-50\"","after":"className=\"rounded-xl bg-rose-700 px-5 py-3 text-white text-sm disabled:opacity-50\" style={{backgroundColor:\"#9f1239\",color:\"#ffffff\"}}"}]}]};
const root=process.cwd();
const backupDir=path.join(root,'.sa43-backups','SA-43A.2.2-visibility');
const args=process.argv.slice(2);
const mode=args.includes('--apply')?'apply':args.includes('--verify')?'verify':args.includes('--rollback')?'rollback':'check';
function sha(s){return crypto.createHash('sha256').update(s).digest('hex');}
function target(name){const target=path.resolve(root,name);if(!target.startsWith(root+path.sep))throw Error('Invalid path');return target;}
function buildPlan(){
  const plan=[];
  for(const item of manifest.changes){
    const dst=target(item.file);
    if(!fs.existsSync(dst))throw Error('ไม่พบไฟล์บนเครื่อง: '+item.file+' (SA-43A.2.1 ต้องติดตั้งก่อน)');
    const before=fs.readFileSync(dst,'utf8');let next=before;
    for(const rule of item.rules){
      if(next.includes(rule.after))continue;
      const n=next.split(rule.before).length-1;
      if(n===1){next=next.replace(rule.before,rule.after);continue;}
      throw Error('หยุดเพื่อป้องกันเขียนทับไฟล์ที่แก้เอง: '+item.file+' (anchor mismatch)');
    }
    plan.push({file:item.file,dst,before,next,changed:before!==next});
  }
  return plan;
}
function status(plan){console.log('SA-43A.2.2 — '+mode);for(const p of plan){console.log((p.changed?'ต้องปรับ':'ผ่านแล้ว')+'  '+p.file);}console.log('ไม่แก้ SQL, API หรือข้อมูล Supabase');}
function apply(plan){
 const changes=plan.filter(p=>p.changed);if(!changes.length){console.log('ติดตั้งอยู่แล้ว ไม่ต้องทำซ้ำ');return;}
 if(fs.existsSync(path.join(backupDir,'manifest.json')))throw Error('พบโฟลเดอร์สำรองชุดเดิมแล้ว กรุณาตรวจสอบก่อนติดตั้งใหม่');
 fs.mkdirSync(backupDir,{recursive:true});
 const snapshots=changes.map((p,i)=>({file:p.file,backup:`backup-${i}.txt`,beforeSha:sha(p.before),afterSha:sha(p.next)}));
 for(const [i,p] of changes.entries())fs.writeFileSync(path.join(backupDir,`backup-${i}.txt`),p.before,'utf8');
 fs.writeFileSync(path.join(backupDir,'manifest.json'),JSON.stringify(snapshots,null,2),'utf8');
 const changed=[];
 try{
   for(const p of changes){fs.writeFileSync(p.dst,p.next,'utf8');changed.push(p);}
 }catch(error){for(const p of changed.reverse())fs.writeFileSync(p.dst,p.before,'utf8');throw error;}
 console.log(`สำเร็จ ปรับ ${changes.length} ไฟล์ พร้อมสำรองก่อนแก้: ${backupDir}`);
}
function rollback(){
 const p=path.join(backupDir,'manifest.json');if(!fs.existsSync(p))throw Error('ไม่พบข้อมูลสำรอง SA-43A.2.2');
 const snapshots=JSON.parse(fs.readFileSync(p,'utf8'));
 for(const s of snapshots){const dst=target(s.file);if(!fs.existsSync(dst)||sha(fs.readFileSync(dst,'utf8'))!==s.afterSha)throw Error('ไฟล์มีการแก้เพิ่มภายหลัง จึงหยุดย้อนกลับ: '+s.file);}
 for(const s of snapshots){fs.writeFileSync(target(s.file),fs.readFileSync(path.join(backupDir,s.backup),'utf8'),'utf8');}
 console.log('ย้อนกลับสำเร็จ '+snapshots.length+' ไฟล์ โดยไม่ลบข้อมูลฐาน');
}
try{
 if(mode==='rollback')rollback();
 else{const plan=buildPlan();status(plan);
 if(mode==='apply')apply(plan);
 else if(mode==='verify'&&plan.some(p=>p.changed))throw Error('ยังไม่ได้ติดตั้งบางจุด ให้รัน --apply');
 }
}catch(e){console.error('❌ '+(e instanceof Error?e.message:String(e)));process.exitCode=1;}
