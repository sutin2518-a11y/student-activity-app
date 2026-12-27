import {NextRequest,NextResponse} from "next/server";
import {rotcActor,requireTeacher,ensureStudent,RotcError,clean,codeOk,companyId,unitId,dateOk,dbResult,type RotcActor} from "@/lib/rotc/server";

const send=(payload:unknown,status=200)=>NextResponse.json(payload,{status,headers:{"Cache-Control":"private, no-store","Vary":"Authorization"}});
const fail=(e:unknown)=> e instanceof RotcError?send({error:e.message},e.status):send({error:"ระบบ นศท. ขัดข้อง กรุณาตรวจสอบการเชื่อมต่อหรือติดต่อผู้ดูแล"},500);
const validMinutes=(n:unknown)=>Number.isInteger(Number(n))&&Number(n)>0&&Number(n)<=6000;
const uuid=(value:unknown)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clean(value));
const nonempty=(value:unknown,max=200)=>clean(value).length>0&&clean(value).length<=max;

type StudentFilter={grade?:string;company?:string;platoon?:string;squad?:string;search?:string};
type RotcTermProgress={student_code:string;year_passed:boolean;[key:string]:unknown};
type RotcEvaluationOwner={student_code:string;company:string;training_year:number|null};
const studentColumns="academic_year,student_code,full_name,grade_level,classroom,class_no,company,platoon,squad,training_year,email,created_at";
type RotcAudience="ALL"|"COMPANY"|"PLATOON"|"SQUAD"|"INDIVIDUAL"|"YEAR";
const audiences:RotcAudience[]=["ALL","COMPANY","PLATOON","SQUAD","INDIVIDUAL","YEAR"];

function allowedActivity(a:any,student:any):boolean {
  if(!student || (a.company!=="ทุกกองร้อย" && a.company!==student.company))return false;
  const mode=String(a.audience_type|| (a.company==="ทุกกองร้อย"?"ALL":"COMPANY"));
  const company=String(a.audience_company||(a.company!=="ทุกกองร้อย"?a.company:""));
  if(mode==="ALL")return true;
  if(mode==="INDIVIDUAL")return Array.isArray(a.audience_student_codes)&&a.audience_student_codes.includes(student.student_code);
  if(mode==="YEAR")return [1,2,3].includes(Number(a.audience_year)) &&
    Number(student.training_year)===Number(a.audience_year) &&
    (!a.audience_company || a.audience_company==="ทุกกองร้อย" || a.audience_company===student.company);
  if(company!==student.company)return false;
  if(mode==="COMPANY")return true;
  if(String(a.audience_platoon||"")!==String(student.platoon||""))return false;
  return mode==="PLATOON"||(mode==="SQUAD"&&String(a.audience_squad||"")===String(student.squad||""));
}

function scopedStudentQuery(actor:RotcActor,filters:StudentFilter={},withCount=false){
  requireTeacher(actor,actor.isAdmin?undefined:(filters.company||undefined));
  let q=actor.db.from("sa_rotc_students")
    .select(studentColumns,withCount?{count:"exact"}:undefined)
    .eq("academic_year",actor.year);
  if(!actor.isAdmin&&actor.company!=="ทุกกองร้อย")q=q.eq("company",actor.company);
  if(filters.company&&filters.company!=="ทุกกองร้อย")q=q.eq("company",filters.company);
  if(filters.grade)q=q.eq("grade_level",filters.grade);
  if(filters.platoon)q=q.eq("platoon",filters.platoon);
  if(filters.squad)q=q.eq("squad",filters.squad);
  if(filters.search){
    const term=clean(filters.search).replace(/[%,().]/g,"").slice(0,60);
    if(term)q=q.or(`student_code.ilike.%${term}%,full_name.ilike.%${term}%`);
  }
  return q;
}
function readRosterFilter(params:URLSearchParams):StudentFilter{
  const grade=clean(params.get("grade"));
  const company=clean(params.get("company"));
  const platoon=clean(params.get("platoon"));
  const squad=clean(params.get("squad"));
  const search=clean(params.get("search"));
  if([grade,company,platoon,squad].some(v=>v.length>20)||search.length>80)throw new RotcError("ตัวกรองทะเบียนยาวเกินกำหนด");
  return {grade,company,platoon,squad,search};
}
async function studentList(actor:RotcActor,page=0,filters:StudentFilter={}){
  const limit=50;
  const r=await scopedStudentQuery(actor,filters,true).order("student_code").range(page*limit,page*limit+limit-1);
  return {rows:dbResult(r.data,r.error)||[],total:r.count||0,page};
}
async function allScopedStudents(actor:RotcActor,filters:StudentFilter={}){
  const rows:Record<string,any>[]=[];
  const batch=500;
  const max=10000;
  for(let offset=0;offset<=max;offset+=batch){
    const r=await scopedStudentQuery(actor,filters).order("student_code").range(offset,offset+batch-1);
    const page=dbResult(r.data,r.error)||[];
    rows.push(...page);
    if(page.length<batch)return rows;
  }
  throw new RotcError("รายชื่อเกิน 10,000 รายการ กรุณาเลือกตัวกรองให้แคบลง",413);
}
async function checkOwner(actor:RotcActor, code:string){
  ensureStudent(actor,code);
  const row=await actor.db.from("sa_rotc_students").select("*").eq("academic_year",actor.year).eq("student_code",code).maybeSingle();
  const student=dbResult(row.data,row.error);
  if(!student)throw new RotcError("ไม่พบข้อมูล นศท.",404);
  if(actor.role==="teacher"&&!actor.isAdmin)requireTeacher(actor,student.company);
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
  if(actor.role==="teacher"&&!actor.isAdmin&&!actor.evaluationAll&&!actor.evaluationYears.includes(Number(student.training_year)))
    throw new RotcError("ไม่มีสิทธิ์ดูผลกิจกรรมของชั้นปีนี้ กรุณาให้แอดมินกำหนดชั้นปีที่รับผิดชอบ",403);
  const [attendance,vols,summary,termResult]=await Promise.all([
    actor.db.from("sa_rotc_attendance").select("status,sa_rotc_sessions!inner(session_date)").eq("academic_year",actor.year).eq("student_code",code).order("updated_at",{ascending:false}).limit(300),
    actor.db.from("sa_rotc_volunteers").select("id,activity_id,activity_name,activity_date,location,activity_type,minutes_requested,pre_status,post_status,minutes_awarded,evidence_paths,legacy_evidence_urls,created_at").eq("academic_year",actor.year).eq("student_code",code).order("created_at",{ascending:false}).limit(300),
    actor.db.rpc("sa_rotc_student_summary",{p_year:actor.year,p_code:code}),
    actor.db.rpc("sa_rotc_term_progress",{p_year:actor.year,p_codes:[code]}),
  ]);
  const records=dbResult(attendance.data,attendance.error)||[];
  const volunteerRows=dbResult(vols.data,vols.error)||[];
  const totals=dbResult(summary.data,summary.error)||{};
  const completed=Number(totals.completed)||0;
  const termProgress=(dbResult(termResult.data,termResult.error)||[])[0]||null;
  return {student,termProgress,attendance:records,attendanceSummary:totals.attendance||{PRESENT:0,ABSENT:0,LEAVE:0,SICK:0},volunteers:volunteerRows,
    evaluation:{completed,threshold:10,passed:Boolean(termProgress?.year_passed),awardedMinutes:Number(totals.awardedMinutes)||0}};
}
function semesterEvaluationRow(student:Record<string,unknown>,progress:RotcTermProgress,semester:1|2){
  const term_counted=Number(semester===1?progress.term1_counted:progress.term2_counted)||0;
  const term_minutes=Number(semester===1?progress.term1_minutes:progress.term2_minutes)||0;
  const term_passed=(semester===1?progress.term1_passed:progress.term2_passed)===true;
  const term_result=term_passed?"ผ่านเกณฑ์":"ยังไม่ครบเกณฑ์";
  return {...student,...progress,term_counted,term_minutes,term_passed,term_result,result:term_result};
}

function limitPage(raw:unknown){const n=Number(raw);return Number.isInteger(n)&&n>=0&&n<10000?n:0;}

export async function GET(request:NextRequest){
  try{
    const actor=await rotcActor(request);
    const params=request.nextUrl.searchParams;
    const view=params.get("view")||"bootstrap";
    const year=actor.year;
    if(view==="bootstrap")return send({isAdmin:actor.isAdmin,adminScope:actor.adminScope,role:actor.role,year,company:actor.company,teacherName:actor.teacherName,
      student:actor.student,passActivities:5,email:actor.email,evaluationYears:actor.evaluationYears,evaluationAll:actor.evaluationAll});
    if(view==="students"){
      return send(await studentList(actor,limitPage(params.get("page")),readRosterFilter(params)));
    }
    if(view==="studentFilterOptions"){
      requireTeacher(actor);
      const seen=new Set<string>();
      const options:StudentFilter[]=[];
      const batch=500;
      for(let offset=0;offset<10000;offset+=batch){
        let q=actor.db.from("sa_rotc_students").select("student_code,grade_level,company,platoon,squad")
          .eq("academic_year",year);
        if(!actor.isAdmin&&actor.company!=="ทุกกองร้อย")q=q.eq("company",actor.company);
        const r=await q.order("student_code").range(offset,offset+batch-1);
        const page=dbResult(r.data,r.error)||[];
        for(const item of page){
          const unit={grade:String(item.grade_level||""),company:String(item.company||""),platoon:String(item.platoon||""),squad:String(item.squad||"")};
          const key=JSON.stringify(unit);
          if(!seen.has(key)){seen.add(key);options.push(unit);}
        }
        if(page.length<batch)return send({rows:options});
      }
      throw new RotcError("ทะเบียนมีจำนวนมาก กรุณาติดต่อผู้ดูแลเพื่อแบ่งข้อมูลตัวกรอง",413);
    }
    if(view==="studentRosterExport"){
      requireTeacher(actor);
      const rows=await allScopedStudents(actor,readRosterFilter(params));
      return send({rows,total:rows.length,year});
    }
    if(view==="bookCandidates"){
      requireTeacher(actor);
      const term=clean(params.get("q")).replace(/[%,().]/g,"").slice(0,60);
      let q=actor.db.from("sa_rotc_students")
        .select("student_code,full_name,grade_level,classroom,company")
        .eq("academic_year",year);
      if(!actor.isAdmin&&actor.company!=="ทุกกองร้อย")q=q.eq("company",actor.company);
      if(!actor.isAdmin&&!actor.evaluationAll){
        if(!actor.evaluationYears.length)return send({rows:[]});
        q=q.in("training_year",actor.evaluationYears);
      }
      if(term)q=q.or(`student_code.ilike.%${term}%,full_name.ilike.%${term}%`);
      const result=await q.order("student_code").limit(50);
      return send({rows:dbResult(result.data,result.error)||[]});
    }
    if(view==="instructors"){
      requireTeacher(actor);
      if(!actor.isAdmin)throw new RotcError("เฉพาะผู้ดูแลระบบ นศท.",403);
      const r=await actor.db.from("sa_rotc_instructors")
        .select("email,name,company,is_active,training_years,can_view_all_evaluations,created_at")
        .order("name",{ascending:true}).limit(200);
      return send({rows:dbResult(r.data,r.error)||[]});
    }
    if(view==="reviewAudit"){
      requireTeacher(actor);
      if(!actor.isAdmin)throw new RotcError("เฉพาะผู้ดูแลระบบ นศท.",403);
      const id=clean(params.get("id"));
      if(!uuid(id))throw new RotcError("รหัสรายการไม่ถูกต้อง");
      await volunteer(actor,id);
      const r=await actor.db.from("sa_rotc_review_audit")
        .select("id,changed_at,actor_email,reason,before_data,after_data")
        .eq("academic_year",year).eq("volunteer_id",id)
        .order("changed_at",{ascending:false}).limit(50);
      return send({rows:dbResult(r.data,r.error)||[]});
    }
    if(view==="units"){
      requireTeacher(actor);
      const result=await actor.db.rpc("sa_rotc_unit_options",{p_year:year,p_company:actor.isAdmin?"ทุกกองร้อย":actor.company});
      return send(dbResult(result.data,result.error)||[]);
    }
    if(view==="attendance"){
      requireTeacher(actor,actor.isAdmin?undefined:params.get("company"));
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
      return send({rows:found.map(row=>({...row,status:marks[row.student_code]||""})),existing:Boolean(s)});
    }
    if(view==="audienceOptions"){
      requireTeacher(actor);
      const units=new Map<string,{company:string;platoon:string;squad:string}>();
      const students:{student_code:string;full_name:string;grade_level:string;training_year:number|null;company:string;platoon:string;squad:string}[]=[];
      for(let offset=0;offset<10000;offset+=500){
        let q=actor.db.from("sa_rotc_students").select("student_code,full_name,grade_level,training_year,company,platoon,squad")
          .eq("academic_year",year);
        if(!actor.isAdmin&&actor.company!=="ทุกกองร้อย")q=q.eq("company",actor.company);
        const r=await q.order("student_code").range(offset,offset+499);
        const page=dbResult(r.data,r.error)||[];
        for(const st of page){
          students.push({...st,grade_level:String(st.grade_level||""),training_year:[1,2,3].includes(Number(st.training_year))?Number(st.training_year):null});
          const key=[st.company,st.platoon,st.squad].join("|");
          if(!units.has(key))units.set(key,{company:st.company,platoon:st.platoon,squad:st.squad});
        }
        if(page.length<500)return send({units:[...units.values()],students});
      }
      throw new RotcError("ทะเบียนนักเรียนเกินขนาดที่ระบบรองรับ กรุณาติดต่อผู้ดูแล",413);
    }
    if(view==="activities"){
      let q=actor.db.from("sa_rotc_activities").select("*").eq("academic_year",year);
      if(actor.role==="student")q=q.eq("status","OPEN").is("archived_at",null).in("company",[actor.company,"ทุกกองร้อย"]);
      else if(!actor.isAdmin&&actor.company!=="ทุกกองร้อย")q=q.in("company",[actor.company,"ทุกกองร้อย"]);
      const r=await q.order("created_at",{ascending:false}).order("activity_date",{ascending:false}).order("id",{ascending:false}).limit(1000);
      const rows=dbResult(r.data,r.error)||[];
      const result=await actor.db.rpc("sa_rotc_activity_counts",{p_year:year});
      const counts:Record<string,number>={};
      for(const c of dbResult(result.data,result.error)||[])counts[c.activity_id]=Number(c.registered)||0;
      const visible=actor.role==="student"?rows.filter((a:any)=>allowedActivity(a,actor.student)):rows;
      const actorEmailLower=clean(actor.email).toLowerCase();
      return send(visible.map((a:any)=>{
        const canManage=actor.role==="teacher"&&(actor.isAdmin||clean(a.announced_by||a.created_by).toLowerCase()===actorEmailLower);
        return {
          ...a,
          audience_student_codes:canManage?a.audience_student_codes:[],
          can_manage:canManage,
          registered:counts[a.id]||0,
        };
      }));
    }
    if(view==="volunteers"){
      let q=actor.db.from("sa_rotc_volunteers").select("*").eq("academic_year",year);
      if(actor.role==="student")q=q.eq("student_code",actor.studentCode);
      else if(!actor.isAdmin&&actor.company!=="ทุกกองร้อย")q=q.eq("company",actor.company);
      const status=clean(params.get("status"));
      if(["PENDING","APPROVED","REJECTED"].includes(status))q=q.eq("pre_status",status);
      else if(status==="NEEDS_EVIDENCE")q=q.eq("pre_status","APPROVED").in("post_status",["NOT_SUBMITTED","REVIEW"]);
      else if(status==="NOT_SUBMITTED"||status==="REVIEW"||status==="PASSED")q=q.eq("pre_status","APPROVED").eq("post_status",status);
      else if(status==="FAILED")q=q.eq("post_status",status);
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
    if(view==="manageVolunteers"){
      // สำหรับเมนูประเมินจิตอาสาโดยตรง และ เมนูลบจิตอาสารายบุคคล ของ ผกท.
      requireTeacher(actor);
      const page=limitPage(params.get("page"));
      const activityId=clean(params.get("activityId"));
      const companyParam=clean(params.get("company"));
      const stage=clean(params.get("stage")||"ALL");
      const term=clean(params.get("search")).replace(/[%,().]/g,"").slice(0,60);

      let matchedCodes:string[]=[];
      if(term){
        let sq=actor.db.from("sa_rotc_students")
          .select("student_code")
          .eq("academic_year",year);
        if(!actor.isAdmin&&actor.company!=="ทุกกองร้อย")sq=sq.eq("company",actor.company);
        sq=sq.or(`student_code.ilike.%${term}%,full_name.ilike.%${term}%`).limit(300);
        const sRes=await sq;
        matchedCodes=(dbResult(sRes.data,sRes.error)||[])
          .map((x:any)=>clean(x.student_code))
          .filter(codeOk);
      }

      let q=actor.db.from("sa_rotc_volunteers")
        .select("*",{count:"exact"})
        .eq("academic_year",year);

      if(!actor.isAdmin&&actor.company!=="ทุกกองร้อย")q=q.eq("company",actor.company);
      if(companyParam&&companyParam!=="ทุกกองร้อย"){
        const comp=companyId(companyParam);
        if(!actor.isAdmin)requireTeacher(actor,comp);
        q=q.eq("company",comp);
      }

      if(activityId==="SELF")q=q.is("activity_id",null);
      else if(activityId){
        if(!uuid(activityId))throw new RotcError("รหัสกิจกรรมสำหรับกรองไม่ถูกต้อง");
        q=q.eq("activity_id",activityId);
      }

      if(stage==="UNGRADED")q=q.neq("pre_status","REJECTED").in("post_status",["NOT_SUBMITTED","REVIEW"]);
      else if(stage==="PENDING")q=q.eq("pre_status","PENDING");
      else if(stage==="PASSED")q=q.eq("pre_status","APPROVED").eq("post_status","PASSED");
      else if(stage==="FAILED")q=q.eq("post_status","FAILED");
      else if(stage==="REJECTED")q=q.eq("pre_status","REJECTED");

      if(term){
        if(matchedCodes.length>0){
          q=q.or(`student_code.in.(${matchedCodes.join(",")}),activity_name.ilike.%${term}%`);
        }else{
          q=q.or(`student_code.ilike.%${term}%,activity_name.ilike.%${term}%`);
        }
      }

      const res=await q.order("created_at",{ascending:false}).order("id",{ascending:false}).range(page*50,page*50+49);
      const rows=dbResult(res.data,res.error)||[];
      const codes=[...new Set(rows.map((x:any)=>String(x.student_code||"")).filter(Boolean))];
      const stMap:Record<string,any>={};
      if(codes.length){
        const stRes=await actor.db.from("sa_rotc_students")
          .select("student_code,full_name,grade_level,classroom,class_no,company,platoon,squad,training_year")
          .eq("academic_year",year)
          .in("student_code",codes);
        for(const s of dbResult(stRes.data,stRes.error)||[]){
          stMap[s.student_code]=s;
        }
      }

      return send({
        total:res.count||0,
        page,
        rows:rows.map((r:any)=>{
          const st=stMap[r.student_code]||{};
          const evCount=(Array.isArray(r.evidence_paths)?r.evidence_paths.length:0)+
            (Array.isArray(r.legacy_evidence_urls)?r.legacy_evidence_urls.length:0);
          return {
            ...r,
            student_name:st.full_name||r.student_name||r.student_code,
            grade_level:st.grade_level||"",
            classroom:st.classroom||"",
            class_no:st.class_no||"",
            platoon:st.platoon||"",
            squad:st.squad||"",
            training_year:st.training_year??null,
            evidence_count:evCount,
          };
        }),
      });
    }
    if(view==="book"){
      const code=actor.role==="student"?actor.studentCode:clean(params.get("code"));
      if(!codeOk(code))throw new RotcError("กรุณาระบุรหัส นศท. 5 หลัก");
      return send(await getBook(actor,code));
    }
    if(view==="evaluations"){
      requireTeacher(actor);
      const semesterParam=clean(params.get("semester")||"1");
      if(semesterParam!=="1"&&semesterParam!=="2")throw new RotcError("กรุณาเลือกภาคเรียนที่ 1 หรือ 2",400);
      const semester=Number(semesterParam) as 1|2;
      const allowed=(actor.isAdmin||actor.evaluationAll)?[1,2,3]:actor.evaluationYears;
      if(!allowed.length)return send({rows:[],total:0,page:0,semester,threshold:5,
        warning:"ยังไม่ได้กำหนดชั้นปีที่รับผิดชอบ กรุณาให้แอดมินตั้งค่าสิทธิ์ครูผู้กำกับ"});
      const filter=clean(params.get("trainingYear"));
      if(filter && !["1","2","3"].includes(filter))throw new RotcError("กรุณาเลือกชั้นปี 1–3");
      if(filter && !allowed.includes(Number(filter)))throw new RotcError("ไม่มีสิทธิ์ดูผลประเมินชั้นปีนี้",403);
      const page=limitPage(params.get("page"));
      let q=actor.db.from("sa_rotc_students")
        .select(studentColumns,{count:"exact"}).eq("academic_year",year);
      if(!actor.isAdmin&&actor.company!=="ทุกกองร้อย")q=q.eq("company",actor.company);
      if(filter)q=q.eq("training_year",Number(filter));
      else q.in("training_year",allowed);
      const roster=await q.order("training_year").order("student_code").range(page*50,page*50+49);
      const students=dbResult(roster.data,roster.error)||[];
      const codes=students.map((s:any)=>s.student_code);
      const result=codes.length?await actor.db.rpc("sa_rotc_term_progress",{p_year:year,p_codes:codes}):{data:[],error:null};
      const progressRows=(dbResult(result.data,result.error)||[]) as RotcTermProgress[];
      const byCode=new Map<string,RotcTermProgress>(progressRows.map(r=>[r.student_code,r] as const));
      if(codes.some((code:string)=>!byCode.has(code)))
        throw new RotcError("ผลประเมินจากฐานข้อมูลไม่ครบ กรุณาแจ้งผู้ดูแลเพื่อตรวจ RPC sa_rotc_term_progress",503);
      return send({total:roster.count||0,page,semester,threshold:5,
        rows:students.map((student:any)=>semesterEvaluationRow(student,byCode.get(student.student_code)!,semester))});
    }
    if(view==="dashboard"){
      requireTeacher(actor);
      const summary=await actor.db.rpc("sa_rotc_dashboard_v2",{p_year:year,p_company:actor.isAdmin?"ทุกกองร้อย":actor.company,p_threshold:actor.passActivities});
      return send(dbResult(summary.data,summary.error));
    }
    if(view==="report"){
      requireTeacher(actor);
      const id=clean(params.get("activity"));
      if(!uuid(id))throw new RotcError("เลือกรายการกิจกรรมก่อนออกรายงาน");
      const act=await actor.db.from("sa_rotc_activities").select("*").eq("id",id).eq("academic_year",year).maybeSingle();
      const activity=dbResult(act.data,act.error);
      if(!activity)throw new RotcError("ไม่พบกิจกรรม",404);
      if(activity.company!=="ทุกกองร้อย"&&!actor.isAdmin)requireTeacher(actor,activity.company);
      let q=actor.db.from("sa_rotc_volunteers").select("student_code,pre_status,post_status,minutes_requested,minutes_awarded").eq("academic_year",year).eq("activity_id",id);
      if(!actor.isAdmin&&actor.company!=="ทุกกองร้อย")q=q.eq("company",actor.company);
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
    if(action==="saveInstructor"){
      requireTeacher(actor);
      if(!actor.isAdmin)throw new RotcError("เฉพาะผู้ดูแลระบบ นศท.",403);
      const email=clean(body.email).toLowerCase();
      const name=clean(body.name);
      const company=companyId(body.company);
      if(!/^[a-z0-9._%+\-]+@chiangkham\.ac\.th$/.test(email)||!nonempty(name,160)||
        !["1","2","3","4","ทุกกองร้อย"].includes(company)||typeof body.is_active!=="boolean")
        throw new RotcError("กรอกบัญชีโรงเรียน ชื่อ กองร้อย และสถานะให้ถูกต้อง");
      const years=body.training_years;
      if(!Array.isArray(years)||years.length>3||years.some((x:unknown)=>![1,2,3].includes(Number(x)))||
        new Set(years.map(Number)).size!==years.length)throw new RotcError("เลือกชั้นปีที่รับผิดชอบ 1–3 ให้ถูกต้อง");
      const r=await actor.db.from("sa_rotc_instructors")
        .upsert({email,name,company,is_active:body.is_active,training_years:years.map(Number)},{onConflict:"email"});
      dbResult(r.data,r.error);
      return send({ok:true});
    }
    if(action==="correctReview"){
      requireTeacher(actor);
      if(!actor.isAdmin)throw new RotcError("เฉพาะผู้ดูแลระบบ นศท. เท่านั้นที่แก้ผลย้อนหลังได้",403);
      const id=clean(body.id);
      const expected=clean(body.expected_updated_at);
      const reason=clean(body.reason);
      const pre=clean(body.pre_status),post=clean(body.post_status);
      const mins=body.minutes_awarded===null||body.minutes_awarded===""?null:Number(body.minutes_awarded);
      if(!uuid(id)||!expected||!Number.isFinite(Date.parse(expected))||reason.length<10||reason.length>1000||
        !["PENDING","APPROVED","REJECTED"].includes(pre)||
        !["NOT_SUBMITTED","REVIEW","PASSED","FAILED"].includes(post)||
        (mins!==null&&(!Number.isInteger(mins)||mins<0||mins>6000)))
        throw new RotcError("ข้อมูลแก้ไขหรือเหตุผลไม่ถูกต้อง");
      const record=await volunteer(actor,id);
      if(!actor.isAdmin)requireTeacher(actor,record.company);
      const r=await actor.db.rpc("sa_rotc_correct_review",{
        p_year:year,p_id:id,p_actor_email:actor.email,p_reason:reason,
        p_pre_status:pre,p_post_status:post,p_minutes_awarded:mins,
        p_expected_updated_at:expected,
      });
      return send(dbResult(r.data,r.error));
    }
    if(action==="saveStudent"){
      requireTeacher(actor,actor.isAdmin?undefined:body.company);
      const code=clean(body.student_code);
      if(!codeOk(code)||!nonempty(body.full_name,160))throw new RotcError("กรุณาระบุรหัส 5 หลักและชื่อ นศท.");
      const prior=await actor.db.from("sa_rotc_students").select("company").eq("academic_year",year).eq("student_code",code).maybeSingle();
      const old=dbResult(prior.data,prior.error);
      if(old&&!actor.isAdmin)requireTeacher(actor,old.company);
      const payload={academic_year:year,student_code:code,full_name:clean(body.full_name),
        grade_level:clean(body.grade_level).replace(/^ม\.\s*/,"").slice(0,20),classroom:clean(body.classroom).slice(0,20),
        class_no:clean(body.class_no).slice(0,20),company:companyId(body.company),
        training_year:[1,2,3].includes(Number(body.training_year))?Number(body.training_year):
          ({"4":1,"5":2,"6":3} as Record<string,number>)[clean(body.grade_level).replace(/^ม\.\s*/,"")]||null,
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
      requireTeacher(actor,actor.isAdmin?undefined:body.company);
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
      requireTeacher(actor);
      const title=clean(body.title),id=clean(body.id),status=clean(body.status),type=clean(body.activity_type);
      if(!nonempty(title,200)||!dateOk(body.activity_date)||!validMinutes(body.minutes)||!Number.isInteger(Number(body.capacity))||Number(body.capacity)<1||Number(body.capacity)>10000||
        !["INTERNAL","EXTERNAL"].includes(type)||!["OPEN","CLOSED"].includes(status))throw new RotcError("กรุณากรอกข้อมูลกิจกรรมให้ครบถ้วน");
      const audience=clean(body.audience_type||"ALL") as RotcAudience;
      if(!audiences.includes(audience))throw new RotcError("กรุณาเลือกประเภทผู้รับประกาศ");
      let targetCompany=audience==="ALL"?"ทุกกองร้อย":
        audience==="INDIVIDUAL"?(actor.isAdmin||actor.company==="ทุกกองร้อย"?"ทุกกองร้อย":actor.company):
        audience==="YEAR"?companyId(body.audience_company||"ทุกกองร้อย"):companyId(body.audience_company);
      if(!["1","2","3","4","ทุกกองร้อย"].includes(targetCompany))throw new RotcError("กองร้อยเป้าหมายไม่ถูกต้อง");
      if(!["ALL","INDIVIDUAL"].includes(audience)&&!actor.isAdmin)requireTeacher(actor,targetCompany);
      const targetYear=audience==="YEAR"?Number(body.audience_year):null;
      if(audience==="YEAR"&&!([1,2,3].includes(Number(targetYear))))
        throw new RotcError("กรุณาเลือกชั้นปี นศท. 1–3");
      const targetPlatoon=["PLATOON","SQUAD"].includes(audience)?unitId(body.audience_platoon,"platoon"):"";
      const targetSquad=audience==="SQUAD"?unitId(body.audience_squad,"squad"):"";
      if((audience==="PLATOON"||audience==="SQUAD")&&!targetPlatoon || audience==="SQUAD"&&!targetSquad)
        throw new RotcError("กรุณาเลือกหมวดและหมู่เป้าหมายให้ครบ");
      const requestedCodes=audience==="INDIVIDUAL"&&Array.isArray(body.audience_student_codes)?
        [...new Set((body.audience_student_codes as unknown[]).map(clean))]:[];
      if(audience==="INDIVIDUAL"){
        if(!requestedCodes.length||requestedCodes.length>1000||requestedCodes.some((code:string)=>!codeOk(code)))
          throw new RotcError("กรุณาเลือกนักเรียนอย่างน้อยหนึ่งคน (สูงสุด 1,000 คน)");
        const permitted=await actor.db.from("sa_rotc_students")
          .select("student_code,company").eq("academic_year",year).in("student_code",requestedCodes);
        const rows=(dbResult(permitted.data,permitted.error)||[]) as Record<string,any>[];
        if(rows.length!==requestedCodes.length||rows.some((r:Record<string,any>)=>!actor.isAdmin&&actor.company!=="ทุกกองร้อย"&&r.company!==actor.company))
          throw new RotcError("มีรหัสนักเรียนไม่อยู่ในทะเบียนหรืออยู่นอกสิทธิ์ผู้ประกาศ",403);
        const uniqCompanies=[...new Set(rows.map((r:Record<string,any>)=>String(r.company||"")).filter(Boolean))];
        targetCompany=uniqCompanies.length===1?uniqCompanies[0]:"ทุกกองร้อย";
      }
      if(audience==="YEAR"){
        let q=actor.db.from("sa_rotc_students").select("student_code").eq("academic_year",year).eq("training_year",targetYear);
        if(targetCompany!=="ทุกกองร้อย")q=q.eq("company",targetCompany);
        const matched=await q.limit(1);
        if(!(dbResult(matched.data,matched.error)||[]).length)
          throw new RotcError("ไม่มีนักเรียนชั้นปีนี้ในกองร้อยที่เลือก กรุณาตรวจทะเบียน นศท. ก่อนประกาศ");
      }
      if(audience==="PLATOON"||audience==="SQUAD"){
        let q=actor.db.from("sa_rotc_students").select("student_code").eq("academic_year",year)
          .eq("company",targetCompany).eq("platoon",targetPlatoon);
        if(audience==="SQUAD")q=q.eq("squad",targetSquad);
        const scoped=await q.limit(1);
        if(!(dbResult(scoped.data,scoped.error)||[]).length)throw new RotcError("ไม่พบหมวด/หมู่ที่เลือกในทะเบียนนักเรียนปีการศึกษานี้");
      }
      const start=clean(body.start_time),end=clean(body.end_time);
      if((start&&!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(start))||
         (end&&!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(end))||
         (start&&end&&start>=end))throw new RotcError("เวลาเริ่ม–สิ้นสุดไม่ถูกต้อง (เวลาสิ้นสุดต้องหลังเวลาเริ่ม)");
      const term=await actor.db.from("sa_rotc_semesters").select("semester")
        .eq("academic_year",year).lte("start_date",clean(body.activity_date)).gte("end_date",clean(body.activity_date)).maybeSingle();
      const selectedTerm=dbResult(term.data,term.error);
      if(!selectedTerm&&!id)throw new RotcError("วันที่กิจกรรมใหม่อยู่นอกช่วงภาคเรียนที่ตั้งไว้ กรุณาตรวจวันที่หรือให้แอดมินแก้ปฏิทิน นศท.");
      const payload={academic_year:year,title,activity_type:type,activity_date:clean(body.activity_date),
        start_time:clean(body.start_time)||null,end_time:clean(body.end_time)||null,minutes:Number(body.minutes),
        location:clean(body.location).slice(0,200),capacity:Number(body.capacity),company:targetCompany,status,
        audience_type:audience,audience_company:["COMPANY","PLATOON","SQUAD","YEAR"].includes(audience)&&targetCompany!=="ทุกกองร้อย"?targetCompany:null,
        audience_year:targetYear,
        audience_platoon:targetPlatoon||null,audience_squad:targetSquad||null,audience_student_codes:requestedCodes,
        updated_at:new Date().toISOString()};
      if(id){
        if(!uuid(id))throw new RotcError("รหัสกิจกรรมไม่ถูกต้อง");
        const old=await actor.db.from("sa_rotc_activities").select("created_by,announced_by,company,archived_at,title,activity_date,activity_type,minutes,start_time,end_time,location").eq("id",id).eq("academic_year",year).maybeSingle();
        const prev=dbResult(old.data,old.error);
        if(!prev)throw new RotcError("ไม่พบกิจกรรม",404);
        if(prev.company!=="ทุกกองร้อย"&&!actor.isAdmin)requireTeacher(actor,prev.company);
        if(clean(prev.announced_by||prev.created_by).toLowerCase()!==clean(actor.email).toLowerCase() && !actor.isAdmin)
          throw new RotcError("ประกาศเก่านี้เป็นของบัญชีอื่น/บัญชีนำเข้าข้อมูล กรุณาให้แอดมินแก้ไขหรือมอบหมายเจ้าของประกาศ",403);
        if(!selectedTerm&&prev.activity_date!==payload.activity_date)
          throw new RotcError("วันที่กิจกรรมใหม่อยู่นอกช่วงภาคเรียนของปีนี้");
        if(prev.archived_at&&status==="OPEN")throw new RotcError("กรุณานำกิจกรรมกลับมาแสดงก่อนเปิดรับสมัครอีกครั้ง");
        const saved=await actor.db.rpc("sa_rotc_update_published_activity",{
          p_year:year,p_id:id,p_payload:{...payload,actor_email:actor.email},
        });
        dbResult(saved.data,saved.error);
      }else{
        const r=await actor.db.from("sa_rotc_activities").insert({...payload,created_by:actor.email,announced_by:actor.email});
        dbResult(r.data,r.error);
      }
      return send({ok:true});
    }
    if(action==="assignActivityOwner"){
      requireTeacher(actor);
      if(!actor.isAdmin)throw new RotcError("เฉพาะแอดมิน นศท. สามารถแก้ผู้ประกาศ",403);
      const ids=Array.isArray(body.ids)?body.ids.map(clean):[clean(body.id)];
      const newOwner=clean(body.ownerEmail).toLowerCase();
      if(ids.length<1||ids.length>100||new Set(ids).size!==ids.length||ids.some((id:string)=>!uuid(id)))
        throw new RotcError("กรุณาเลือกประกาศ 1–100 รายการ โดยไม่ซ้ำกัน");
      if(!/^[a-z0-9._%+\-]+@chiangkham\.ac\.th$/.test(newOwner))
        throw new RotcError("อีเมลผู้ประกาศไม่ถูกต้อง");
      const owner=await actor.db.from("sa_rotc_instructors")
        .select("email,is_active").eq("email",newOwner).maybeSingle();
      const teacher=dbResult(owner.data,owner.error);
      if(!teacher?.is_active)throw new RotcError("ผู้ประกาศที่เลือกไม่มีในทะเบียนครู นศท. ที่เปิดใช้งาน",404);
      const saved=await actor.db.rpc("sa_rotc_assign_activity_announcer",{
        p_year:year,p_ids:ids,p_owner:newOwner,p_actor:actor.email,
      });
      return send({ok:true,updated:dbResult(saved.data,saved.error)});
    }
    if(action==="setActivityArchived"){
      requireTeacher(actor);
      const id=clean(body.id);
      if(!uuid(id)||typeof body.archived!=="boolean")throw new RotcError("คำขอซ่อนประกาศไม่ถูกต้อง");
      const old=await actor.db.from("sa_rotc_activities")
        .select("created_by,announced_by,company,status,archived_at").eq("id",id).eq("academic_year",year).maybeSingle();
      const prev=dbResult(old.data,old.error);
      if(!prev)throw new RotcError("ไม่พบประกาศกิจกรรม",404);
      if(prev.company!=="ทุกกองร้อย"&&!actor.isAdmin)requireTeacher(actor,prev.company);
      if(clean(prev.announced_by||prev.created_by).toLowerCase()!==clean(actor.email).toLowerCase()&&!actor.isAdmin)
        throw new RotcError("จัดการได้เฉพาะประกาศที่ตนเองสร้าง",403);
      if(body.archived&&prev.status!=="CLOSED")throw new RotcError("กรุณาปิดรับสมัครกิจกรรมก่อนซ่อน");
      const r=await actor.db.from("sa_rotc_activities")
        .update({archived_at:body.archived?new Date().toISOString():null,updated_at:new Date().toISOString()})
        .eq("id",id).eq("academic_year",year);
      dbResult(r.data,r.error);
      return send({ok:true,archived:body.archived});
    }
    if(action==="deleteActivity"){
      requireTeacher(actor);
      const id=clean(body.id);
      if(!uuid(id))throw new RotcError("รหัสกิจกรรมไม่ถูกต้อง");
      const old=await actor.db.from("sa_rotc_activities").select("created_by,announced_by,company").eq("id",id).eq("academic_year",year).maybeSingle();
      const prev=dbResult(old.data,old.error);
      if(!prev)throw new RotcError("ไม่พบกิจกรรม",404);
      if(prev.company!=="ทุกกองร้อย"&&!actor.isAdmin)requireTeacher(actor,prev.company);
      if(clean(prev.announced_by||prev.created_by).toLowerCase()!==clean(actor.email).toLowerCase()&&!actor.isAdmin)
        throw new RotcError("ลบได้เฉพาะกิจกรรมที่ตนเองประกาศ",403);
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
      const type=clean(body.activity_type),name=clean(body.activity_name),loc=clean(body.location),actDate=clean(body.activity_date);
      if(!["INTERNAL","EXTERNAL"].includes(type)||!nonempty(name,200)||!nonempty(loc,200)||!dateOk(actDate)||!validMinutes(body.minutes))
        throw new RotcError("กรอกข้อมูลจิตอาสาไม่ถูกต้อง");
      const termCheck=await actor.db.from("sa_rotc_semesters").select("semester").eq("academic_year",year)
        .lte("start_date",actDate).gte("end_date",actDate).maybeSingle();
      if(!dbResult(termCheck.data,termCheck.error))throw new RotcError("วันที่ทำจิตอาสาไม่อยู่ในช่วงภาคเรียนที่ตั้งไว้ กรุณาตรวจวันที่ทำกิจกรรม");
      const dupCheck=await actor.db.from("sa_rotc_volunteers")
        .select("id,activity_name")
        .eq("academic_year",year)
        .eq("student_code",actor.studentCode)
        .is("activity_id",null)
        .eq("activity_date",actDate)
        .neq("pre_status","REJECTED")
        .neq("post_status","FAILED")
        .limit(1);
      const existingSelf=(dbResult(dupCheck.data,dupCheck.error)||[]) as Record<string,any>[];
      if(existingSelf.length>0){
        throw new RotcError(`คุณส่งกิจกรรมจิตอาสาทำเองของวันที่ ${actDate} ไปแล้ว ("${existingSelf[0].activity_name}") ระบบจำกัดไม่เกิน 1 กิจกรรมต่อวัน`,409);
      }
      const r=await actor.db.from("sa_rotc_volunteers").insert({academic_year:year,student_code:actor.studentCode,
        company:actor.company,activity_type:type,activity_name:name,location:loc,activity_date:actDate,
        minutes_requested:Number(body.minutes)});
      if(r.error?.message?.includes("ROTC_SELF_VOLUNTEER_DAILY_LIMIT")){
        throw new RotcError(`คุณส่งกิจกรรมจิตอาสาทำเองของวันที่ ${actDate} ไปแล้ว ระบบจำกัดไม่เกิน 1 กิจกรรมต่อวัน`,409);
      }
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
      const rows=await actor.db.from("sa_rotc_volunteers").select("id,student_code,company,pre_status,post_status,evidence_paths,legacy_evidence_urls").eq("academic_year",year).in("id",ids);
      const records=(dbResult(rows.data,rows.error)||[]) as Record<string,any>[];
      if(records.length!==ids.length)throw new RotcError("ไม่พบรายการที่เลือกทั้งหมด",409);
      const owners=await actor.db.from("sa_rotc_students").select("student_code,company,training_year").eq("academic_year",year).in("student_code",records.map((r:Record<string,any>)=>String(r.student_code)));
      const ownerRows=(dbResult(owners.data,owners.error)||[]) as RotcEvaluationOwner[];
      const scope=new Map<string,RotcEvaluationOwner>(ownerRows.map((r:RotcEvaluationOwner)=>[r.student_code,r] as const));
      for(const row of records){
        const registeredStudent=scope.get(String(row.student_code));
        if(!registeredStudent)throw new RotcError("ไม่พบเจ้าของรายการ",409);
        if(!actor.isAdmin){
          requireTeacher(actor,registeredStudent.company);
          requireTeacher(actor,String(row.company||""));
        }
        if(action==="evaluate"&&!actor.isAdmin&&!actor.evaluationAll&&!actor.evaluationYears.includes(Number(registeredStudent.training_year)))
          throw new RotcError("ไม่มีสิทธิ์ประเมินชั้นปีนี้ กรุณาติดต่อผู้ดูแลให้กำหนดชั้นปีที่รับผิดชอบ",403);
        if(action==="approve"&&row.pre_status!=="PENDING")throw new RotcError("มีรายการที่ตรวจแล้ว กรุณาโหลดใหม่",409);
        if(action==="evaluate"&&(row.pre_status!=="APPROVED"||row.post_status!=="REVIEW"||
          !(row.evidence_paths?.length||row.legacy_evidence_urls?.length)||(status==="PASSED"&&Number(body.minutes_awarded)<=0)))
          throw new RotcError("ต้องอนุมัติ มีหลักฐาน และระบุนาทีที่ผ่านมากกว่า 0",409);
      }
      const payload=action==="approve"?{pre_status:status,approver_email:actor.email,updated_at:new Date().toISOString()}:
        {post_status:status,minutes_awarded:Number(body.minutes_awarded),evaluator_email:actor.email,updated_at:new Date().toISOString()};
      let update=actor.db.from("sa_rotc_volunteers").update(payload).eq("academic_year",year).in("id",ids);
      update=action==="approve"?update.eq("pre_status","PENDING"):update.eq("pre_status","APPROVED").eq("post_status","REVIEW");
      const result=await update.select("id");
      if(dbResult(result.data,result.error)?.length!==ids.length)throw new RotcError("ข้อมูลเปลี่ยน บางรายการอาจบันทึกแล้ว กรุณาโหลดใหม่",409);
      return send({ok:true,count:ids.length});
    }
    if(action==="directEvaluate"){
      requireTeacher(actor);
      const rawIds:unknown[]=Array.isArray(body.ids)?body.ids:[body.id];
      const ids=[...new Set(rawIds.map((x:unknown)=>clean(x)).filter(Boolean))];
      if(!ids.length||ids.length>100||ids.some((id:string)=>!uuid(id)))
        throw new RotcError("เลือกรายการไม่ถูกต้อง (1–100 รายการ)");
      const status=clean(body.status||"PASSED");
      if(!["PASSED","FAILED"].includes(status))
        throw new RotcError("สถานะผลการประเมินไม่ถูกต้อง");
      const useReq=body.useRequestedMinutes===true;
      const fixedMins=status==="FAILED"?0:Number(body.minutes_awarded);
      if(status==="PASSED"&&!useReq&&!validMinutes(fixedMins))
        throw new RotcError("กรุณาระบุชั่วโมงที่รับรองให้ถูกต้อง");

      const rowsRes=await actor.db.from("sa_rotc_volunteers")
        .select("id,student_code,company,minutes_requested,pre_status,post_status")
        .eq("academic_year",year)
        .in("id",ids);
      const records=(dbResult(rowsRes.data,rowsRes.error)||[]) as Record<string,any>[];
      if(records.length!==ids.length)
        throw new RotcError("ไม่พบรายการที่เลือกทั้งหมด กรุณารีเฟรชหน้าจอ",409);

      const stCodes=[...new Set(records.map((r:Record<string,any>)=>String(r.student_code||"")).filter(Boolean))];
      const ownersRes=await actor.db.from("sa_rotc_students")
        .select("student_code,company,training_year")
        .eq("academic_year",year)
        .in("student_code",stCodes);
      const ownerRows=(dbResult(ownersRes.data,ownersRes.error)||[]) as RotcEvaluationOwner[];
      const scope:Record<string,RotcEvaluationOwner>={};
      for(const o of ownerRows)scope[o.student_code]=o;

      for(const row of records){
        const st=scope[String(row.student_code)];
        if(!st)throw new RotcError(`ไม่พบข้อมูล นศท. รหัส ${row.student_code} ในทะเบียนปีนี้`,409);
        if(!actor.isAdmin){
          requireTeacher(actor,st.company);
          requireTeacher(actor,String(row.company||""));
        }
        if(row.pre_status==="REJECTED")
          throw new RotcError("มีรายการที่ถูกไม่อนุมัติไปแล้ว กรุณาเลือกเฉพาะรายการปกติ",409);
      }

      const nowIso=new Date().toISOString();
      if(status==="PASSED"&&useReq){
        const byMinutes:Record<number,string[]>={};
        for(const row of records){
          const mins=validMinutes(row.minutes_requested)?Number(row.minutes_requested):60;
          if(!byMinutes[mins])byMinutes[mins]=[];
          byMinutes[mins].push(String(row.id));
        }
        for(const [minsKey,groupIds] of Object.entries(byMinutes)){
          const upd=await actor.db.from("sa_rotc_volunteers")
            .update({
              pre_status:"APPROVED",
              approver_email:actor.email,
              post_status:"PASSED",
              minutes_awarded:Number(minsKey),
              evaluator_email:actor.email,
              updated_at:nowIso,
            })
            .eq("academic_year",year)
            .in("id",groupIds);
          dbResult(upd.data,upd.error);
        }
      }else{
        const upd=await actor.db.from("sa_rotc_volunteers")
          .update({
            pre_status:"APPROVED",
            approver_email:actor.email,
            post_status:status,
            minutes_awarded:status==="FAILED"?0:fixedMins,
            evaluator_email:actor.email,
            updated_at:nowIso,
          })
          .eq("academic_year",year)
          .in("id",ids);
        dbResult(upd.data,upd.error);
      }
      return send({ok:true,count:ids.length});
    }
    if(action==="directRecordAndPass"){
      requireTeacher(actor);
      const rawCodes:unknown[]=Array.isArray(body.student_codes)?body.student_codes:[];
      const codes=[...new Set(rawCodes.map((c:unknown)=>clean(c)).filter(Boolean))];
      if(!codes.length||codes.length>100||codes.some((c:string)=>!codeOk(c)))
        throw new RotcError("กรุณาเลือก นศท. 1–100 คน ให้ถูกต้อง");
      const awarded=Number(body.minutes_awarded);
      if(!validMinutes(awarded))
        throw new RotcError("จำนวนชั่วโมงที่รับรองไม่ถูกต้อง");

      const stRes=await actor.db.from("sa_rotc_students")
        .select("student_code,company,training_year")
        .eq("academic_year",year)
        .in("student_code",codes);
      const stRows=(dbResult(stRes.data,stRes.error)||[]) as RotcEvaluationOwner[];
      if(stRows.length!==codes.length)
        throw new RotcError("มีรหัส นศท. บางคนไม่อยู่ในทะเบียนปีการศึกษานี้",404);
      const stByCode:Record<string,RotcEvaluationOwner>={};
      for(const s of stRows){
        if(!actor.isAdmin)requireTeacher(actor,s.company);
        stByCode[s.student_code]=s;
      }

      const actId=clean(body.activityId);
      let actName="";
      let actType="INTERNAL";
      let actLoc="";
      let actDate="";
      let reqMins=awarded;

      if(actId){
        if(!uuid(actId))throw new RotcError("รหัสประกาศกิจกรรมไม่ถูกต้อง");
        const actRes=await actor.db.from("sa_rotc_activities")
          .select("id,title,activity_type,location,activity_date,minutes,company")
          .eq("academic_year",year)
          .eq("id",actId)
          .maybeSingle();
        const act=dbResult(actRes.data,actRes.error) as Record<string,any>|null;
        if(!act)throw new RotcError("ไม่พบประกาศกิจกรรมที่เลือก",404);
        if(act.company!=="ทุกกองร้อย"&&!actor.isAdmin)requireTeacher(actor,String(act.company||""));
        actName=clean(act.title);
        actType=clean(act.activity_type)||"INTERNAL";
        actLoc=clean(act.location)||"-";
        actDate=clean(act.activity_date);
        reqMins=validMinutes(act.minutes)?Number(act.minutes):awarded;
      }else{
        actName=clean(body.activity_name);
        actType=clean(body.activity_type)||"INTERNAL";
        actLoc=clean(body.location);
        actDate=clean(body.activity_date);
        if(!nonempty(actName,200)||!nonempty(actLoc,200)||!["INTERNAL","EXTERNAL"].includes(actType)||!dateOk(actDate))
          throw new RotcError("กรุณากรอกชื่อกิจกรรม ประเภท สถานที่ และวันที่ให้ครบถ้วน");
      }

      let existQuery=actor.db.from("sa_rotc_volunteers")
        .select("id,student_code,post_status")
        .eq("academic_year",year)
        .in("student_code",codes);
      if(actId)existQuery=existQuery.eq("activity_id",actId);
      else existQuery=existQuery.is("activity_id",null).eq("activity_date",actDate).eq("activity_name",actName);

      const existRes=await existQuery;
      const existRows=(dbResult(existRes.data,existRes.error)||[]) as Record<string,any>[];
      const existByCode:Record<string,Record<string,any>>={};
      for(const r of existRows)existByCode[String(r.student_code)]=r;

      const nowIso=new Date().toISOString();
      const toUpdateIds:string[]=[];
      const toInsert:Record<string,any>[]=[];
      let skippedPassed=0;

      for(const code of codes){
        const ex=existByCode[code];
        if(ex){
          if(ex.post_status==="PASSED")skippedPassed++;
          else toUpdateIds.push(String(ex.id));
        }else{
          toInsert.push({
            academic_year:year,
            student_code:code,
            company:stByCode[code].company,
            activity_id:actId||null,
            activity_type:actType,
            activity_name:actName,
            location:actLoc,
            activity_date:actDate,
            minutes_requested:reqMins,
            pre_status:"APPROVED",
            approver_email:actor.email,
            post_status:"PASSED",
            minutes_awarded:awarded,
            evaluator_email:actor.email,
            updated_at:nowIso,
          });
        }
      }

      if(toUpdateIds.length>0){
        const upd=await actor.db.from("sa_rotc_volunteers")
          .update({
            pre_status:"APPROVED",
            approver_email:actor.email,
            post_status:"PASSED",
            minutes_awarded:awarded,
            evaluator_email:actor.email,
            updated_at:nowIso,
          })
          .eq("academic_year",year)
          .in("id",toUpdateIds);
        dbResult(upd.data,upd.error);
      }

      if(toInsert.length>0){
        const ins=await actor.db.from("sa_rotc_volunteers").insert(toInsert);
        if(ins.error?.message?.includes("ROTC_SELF_VOLUNTEER_DAILY_LIMIT")){
          throw new RotcError("มี นศท. บางคนส่งจิตอาสาทำเองในวันที่เลือกไปแล้ว แนะนำให้เลือกจาก 'ประกาศกิจกรรม' แทนการกรอกเฉพาะกิจ",409);
        }
        dbResult(ins.data,ins.error);
      }

      return send({ok:true,inserted:toInsert.length,updated:toUpdateIds.length,skippedPassed});
    }
    if(action==="deleteVolunteer"){
      requireTeacher(actor);
      const rawIds:unknown[]=Array.isArray(body.ids)?body.ids:[body.id];
      const ids=[...new Set(rawIds.map((x:unknown)=>clean(x)).filter(Boolean))];
      if(!ids.length||ids.length>50||ids.some((id:string)=>!uuid(id)))
        throw new RotcError("เลือกรายการที่ต้องการลบไม่ถูกต้อง (1–50 รายการ)");

      const rowsRes=await actor.db.from("sa_rotc_volunteers")
        .select("id,student_code,company,activity_name,pre_status,post_status")
        .eq("academic_year",year)
        .in("id",ids);
      const records=(dbResult(rowsRes.data,rowsRes.error)||[]) as Record<string,any>[];
      if(!records.length)throw new RotcError("ไม่พบรายการที่ต้องการลบ (อาจถูกลบไปแล้ว)",404);

      const stCodes=[...new Set(records.map((r:Record<string,any>)=>String(r.student_code||"")).filter(Boolean))];
      const ownersRes=await actor.db.from("sa_rotc_students")
        .select("student_code,company,training_year")
        .eq("academic_year",year)
        .in("student_code",stCodes);
      const ownerRows=(dbResult(ownersRes.data,ownersRes.error)||[]) as RotcEvaluationOwner[];
      const scope:Record<string,RotcEvaluationOwner>={};
      for(const o of ownerRows)scope[o.student_code]=o;

      for(const row of records){
        const st=scope[String(row.student_code)];
        if(!actor.isAdmin){
          if(st)requireTeacher(actor,st.company);
          requireTeacher(actor,String(row.company||""));
        }
        if((row.post_status==="PASSED"||row.post_status==="FAILED")&&body.confirmEvaluated!==true){
          throw new RotcError("มีรายการที่ประเมินผลไปแล้ว กรุณายืนยันการลบรายการที่ประเมินแล้วอีกครั้ง",409);
        }
      }

      const del=await actor.db.from("sa_rotc_volunteers")
        .delete()
        .eq("academic_year",year)
        .in("id",ids);
      if(del.error?.code==="23503"){
        throw new RotcError("รายการนี้มีประวัติบันทึกการแก้ไขย้อนหลังในระบบตรวจสอบ กรุณาปรับสถานะเป็นไม่อนุมัติแทนการลบ",409);
      }
      dbResult(del.data,del.error);
      return send({ok:true,deleted:records.length});
    }
    throw new RotcError("คำสั่งไม่ถูกต้อง",404);
  }catch(e){return fail(e);}
}
