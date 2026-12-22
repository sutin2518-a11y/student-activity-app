import {NextRequest,NextResponse} from "next/server";
import {rotcActor,requireTeacher,ensureStudent,RotcError,clean,codeOk,companyId,unitId,dateOk,dbResult,type RotcActor} from "@/lib/rotc/server";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const send=(payload:unknown,status=200)=>NextResponse.json(payload,{status,headers:{"Cache-Control":"private, no-store","Vary":"Authorization"}});
const fail=(e:unknown)=> e instanceof RotcError?send({error:e.message},e.status):send({error:"ระบบ นศท. ขัดข้อง กรุณาตรวจสอบการเชื่อมต่อหรือติดต่อผู้ดูแล"},500);
const validMinutes=(n:unknown)=>Number.isInteger(Number(n))&&Number(n)>0&&Number(n)<=6000;
const uuid=(value:unknown)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clean(value));
const nonempty=(value:unknown,max=200)=>clean(value).length>0&&clean(value).length<=max;

async function studentList(actor:RotcActor, page=0, filters:{company?:string,search?:string,platoon?:string,squad?:string}={}){
  requireTeacher(actor,filters.company||undefined);
  const limit=50;
  let q=actor.db.from("sa_rotc_students").select("academic_year,student_code,full_name,grade_level,classroom,class_no,company,platoon,squad,email,created_at",{count:"exact"}).eq("academic_year",actor.year);
  if(actor.company!=="ทุกกองร้อย")q=q.eq("company",actor.company);
  if(filters.company&&filters.company!=="ทุกกองร้อย")q=q.eq("company",filters.company);
  if(filters.platoon)q=q.eq("platoon",filters.platoon);
  if(filters.squad)q=q.eq("squad",filters.squad);
  // Search by code or name while avoiding raw PostgREST filter injection.
  if(filters.search){
    const term=clean(filters.search).replace(/[%,().]/g,"").slice(0,60);
    if(term)q=q.or(`student_code.ilike.%${term}%,full_name.ilike.%${term}%`);
  }
  const r=await q.order("student_code").range(page*limit,page*limit+limit-1);
  return {rows:dbResult(r.data,r.error)||[],total:r.count||0,page};
}
async function checkOwner(actor:RotcActor, code:string){
  ensureStudent(actor,code);
  const row=await actor.db.from("sa_rotc_students").select("*").eq("academic_year",actor.year).eq("student_code",code).maybeSingle();
  const student=dbResult(row.data,row.error);
  if(!student)throw new RotcError("ไม่พบข้อมูล นศท.",404);
  if(actor.role==="teacher")requireTeacher(actor,student.company);
  return student;
}
async function volunteer(actor:RotcActor,id:string){
  if(!uuid(id))throw new RotcError("รหัสรายการไม่ถูกต้อง");
  const r=await actor.db.from("sa_rotc_volunteers").select("*").eq("id",id).eq("academic_year",actor.year).maybeSingle();
  const v=dbResult(r.data,r.error);
  if(!v)throw new RotcError("ไม่พบรายการจิตอาสา",404);
  if(actor.role==="teacher")await checkOwner(actor,v.student_code);
  else ensureStudent(actor,v.student_code);
  return v;
}
async function getBook(actor:RotcActor,code:string){
  const student=await checkOwner(actor,code);
  const [attendance,vols,summary]=await Promise.all([
    actor.db.from("sa_rotc_attendance").select("status,sa_rotc_sessions!inner(session_date)").eq("academic_year",actor.year).eq("student_code",code).order("updated_at",{ascending:false}).limit(300),
    actor.db.from("sa_rotc_volunteers").select("id,activity_name,activity_date,location,activity_type,minutes_requested,pre_status,post_status,minutes_awarded,evidence_paths,legacy_evidence_urls,created_at").eq("academic_year",actor.year).eq("student_code",code).order("created_at",{ascending:false}).limit(300),
    actor.db.rpc("sa_rotc_student_summary",{p_year:actor.year,p_code:code}),
  ]);
  const records=dbResult(attendance.data,attendance.error)||[];
  const volunteerRows=dbResult(vols.data,vols.error)||[];
  const totals=dbResult(summary.data,summary.error)||{};
  const completed=Number(totals.completed)||0;
  return {student,attendance:records,attendanceSummary:totals.attendance||{PRESENT:0,ABSENT:0,LEAVE:0,SICK:0},volunteers:volunteerRows,
    evaluation:{completed,threshold:actor.passActivities,passed:completed>=actor.passActivities,awardedMinutes:Number(totals.awardedMinutes)||0}};
}
function limitPage(raw:unknown){const n=Number(raw);return Number.isInteger(n)&&n>=0&&n<10000?n:0;}

export async function GET(request:NextRequest){
  try{
    const actor=await rotcActor(request);
    const params=request.nextUrl.searchParams;
    const view=params.get("view")||"bootstrap";
    const year=actor.year;
    if(view==="bootstrap")return send({role:actor.role,year,company:actor.company,teacherName:actor.teacherName,
      student:actor.student,passActivities:actor.passActivities});
    if(view==="students"){
      return send(await studentList(actor,limitPage(params.get("page")),{
        company:clean(params.get("company")),search:clean(params.get("search"))}));
    }
    if(view==="attendance"){
      requireTeacher(actor,params.get("company"));
      const day=params.get("day"),company=companyId(params.get("company")),platoon=unitId(params.get("platoon"),"platoon"),squad=unitId(params.get("squad"),"squad");
      if(!dateOk(day)||!company||!platoon||!squad||company==="ทุกกองร้อย")throw new RotcError("กรุณาระบุวันที่ กองร้อย หมวด และหมู่");
      const [students,session]=await Promise.all([
        actor.db.from("sa_rotc_students").select("student_code,full_name,grade_level,classroom,class_no,company,platoon,squad").eq("academic_year",year).eq("company",company).eq("platoon",platoon).eq("squad",squad).order("student_code").limit(500),
        actor.db.from("sa_rotc_sessions").select("id").eq("academic_year",year).eq("session_date",day).eq("company",company).eq("platoon",platoon).eq("squad",squad).maybeSingle(),
      ]);
      const found=dbResult(students.data,students.error)||[];
      const s=dbResult(session.data,session.error);
      let marks:Record<string,string>={};
      if(s?.id){
        const attend=await actor.db.from("sa_rotc_attendance").select("student_code,status").eq("session_id",s.id).limit(500);
        for(const a of dbResult(attend.data,attend.error)||[])marks[a.student_code]=a.status;
      }
      return send({rows:found.map(row=>({...row,status:marks[row.student_code]||"PRESENT"})),existing:Boolean(s)});
    }
    if(view==="activities"){
      let q=actor.db.from("sa_rotc_activities").select("*").eq("academic_year",year);
      if(actor.role==="student")q=q.eq("status","OPEN").in("company",[actor.company,"ทุกกองร้อย"]);
      else if(actor.company!=="ทุกกองร้อย")q=q.in("company",[actor.company,"ทุกกองร้อย"]);
      const r=await q.order("created_at",{ascending:false}).limit(200);
      const rows=dbResult(r.data,r.error)||[];
      const result=await actor.db.rpc("sa_rotc_activity_counts",{p_year:year});
      const counts:Record<string,number>={};
      for(const c of dbResult(result.data,result.error)||[])counts[c.activity_id]=Number(c.registered)||0;
      return send(rows.map((a:any)=>({...a,registered:counts[a.id]||0})));
    }
    if(view==="volunteers"){
      let q=actor.db.from("sa_rotc_volunteers").select("*").eq("academic_year",year);
      if(actor.role==="student")q=q.eq("student_code",actor.studentCode);
      else if(actor.company!=="ทุกกองร้อย")q=q.eq("company",actor.company);
      const status=clean(params.get("status"));
      if(status&&["PENDING","APPROVED","REJECTED"].includes(status))q=q.eq("pre_status",status);
      const result=await q.order("created_at",{ascending:false}).range(limitPage(params.get("page"))*100,limitPage(params.get("page"))*100+99);
      const rows=dbResult(result.data,result.error)||[];
      const codes=[...new Set(rows.map((x:any)=>x.student_code))];
      const names:Record<string,string>={};
      if(codes.length){
        const st=await actor.db.from("sa_rotc_students").select("student_code,full_name").eq("academic_year",year).in("student_code",codes).limit(100);
        (dbResult(st.data,st.error)||[]).forEach((x:any)=>{names[x.student_code]=x.full_name;});
      }
      return send(rows.map((r:any)=>({...r,student_name:names[r.student_code]||r.student_code})));
    }
    if(view==="book"){
      const code=actor.role==="student"?actor.studentCode:clean(params.get("code"));
      if(!codeOk(code))throw new RotcError("กรุณาระบุรหัส นศท. 5 หลัก");
      return send(await getBook(actor,code));
    }
    if(view==="evaluations"){
      requireTeacher(actor);
      const roster=await studentList(actor,limitPage(params.get("page")));
      const codes=roster.rows.map((s:any)=>s.student_code);
      const r=codes.length?await actor.db.rpc("sa_rotc_page_evaluations",{p_year:year,p_codes:codes}):{data:[],error:null};
      const count:Record<string,{completed:number,minutes:number}>={};
      for(const v of dbResult(r.data,r.error)||[])count[v.student_code]={completed:Number(v.completed)||0,minutes:Number(v.minutes)||0};
      return send({...roster,rows:roster.rows.map((s:any)=>({...s,completed:count[s.student_code]?.completed||0,minutes:count[s.student_code]?.minutes||0,
        result:(count[s.student_code]?.completed||0)>=actor.passActivities?"ผ่าน":"ไม่ผ่าน"})),threshold:actor.passActivities});
    }
    if(view==="dashboard"){
      requireTeacher(actor);
      const summary=await actor.db.rpc("sa_rotc_dashboard",{p_year:year,p_company:actor.company});
      return send(dbResult(summary.data,summary.error));
    }
    if(view==="report"){
      requireTeacher(actor);
      const id=clean(params.get("activity"));
      if(!uuid(id))throw new RotcError("เลือกรายการกิจกรรมก่อนออกรายงาน");
      const act=await actor.db.from("sa_rotc_activities").select("*").eq("id",id).eq("academic_year",year).maybeSingle();
      const activity=dbResult(act.data,act.error);
      if(!activity)throw new RotcError("ไม่พบกิจกรรม",404);
      requireTeacher(actor,activity.company);
      let q=actor.db.from("sa_rotc_volunteers").select("student_code,pre_status,post_status,minutes_requested,minutes_awarded").eq("academic_year",year).eq("activity_id",id);
      if(actor.company!=="ทุกกองร้อย")q=q.eq("company",actor.company);
      const v=await q.limit(5000);
      const rows=dbResult(v.data,v.error)||[];
      const codes=[...new Set(rows.map((x:any)=>x.student_code))];
      const names:Record<string,any>={};
      for(let i=0;i<codes.length;i+=100){
        const r=await actor.db.from("sa_rotc_students").select("student_code,full_name,grade_level,classroom,class_no").eq("academic_year",year).in("student_code",codes.slice(i,i+100));
        for(const s of dbResult(r.data,r.error)||[])names[s.student_code]=s;
      }
      return send({activity,rows:rows.map((r:any)=>({...r,...names[r.student_code]}))});
    }
    throw new RotcError("ไม่พบคำขอ",404);
  }catch(error){return fail(error);}
}

export async function POST(request:NextRequest){
  try{
    const actor=await rotcActor(request);
    const body=await request.json();
    const action=clean(body?.action);
    const year=actor.year;
    if(action==="saveStudent"){
      requireTeacher(actor,body.company);
      const code=clean(body.student_code);
      if(!codeOk(code)||!nonempty(body.full_name,160))throw new RotcError("กรุณาระบุรหัส 5 หลักและชื่อ นศท.");
      const prior=await actor.db.from("sa_rotc_students").select("company").eq("academic_year",year).eq("student_code",code).maybeSingle();
      const old=dbResult(prior.data,prior.error);
      if(old)requireTeacher(actor,old.company);
      const payload={academic_year:year,student_code:code,full_name:clean(body.full_name),
        grade_level:clean(body.grade_level).replace(/^ม\.\s*/,"").slice(0,20),classroom:clean(body.classroom).slice(0,20),
        class_no:clean(body.class_no).slice(0,20),company:companyId(body.company),
        platoon:unitId(body.platoon,"platoon").slice(0,20),squad:unitId(body.squad,"squad").slice(0,20),
        email:(clean(body.email)||`${code}@chiangkham.ac.th`).toLowerCase(),updated_at:new Date().toISOString()};
      if(payload.email!==`${code}@chiangkham.ac.th`)throw new RotcError("อีเมล นศท. ต้องตรงกับรหัส 5 หลักของโรงเรียน");
      const r=await actor.db.from("sa_rotc_students").upsert(payload,{onConflict:"academic_year,student_code"});
      dbResult(r.data,r.error);
      return send({ok:true});
    }
    if(action==="deleteStudent"){
      requireTeacher(actor);
      const code=clean(body.code);
      await checkOwner(actor,code);
      const r=await actor.db.from("sa_rotc_students").delete().eq("academic_year",year).eq("student_code",code);
      dbResult(r.data,r.error);
      return send({ok:true});
    }
    if(action==="saveAttendance"){
      requireTeacher(actor,body.company);
      const company=companyId(body.company),platoon=unitId(body.platoon,"platoon"),squad=unitId(body.squad,"squad"),day=clean(body.day);
      if(!dateOk(day)||!company||!platoon||!squad||company==="ทุกกองร้อย"||!Array.isArray(body.marks)||body.marks.length>500)
        throw new RotcError("กรุณาระบุวันและสังกัดให้ถูกต้อง");
      const marks=body.marks.map((r:any)=>({code:clean(r.code),status:clean(r.status)}));
      if(new Set(marks.map((r:any)=>r.code)).size!==marks.length||marks.some((r:any)=>!codeOk(r.code)||!["PRESENT","ABSENT","LEAVE","SICK"].includes(r.status)))
        throw new RotcError("มีรายชื่อหรือสถานะการเช็กชื่อผิดรูปแบบ");
      const result=await actor.db.rpc("sa_rotc_save_attendance",{p_year:year,p_day:day,p_company:company,p_platoon:platoon,p_squad:squad,
        p_recorder:actor.email,p_marks:marks});
      return send({ok:true,saved:dbResult(result.data,result.error)});
    }
    if(action==="saveActivity"){
      requireTeacher(actor,body.company);
      const title=clean(body.title),id=clean(body.id),status=clean(body.status),type=clean(body.activity_type);
      if(!nonempty(title,200)||!dateOk(body.activity_date)||!validMinutes(body.minutes)||!Number.isInteger(Number(body.capacity))||Number(body.capacity)<1||Number(body.capacity)>10000||
        !["INTERNAL","EXTERNAL"].includes(type)||!["OPEN","CLOSED"].includes(status))throw new RotcError("กรุณากรอกข้อมูลกิจกรรมให้ครบถ้วน");
      if(!companyId(body.company))throw new RotcError("กรุณาระบุกองร้อย");
      const payload={academic_year:year,title,activity_type:type,activity_date:clean(body.activity_date),
        start_time:clean(body.start_time)||null,end_time:clean(body.end_time)||null,minutes:Number(body.minutes),
        location:clean(body.location).slice(0,200),capacity:Number(body.capacity),company:companyId(body.company),status,
        updated_at:new Date().toISOString()};
      if(id){
        if(!uuid(id))throw new RotcError("รหัสกิจกรรมไม่ถูกต้อง");
        const old=await actor.db.from("sa_rotc_activities").select("created_by,company").eq("id",id).eq("academic_year",year).maybeSingle();
        const prev=dbResult(old.data,old.error);
        if(!prev)throw new RotcError("ไม่พบกิจกรรม",404);
        requireTeacher(actor,prev.company);
        if(prev.created_by!==actor.email && actor.company!=="ทุกกองร้อย")throw new RotcError("แก้ไขได้เฉพาะกิจกรรมที่ตนเองประกาศ",403);
        const r=await actor.db.from("sa_rotc_activities").update(payload).eq("id",id).eq("academic_year",year);
        dbResult(r.data,r.error);
      }else{
        const r=await actor.db.from("sa_rotc_activities").insert({...payload,created_by:actor.email});
        dbResult(r.data,r.error);
      }
      return send({ok:true});
    }
    if(action==="deleteActivity"){
      requireTeacher(actor);
      const id=clean(body.id);
      if(!uuid(id))throw new RotcError("รหัสกิจกรรมไม่ถูกต้อง");
      const old=await actor.db.from("sa_rotc_activities").select("created_by,company").eq("id",id).eq("academic_year",year).maybeSingle();
      const prev=dbResult(old.data,old.error);
      if(!prev)throw new RotcError("ไม่พบกิจกรรม",404);
      requireTeacher(actor,prev.company);
      if(prev.created_by!==actor.email && actor.company!=="ทุกกองร้อย")throw new RotcError("ลบได้เฉพาะกิจกรรมที่ตนเองประกาศ",403);
      const r=await actor.db.from("sa_rotc_activities").delete().eq("id",id);
      dbResult(r.data,r.error);
      return send({ok:true});
    }
    if(action==="signup"){
      if(actor.role!=="student")throw new RotcError("เฉพาะ นศท. ที่เข้าสู่ระบบ",403);
      const id=clean(body.activityId);
      if(!uuid(id))throw new RotcError("รหัสกิจกรรมไม่ถูกต้อง");
      const r=await actor.db.rpc("sa_rotc_signup",{p_year:year,p_code:actor.studentCode,p_activity:id});
      return send({ok:true,id:dbResult(r.data,r.error)});
    }
    if(action==="selfVolunteer"){
      if(actor.role!=="student")throw new RotcError("เฉพาะ นศท. ที่เข้าสู่ระบบ",403);
      const type=clean(body.activity_type),name=clean(body.activity_name),loc=clean(body.location);
      if(!["INTERNAL","EXTERNAL"].includes(type)||!nonempty(name,200)||!nonempty(loc,200)||!dateOk(body.activity_date)||!validMinutes(body.minutes))
        throw new RotcError("กรอกข้อมูลจิตอาสาไม่ถูกต้อง");
      const r=await actor.db.from("sa_rotc_volunteers").insert({academic_year:year,student_code:actor.studentCode,
        company:actor.company,activity_type:type,activity_name:name,location:loc,activity_date:body.activity_date,
        minutes_requested:Number(body.minutes)});
      dbResult(r.data,r.error);
      return send({ok:true});
    }
    if(action==="approve" || action==="evaluate"){
      requireTeacher(actor);
      const ids=Array.isArray(body.ids)?body.ids.map(clean):[clean(body.id)];
      if(!ids.length||ids.length>100||ids.some((id:string)=>!uuid(id)))throw new RotcError("เลือกรายการไม่ถูกต้อง");
      const status=clean(body.status);
      if(action==="approve"&&!["APPROVED","REJECTED"].includes(status))throw new RotcError("สถานะอนุมัติไม่ถูกต้อง");
      if(action==="evaluate"&&!["PASSED","FAILED"].includes(status))throw new RotcError("ผลตรวจหลักฐานไม่ถูกต้อง");
      if(action==="evaluate"&&!Number.isInteger(Number(body.minutes_awarded)))throw new RotcError("ชั่วโมงจริงต้องเป็นจำนวนนาทีเต็ม");
      if(action==="evaluate"&&(Number(body.minutes_awarded)<0||Number(body.minutes_awarded)>6000))throw new RotcError("จำนวนชั่วโมงจริงไม่ถูกต้อง");
      const rows=await actor.db.from("sa_rotc_volunteers").select("id,student_code,pre_status").eq("academic_year",year).in("id",ids);
      const records=dbResult(rows.data,rows.error)||[];
      if(records.length!==ids.length)throw new RotcError("ไม่พบรายการที่เลือกทั้งหมด",409);
      for(const row of records){
        await checkOwner(actor,row.student_code);
        if(action==="evaluate"&&row.pre_status!=="APPROVED")throw new RotcError("ต้องอนุมัติกิจกรรมก่อนตรวจหลักฐาน",409);
      }
      // Single batch update with server-verified IDs; no direct client access to the table.
      const payload=action==="approve"?{pre_status:status,approver_email:actor.email,updated_at:new Date().toISOString()}:
        {post_status:status,minutes_awarded:Number(body.minutes_awarded),evaluator_email:actor.email,updated_at:new Date().toISOString()};
      const result=await actor.db.from("sa_rotc_volunteers").update(payload).eq("academic_year",year).in("id",ids);
      dbResult(result.data,result.error);
      return send({ok:true,count:ids.length});
    }
    throw new RotcError("คำสั่งไม่ถูกต้อง",404);
  }catch(e){return fail(e);}
}
