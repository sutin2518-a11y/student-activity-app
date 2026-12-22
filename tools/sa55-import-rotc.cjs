// SA55 migration helper: export six legacy Google Sheet tabs to CSV, review --dry-run then --apply.
// Needs installed app dependencies. Run: node --env-file=.env.local tools/sa55-import-rotc.cjs --year=2569 --dir=./rotc-import --dry-run
// Then: node --env-file=.env.local tools/sa55-import-rotc.cjs --year=2569 --dir=./rotc-import --apply
"use strict";
const fs=require("node:fs");const path=require("node:path");const crypto=require("node:crypto");
const args=process.argv.slice(2);
const option=(key,def)=>args.find(a=>a.startsWith(`--${key}=`))?.split("=").slice(1).join("=")||def;
const year=option("year",""); const folder=path.resolve(option("dir","./rotc-import"));
const apply=args.includes("--apply");
const enabled=apply||args.includes("--dry-run");
if(!enabled||!/^25\d{2}$/.test(year)){console.error("ระบุ --year=2569 และ --dry-run หรือ --apply");process.exit(2);}
// RFC 4180 CSV parser: handles comma inside quotes, escaped quotes, embedded newlines, UTF-8 BOM.
function parseCSV(text){
 const rows=[];let row=[],field="",quoted=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='"'){
   if(quoted && text[i+1]==='"'){field+='"';i++;}
   else quoted=!quoted;
  }else if(c===','&&!quoted){row.push(field);field="";}
  else if((c==='\n'||c==='\r')&&!quoted){
   if(c==='\r'&&text[i+1]==='\n')i++;
   row.push(field);if(row.some(v=>v.trim()))rows.push(row);
   row=[];field="";
  }else field+=c;
 }
 if(quoted)throw Error("CSV มีเครื่องหมายอัญประกาศที่ยังไม่ปิด");
 row.push(field);if(row.some(v=>v.trim()))rows.push(row);
 return rows;
}
const read=(file)=>{
 const f=path.join(folder,file+".csv");
 if(!fs.existsSync(f))return [];
 const text=fs.readFileSync(f,"utf8").replace(/^\uFEFF/,"");
 return parseCSV(text).slice(1).map(r=>r.map(x=>String(x??"").trim())).filter(r=>r.some(Boolean));
};
const students=read("StudentList");
const instructors=read("ข้อมูล_ครูรด");
const activities=read("ประกาศกิจกรรม");
const attendances=read("บันทึกการเช็คชื่อ");
const volunteers=read("บันทึกจิตอาสา");
const evaluations=read("บันทึกผลประเมิน");
const company=(raw)=>{const s=String(raw||"").replace(/กองร้อยที่\s*|กองร้อย\s*/g,"").trim();return s==="ทุก"||s==="ทุกกองร้อย"?"ทุกกองร้อย":s;};
const code=v=>v?String(v).trim().padStart(5,"0"):"";
const unit=(v,kind)=>String(v||"").replace(kind==="platoon"?/^หมวด(?:ที่)?\s*/:/^หมู่(?:ที่)?\s*/,"").trim();
const toInt=v=>Number(String(v||"").replace(/,/g,""))||0;
const day=value=>{
  const v=String(value??"").trim();
  if(/^\d{4}-\d{2}-\d{2}/.test(v))return v.slice(0,10);
  let m=v.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
  if(m){const gy=Number(m[3])>=2400?Number(m[3])-543:Number(m[3]);return `${gy}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`;}
  const d=new Date(v);
  return !Number.isNaN(d.getTime())?d.toISOString().slice(0,10):null;
};
const status=(v)=>({"มาปกติ":"PRESENT","ขาด":"ABSENT","ลา":"LEAVE","ป่วย":"SICK"})[v]||null;
const pre=(v)=>({"อนุมัติ":"APPROVED","อนุมัติแล้ว":"APPROVED","อนุมัติให้ทำ":"APPROVED","ไม่อนุมัติ":"REJECTED","รออนุมัติ":"PENDING"})[v]||"PENDING";
const post=(v)=>({"ผ่าน":"PASSED","ผ่านกิจกรรม":"PASSED","ไม่ผ่าน":"FAILED","รอตรวจสอบหลักฐาน":"REVIEW"})[v]||"NOT_SUBMITTED";
const actType=v=>String(v||"").includes("ภายนอก")?"EXTERNAL":"INTERNAL";
const deterministic=(kind,i,row)=>{
  const h=crypto.createHash("sha256").update(JSON.stringify(["sa55",year,kind,i,row])).digest("hex");
  return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20,32)}`;
};
const knownStudents=new Set(students.map(s=>code(s[0])));
const roster=students.map(s=>({academic_year:year,student_code:code(s[0]),full_name:s[1],grade_level:(s[2]||"").replace(/^ม\.\s*/,""),classroom:s[3]||"",class_no:s[4]||"",company:company(s[5]),platoon:unit(s[6],"platoon"),squad:unit(s[7],"squad"),email:`${code(s[0])}@chiangkham.ac.th`}))
 .filter(s=>/^\d{5}$/.test(s.student_code)&&s.full_name);
const teachers=instructors.map(s=>({email:String(s[0]||"").toLowerCase(),name:s[1]||"ครูผู้กำกับ",company:company(s[3]),is_active:true}))
 .filter(s=>s.email.endsWith("@chiangkham.ac.th"));
if(teachers.some(t=>!t.company))throw Error("กรุณาระบุกองร้อยครูทุกคนก่อนนำเข้า");
const emailByName=new Map(teachers.map(t=>[t.name,t.email]));
const eventRows=activities.map((r,i)=>({id:deterministic("activities",i,r),academic_year:year,title:r[1]||"",activity_type:actType(r[2]),
  activity_date:day(r[3]),start_time:(String(r[4]||"").match(/(\d{1,2}:\d{2})/)||[])[1]||null,
  end_time:(String(r[4]||"").match(/\d{1,2}:\d{2}.*?(\d{1,2}:\d{2})/)||[])[1]||null,minutes:Math.max(1,Math.round(toInt(r[5])*60)),
  location:r[6]||"",capacity:Math.max(1,toInt(r[7])),company:"ทุกกองร้อย",status:r[9]==="เปิดรับสมัคร"?"OPEN":"CLOSED",
  created_by:emailByName.get(r[8])||"legacy-import@chiangkham.ac.th"})).filter(r=>r.title&&r.activity_date);
const titleToId=new Map(),duplicates=new Set();
for(const a of eventRows){if(titleToId.has(a.title))duplicates.add(a.title);else titleToId.set(a.title,a.id);}
const volunteerRows=volunteers.map((r,i)=>({id:deterministic("volunteers",i,r),academic_year:year,student_code:code(r[2]),
  company:company(students.find(s=>code(s[0])===code(r[2]))?.[5]||""),activity_id:duplicates.has(r[4])?null:titleToId.get(r[4])||null,
  activity_name:r[4]||"",activity_type:actType(r[1]),location:r[5]||"",activity_date:day(r[6])||day(r[0]),
  minutes_requested:Math.max(1,Math.round(toInt(r[8])*60)),pre_status:pre(r[9]),post_status:post(r[13]),
  minutes_awarded:r[12]?Math.max(0,Math.round(toInt(r[12])*60)):null,
  approver_email:r[10]||null,evaluator_email:r[14]||null,
  legacy_evidence_urls:String(r[11]||"").split(/,\s*/).filter(url=>/^https:\/\/(drive\.google\.com|docs\.google\.com)\//i.test(url))}))
 .filter(v=>knownStudents.has(v.student_code)&&v.activity_name&&v.activity_date);
const uniqueSignups=new Set();
for(const record of volunteerRows){
 if(record.activity_id){
  const key=record.student_code+"|"+record.activity_id;
  if(uniqueSignups.has(key))record.activity_id=null;
  else uniqueSignups.add(key);
 }
}
const groupSessions=new Map();
for(const row of attendances){const keyDate=day(row[0]),keyCode=code(row[1]);if(!keyDate||!knownStudents.has(keyCode)||!status(row[9]))continue;
  const co=company(row[6]),pl=unit(row[7],"platoon"),sq=unit(row[8],"squad");
  const group=[keyDate,co,pl,sq].join("|");
  if(!groupSessions.has(group))groupSessions.set(group,{day:keyDate,company:co,platoon:pl,squad:sq,marks:new Map()});
  groupSessions.get(group).marks.set(keyCode,status(row[9]));
}
console.log(`SA55 year=${year} mode=${apply?"APPLY":"DRY-RUN"} folder=${folder}`);
for(const [label,n] of [["Students",roster.length],["Teachers",teachers.length],["Activities",eventRows.length],["Attendance groups",groupSessions.size],["Volunteers",volunteerRows.length],["Legacy evaluations reference",evaluations.length]])
 console.log(` - ${label}: ${n}`);
if(new Set(roster.map(s=>s.student_code)).size!==roster.length)throw Error("พบนศท. รหัสซ้ำใน StudentList; แก้ CSV ก่อนนำเข้า");
if(volunteers.length!==volunteerRows.length)console.warn(`WARNING: skip ${volunteers.length-volunteerRows.length} volunteer records with invalid/missing student code or date`);
if(attendances.length && !groupSessions.size)console.warn("WARNING: Attendance rows were not parsable; verify original date format");
if(!roster.length)throw Error("ไม่พบ StudentList.csv หรือรายชื่อว่าง กรุณาตรวจโฟลเดอร์ CSV");
if(!apply){console.log("DRY-RUN ONLY: database was not modified.");process.exit(0);}
const {createClient}=require("@supabase/supabase-js");
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!url||!secret)throw Error("ต้องตั้ง NEXT_PUBLIC_SUPABASE_URL และ SUPABASE_SECRET_KEY ใน .env.local");
const db=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
(async()=>{
  const check=await db.from("sa_rotc_config").select("academic_year").eq("id",1).single();
  if(check.error||check.data?.academic_year!==year)throw Error("ปีการศึกษาใน SQL ไม่ตรงกับ --year; กรุณาตรวจ sa_rotc_config ก่อน");
  const upsert=async(table,rows,conflict)=>{
    for(let i=0;i<rows.length;i+=100){
      const batch=rows.slice(i,i+100),r=await db.from(table).upsert(batch,{onConflict:conflict,ignoreDuplicates:true});
      if(r.error)throw Error(`IMPORT ${table} batch ${i}: ${r.error.message}`);
    }
    console.log(`DONE ${table}: ${rows.length}`);
  };
  await upsert("sa_rotc_instructors",teachers,"email");
  await upsert("sa_rotc_students",roster,"academic_year,student_code");
  await upsert("sa_rotc_activities",eventRows,"id");
  await upsert("sa_rotc_volunteers",volunteerRows,"id");
  let completed=0;
  for(const g of groupSessions.values()){
    const existing=await db.from("sa_rotc_sessions").select("id,recorder_email")
      .eq("academic_year",year).eq("session_date",g.day).eq("company",g.company)
      .eq("platoon",g.platoon).eq("squad",g.squad).maybeSingle();
    if(existing.error)throw Error(`ATTENDANCE lookup ${g.day}: ${existing.error.message}`);
    if(existing.data && existing.data.recorder_email!=="legacy-import@chiangkham.ac.th"){
      console.warn(`SKIP already edited attendance: ${g.day}/${g.company}/${g.platoon}/${g.squad}`);
      continue;
    }
    let id=existing.data?.id;
    if(!id){
      const created=await db.from("sa_rotc_sessions").insert({academic_year:year,session_date:g.day,
        company:g.company,platoon:g.platoon,squad:g.squad,
        recorder_email:"legacy-import@chiangkham.ac.th"}).select("id").single();
      if(created.error)throw Error(`ATTENDANCE session ${g.day}: ${created.error.message}`);
      id=created.data.id;
    }
    const rows=[...g.marks.entries()].map(([student_code,status])=>({session_id:id,academic_year:year,student_code,status}));
    await upsert("sa_rotc_attendance",rows,"session_id,student_code");
    completed++;
  }
  console.log(`SA55 imported ${completed} attendance sessions. Verify counts in Supabase before opening to users.`);
})().catch(err=>{console.error("IMPORT STOPPED:",err.message);process.exitCode=1;});
