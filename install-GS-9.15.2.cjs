'use strict';
// Group Sports 9.15.2 - registration access for competition administrators, no network or SQL.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
process.chdir(__dirname);
const manifest = {"src/components/group-sports/Registration.tsx":[["8aa53b0bd45a639b710ca329d652268274beff1c6284900fc22878dd3df1b293","9800021fed96842867f687761b3650cfa686484fe594bab95233cc1e871fee6b",[[200,201,"    if (ev.late && ev.admin !== true && (ev.first_only !== true || !firstRoster(sc) || count !== 0)) {\n"],[225,226,"            ...(ev.late && ev.admin === true ? [\"เพิ่มเฉพาะรายชื่อใหม่ ระบบจะเก็บรายชื่อ ผลการแข่งขัน เกียรติบัตร และเลขทะเบียนเดิมไว้\"] :\n            ev.late?[\"ส่งได้ครั้งเดียว กรุณาตรวจรายชื่อให้ครบทุกคน เมื่อบันทึกแล้วจะเพิ่มหรือแก้ไขไม่ได้\"]:[]),\n"],[552,552,"  admin: boolean;\n"],[579,580,"    : \"โหลดหรือบันทึกไม่สำเร็จ ตรวจการเชื่อมต่อและการติดตั้ง SQL 82 (GS 9.15.2) แล้วโหลดรายชื่อใหม่ก่อนลองอีกครั้ง\";\n"],[705,705,"function AdminLink() {\n  return <Link prefetch={false} className=\"ml-1 inline-block rounded-lg px-3 py-2 underline\" href=\"/group-sports/admin\">\n    จัดการใบสมัครทั้งหมด (Admin Full Control)\n  </Link>;\n}\n\n// Keep the original sports tools reachable even if the late-roster RPC is unavailable.\n// A dashboard hint, referee assignment, or email alone must never open this fallback.\nfunction AdminToolsFallback({children}:{children:React.ReactNode}) {\n  const [verified,setVerified]=useState(false);\n  const [open,setOpen]=useState(false);\n  useEffect(()=>{\n    let current=true;\n    async function verify() {\n      try {\n        const competition=await supabase.from(\"sports_competitions\").select(\"id\")\n          .eq(\"slug\",\"phayao-secondary-group-sports-2569\").maybeSingle();\n        if(!current||competition.error||!competition.data?.id)return;\n        const check=await supabase.rpc(\"sports_stage3_admin\",{p_comp:competition.data.id});\n        if(current&&!check.error&&check.data===true)setVerified(true);\n      } catch {\n        // No affirmative response means no administrative fallback.\n      }\n    }\n    void verify();\n    return ()=>{current=false};\n  },[]);\n  if(!verified)return null;\n  return <>\n    <section className=\"mb-3 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950\">\n      <p className=\"font-bold\">ยืนยันสิทธิ์แอดมินแล้ว · ฟอร์มเพิ่มชื่อย้อนหลังยังไม่พร้อม</p>\n      <p>หากต้องการเพิ่มชื่อโดยคงเกียรติบัตรเดิม ให้ตรวจ SQL 82 และโหลดสิทธิ์อีกครั้งก่อนบันทึก</p>\n      <button type=\"button\" className=\"mt-2 rounded-lg border border-blue-300 bg-white px-3 py-2\" onClick={()=>setOpen(v=>!v)}>\n        {open?\"ปิดฟอร์มเดิม\":\"เปิดฟอร์มและเครื่องมือเดิมของกีฬา\"}\n      </button>\n      <AdminLink/>\n    </section>\n    {open&&children}\n  </>;\n}\n\n"],[711,713,"  const [originalScope,setOriginalScope]=useState(\"\");\n  const badge=\"GS 9.15.2 · \"+(code||({AT:\"กรีฑา\",ES:\"อีสปอร์ต RoV\"} as Record<string,string>)[sport]||sport);\n"],[722,723,"      setOriginalScope(\"\");\n"],[731,733,"          if(error||!Array.isArray(data)||data.some(e=>typeof e.admin!==\"boolean\" || (e.admin&&!e.official) || (e.late&&!e.admin&&e.first_only!==true)))\n            throw error||new Error(\"Check SQL 82 before using late registration\");\n"],[748,749,"    const message=access.failed?\"ตรวจสิทธิ์ลงทะเบียนไม่ได้ โปรดตรวจการเชื่อมต่อและ SQL 82 (GS 9.15.2)\":\n"],[750,751,"      access.guest?\"ยังไม่พบการเข้าสู่ระบบ\":officialExpected||otherAssignments?\"ไม่พบรุ่นนี้ในสิทธิ์ที่เซิร์ฟเวอร์ส่งกลับ กรุณาตรวจบัญชี บทบาท และรหัสรายการ\":\"ลงทะเบียนในสิทธิ์โรงเรียน\";\n"],[753,753,"      {officialExpected&&!unresolved&&!access.guest&&<AdminToolsFallback key={badge+(eventId||\"\")}>{children}</AdminToolsFallback>}\n"],[756,757,"  const scope=allowed.map(e=>e.id+\":\"+e.official+\":\"+e.late+\":\"+e.admin).join(\",\");\n"],[760,760,"  const admin=allowed.every(e=>e.admin===true && e.official===true);\n"],[763,766,"      {admin?<p>แอดมินการแข่งขัน · จัดการทะเบียนได้ทุกโรงเรียนในรายการนี้</p>:<p>{retrospective?\"ลงทะเบียนย้อนหลัง\":schoolOnly?\"ลงทะเบียนนักกีฬา\":\"กรรมการลงทะเบียนแทนโรงเรียน\"} · {schoolOnly?\"เฉพาะโรงเรียนที่รับผิดชอบ\":\"ตามสิทธิ์ที่ได้รับมอบหมาย\"}</p>}\n      {(admin||schoolAthletics)&&<button type=\"button\" className=\"mt-2 rounded-lg border border-blue-300 bg-white px-3 py-2\" onClick={()=>setOriginalScope(v=>v===scope?\"\":scope)}>\n        {originalScope===scope?(admin?\"กลับไปเพิ่มรายชื่อนักกีฬา\":\"กลับไปลงทะเบียนย้อนหลัง\"):admin?\"เปิดฟอร์มและเครื่องมือเดิมของกีฬา\":\"เปิดฟอร์มปกติสำหรับรายการที่ยังรับสมัคร\"}\n"],[767,767,"      {admin&&<AdminLink/>}\n      {admin&&originalScope===scope&&<p className=\"mt-2\">หากต้องการเพิ่มชื่อหลังปิดผลโดยคงเกียรติบัตรเดิม ให้กลับไปเพิ่มรายชื่อนักกีฬา</p>}\n"],[768,769,"    {(admin||schoolAthletics)&&originalScope===scope?children:<Roster key={scope} events={allowed}/>}\n"],[781,783,"  const firstOnly=ev?.late && ev.admin!==true;\n  const eligible = firstOnly ? schools.filter(firstRoster) : schools;\n  const locked = !!(firstOnly && sc && !firstRoster(sc));\n"],[819,821,"      const selected=events.find(e=>e.id===v);\n      const available=selected?.late && selected.admin!==true ? list.filter(firstRoster) : list;\n"],[849,851,"        {ev.admin ? <>\n          <b>ลงทะเบียนย้อนหลังในสิทธิ์แอดมิน</b>\n          <p>เลือกโรงเรียนเพื่อส่งรายชื่อครั้งแรกหรือเพิ่มนักกีฬาในใบสมัครเดิม กรอกเฉพาะคนที่ยังไม่มีชื่อ</p>\n        </> : <>\n          <b>ลงทะเบียนย้อนหลัง · เฉพาะโรงเรียนที่ยังไม่มีรายชื่อ</b>\n          <p>ส่งรายชื่อได้ครั้งเดียวต่อโรงเรียนและรุ่นการแข่งขัน กรุณากรอกให้ครบทั้งทีมก่อนยืนยัน</p>\n        </>}\n"],[872,873,"              {!firstOnly&&<label className=\"flex items-center gap-2\">\n"],[888,889,"              {firstOnly&&!busy&&schools.length>0&&!eligible.length&&!locked&&(\n"],[958,959,"                  {firstOnly ? \"ส่งรายชื่อนักกีฬาครั้งแรก\" : en ? \"เพิ่มชื่อในใบสมัครเดิม\" : \"สร้างใบรายชื่อใหม่\"}\n"]]]]};
const read = file => fs.readFileSync(file,'utf8');
const sha = text => crypto.createHash('sha256').update(text).digest('hex');
const normalized = s => s.replace(/\r\n/g,'\n').trim();
const backupRoot = '.gs9152-backups';

function stop(reason){throw new Error('STOP: '+reason)}
function preflight(){
  if(!fs.existsSync('package.json'))stop('แตกไฟล์ข้าง package.json ของ student-activity-app ก่อน');
  const pkg = JSON.parse(read('package.json').replace(/^\uFEFF/,''));
  if(pkg.name!=='student-activity-app'||!pkg.dependencies?.sweetalert2) stop('โปรเจกต์ไม่ตรงรุ่นหรือไม่มี sweetalert2 ใน package.json');
}
function planInstall(){
  const jobs=[], problems=[];
  const logo='public/images/group-sports/phulangka-dialog-symbol.webp';
  if(!fs.existsSync(logo)||!fs.statSync(logo).isFile()||!fs.statSync(logo).size)stop('ไม่พบโลโก้ '+logo);
  if(!fs.existsSync('src/app/group-sports/admin/page.tsx'))problems.push('src/app/group-sports/admin/page.tsx');
  const forms={BB:'Basketball',FB:'Football',FS:'Futsal',TT:'TableTennis',ST:'Takraw',VB:'Volleyball',AT:'Athletics',BX:'Boxing',PT:'Petanque',ES:'Esports'};
  for(const [sport,name] of Object.entries(forms)){
    const file=sport==='ES'?'src/app/group-sports/esports/page.tsx':'src/components/group-sports/'+name+'Dashboard.tsx';
    if(!fs.existsSync(file)||!read(file).includes('<Registration sport="'+sport+'"'))problems.push(file);
  }
  for(const [file,versions] of Object.entries(manifest)){

    if(!fs.existsSync(file)||!fs.lstatSync(file).isFile()){problems.push(file);continue;}
    const raw=read(file), source=normalized(raw), hash=sha(source);
    if(versions.some(([,after])=>after===hash))continue;
    const input=versions.find(([before])=>before===hash);
    if(!input){problems.push(file);continue;}
    const [,after,hunks]=input;
    const lines=source.match(/[^\n]*\n|[^\n]+$/g)||[];
    for(const [i,j,body] of [...hunks].reverse())lines.splice(i,j-i,body);
    const result=lines.join('');
    if(sha(result)!==after)stop('ตรวจสอบผลลัพธ์ไม่ผ่าน '+file);
    const lf=raw.replace(/\r\n/g,'\n');
    const patched=lf.slice(0,lf.indexOf(source))+result+lf.slice(lf.indexOf(source)+source.length);
    const next=raw.includes('\r\n')?patched.replace(/\n/g,'\r\n'):patched;
    jobs.push({file,raw,next});
  }
  if(problems.length)stop('โค้ดไม่ตรงกับรุ่นที่ตรวจสอบไว้ ยังไม่ได้แก้ไฟล์ใด ๆ\n'+problems.join('\n'));
  console.log('GS 9.15.2 · ตรวจแล้ว 10 กีฬา ใช้คู่กับ SQL 82B เมื่อได้ READY_9152B');
  for(const j of jobs)console.log('  '+j.file);
  return jobs;
}
function createBackup(jobs){
  const tag='backup-'+Date.now()+'-'+crypto.randomBytes(3).toString('hex');
  const dir=path.join(backupRoot,tag);
  fs.mkdirSync(backupRoot,{recursive:true});
  if(!fs.existsSync(path.join(backupRoot,'.gitignore')))fs.writeFileSync(path.join(backupRoot,'.gitignore'),'*\n',{flag:'wx'});
  fs.mkdirSync(dir);
  const list=[];
  for(const {file,raw,next} of jobs){
    const dest=path.join(dir,file+'.bak');
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.writeFileSync(dest,raw,{flag:'wx'});
    list.push({file,before:sha(raw),after:sha(next)});
  }
  fs.writeFileSync(path.join(dir,'backup.json'),JSON.stringify(list,null,2),{flag:'wx'});
  console.log('Backup:',dir);
  console.log('Undo: node install-GS-9.15.2.cjs --undo '+tag);
}
function planUndo(tag){
  if(!/^backup-\d+-[a-f0-9]{6}$/.test(tag||''))stop('ระบุชื่อ backup ตามที่แสดงตอนติดตั้ง');
  const dir=path.join(backupRoot,tag),list=JSON.parse(read(path.join(dir,'backup.json')));
  const jobs=[];
  for(const {file,before,after} of list){
    if(!Object.hasOwn(manifest,file)||!fs.lstatSync(file).isFile())stop('ไฟล์ไม่ตรงกับชุดสำรอง');
    const raw=read(file),next=read(path.join(dir,file+'.bak'));
    if(sha(next)!==before||!manifest[file].some(([original])=>original===sha(normalized(next))))stop('สำเนาไม่ตรงกับต้นฉบับ '+file);
    if(sha(raw)===before)continue;
    if(sha(raw)!==after)stop('พบการแก้ไขหลังติดตั้ง ยังไม่คืนไฟล์ '+file);
    jobs.push({file,raw,next});
  }
  return jobs;
}
function writeAll(jobs){
  const written=[];
  try{
    for(const j of jobs){
      if(read(j.file)!==j.raw)stop('ไฟล์มีการแก้ไขระหว่างติดตั้ง '+j.file);
      written.push(j);fs.writeFileSync(j.file,j.next);
      if(read(j.file)!==j.next)stop('เขียนไม่สำเร็จ '+j.file);
    }
  }catch(error){
    for(const j of written.reverse()){
      try{fs.writeFileSync(j.file,j.raw);}catch{console.error('โปรดกู้จากสำเนา '+j.file);}
    }
    throw error;
  }
}
try{
  preflight();
  const args=process.argv.slice(2);
  if(args.length && !(args.length===1&&args[0]==='--check') && !(args.length===2&&args[0]==='--undo'))stop('ใช้ --check หรือ --undo backup-...');
  const undo=args[0]==='--undo', check=args[0]==='--check';
  const jobs=undo?planUndo(args[1]):planInstall();
  if(!check && jobs.length){
    if(!undo)createBackup(jobs);
    writeAll(jobs);
  }
  console.log(check?'GS_9152_CHECK_OK':undo?'GS_9152_RESTORED':'GS_9152_READY',jobs.length,check?'files to update':'files updated');
}catch(e){console.error(e.message);process.exitCode=1;}
