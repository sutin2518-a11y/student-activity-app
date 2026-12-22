import { validateActivityYear } from "@/lib/sa49/activity-year-bridge";
import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { activeSchoolPeriod } from "@/lib/sa49-academic-calendar";

type Row = Record<string, unknown>;
type Student = { id: string; name: string; no: number | null; grade: string; room: string };
type Room = { key: string; grade: string; room: string; count: number };
type Evaluation = "PASS" | "FAIL" | "PENDING";
const verdicts = new Set<Evaluation>(["PASS", "FAIL", "PENDING"]);
const authOpts = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
const str = (x: unknown) => String(x ?? "").trim().normalize("NFC");
const gradeOf = (x: unknown) => str(x).replace(/^ม\.\s*/, "");
const keyOf = (grade: string, room: string) => `${grade}/${room}`;
const respond = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "private, no-store", Vary: "Authorization", "X-Content-Type-Options": "nosniff" },
});
class Denied extends Error { constructor(message: string, readonly status = 403) { super(message); } }
function requireValue(condition: boolean, message: string, status = 400): asserts condition {
  if (!condition) throw new Denied(message, status);
}
async function getAll(db: SupabaseClient, table: string, fields: string, order: string, where?: (q: any) => any): Promise<Row[]> {
  const output: Row[] = [];
  for (let start=0; start<30000; start+=500) {
    let q = db.from(table).select(fields).order(order, {ascending:true});
    if (where) q=where(q);
    const {data,error}=await q.range(start,start+499);
    if (error || !Array.isArray(data)) throw Error(`SA49V_READ_${table}`);
    // Dynamic table/column names make Supabase infer an error-string type.
    // Validate the runtime rows before adding them to our typed collection.
    const rows: unknown[] = data;
    for (const item of rows) {
      if (item === null || typeof item !== "object" || Array.isArray(item)) {
        throw Error(`SA49V_INVALID_ROW_${table}`);
      }
      output.push(item as Row);
    }
    if (rows.length<500) return output;
  }
  throw new Denied("จำนวนข้อมูลมากเกินขอบเขต กรุณาติดต่อแอดมิน",413);
}
async function context(req: NextRequest) {
  const token=/^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization")||"")?.[1];
  if (!token) throw new Denied("กรุณาเข้าสู่ระบบ",401);
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!anon||!service)throw new Denied("การเชื่อมต่อฐานข้อมูลฝั่งเซิร์ฟเวอร์ไม่พร้อม",503);
  const caller=createClient(url,anon,{auth:authOpts,global:{headers:{Authorization:"Bearer "+token}}});
  const {data,error}=await caller.auth.getUser(token);
  if(error||!data.user)throw new Denied("กรุณาเข้าสู่ระบบใหม่",401);
  const user=data.user;
  const email=str(user.email).toLowerCase();
  if(!/^[a-z0-9._%+\-]+@chiangkham\.ac\.th$/.test(email) || !user.email_confirmed_at || !user.identities?.some(i=>i.provider==="google")) {
    throw new Denied("ใช้บัญชี Google Workspace โรงเรียนที่ยืนยันแล้วเท่านั้น",403);
  }
  const db=createClient(url,service,{auth:authOpts});
  const [p,settings,academicPeriod,central]=await Promise.all([
    db.from("profiles").select("role").eq("id",user.id).maybeSingle(),
    getAll(db,"system_settings","academic_year","academic_year"),
    activeSchoolPeriod(db),
    db.from("sa_central_academic_year_config").select("academic_year,revision").eq("id",1).maybeSingle(),
  ]);
  if(p.error)throw Error("SA49V_PROFILE_UNAVAILABLE");
  const role=str(p.data?.role).toLowerCase();
  const adminAllow=(process.env.STUDENT_ADMIN_EMAILS||"").split(",").map(v=>v.trim().toLowerCase());
  const admin=role==="admin"&&adminAllow.includes(email);
  if(role==="admin"&&!admin)throw new Denied("บัญชีแอดมินยังไม่ได้อยู่ในรายการอนุญาต",403);
  if(!admin&&role!=="teacher"&&p.data)throw new Denied("เฉพาะครูที่ปรึกษาและแอดมิน",403);
  const years=[...new Set(settings.map(x=>str(x.academic_year)).filter(Boolean))];
  if(years.length!==1||!/^25\d{2}$/.test(years[0]))throw new Denied("ไม่สามารถยืนยันปีการศึกษาปัจจุบัน",409);
  const year=years[0];
  const sa49Year = validateActivityYear(central, year);
  if (!sa49Year.ok) throw new Denied(sa49Year.message, sa49Year.status);

  let adminRows:Row[]=[];
  let rooms: Room[]=[];
  let teacherRoster = new Map<string, {card:string;name:string;no:number|null}[]>();
  if(admin){
    const students=await getAll(db,"student_database","id,student_id_card,full_name,grade_level,classroom,no,is_active","id",q=>q.eq("is_active",true));
    adminRows=students;
    const groups=new Map<string,number>();
    for(const s of students){
      const grade=gradeOf(s.grade_level),room=str(s.classroom),card=str(s.student_id_card);
      if(!/^[1-6]$/.test(grade)||!room||!card)continue;
      const k=keyOf(grade,room);groups.set(k,(groups.get(k)||0)+1);
    }
    rooms=[...groups].map(([key,count])=>({key,grade:key.split("/")[0],room:key.slice(2),count}));
  }else{
    const {data: scope,error:scopeError}=await caller.rpc("sa_advisor_my_class_23a");
    if(scopeError||!scope||!Array.isArray(scope.rooms)||str(scope.academicYear)!==year){
      throw new Denied("ไม่สามารถยืนยันสิทธิ์ห้องที่ปรึกษาได้",403);
    }
    const seen=new Set<string>();
    for(const raw of scope.rooms as Row[]){
      const grade=gradeOf(raw.grade),room=str(raw.room),key=keyOf(grade,room);
      if(!/^[1-6]$/.test(grade)||!room||seen.has(key)||!Array.isArray(raw.students))continue;
      seen.add(key);
      const roster=(raw.students as Row[]).map(s=>({card:str(s.student_card),name:str(s.name),no:typeof s.no==="number"?s.no:null}));
      teacherRoster.set(key,roster);
      rooms.push({key,grade,room,count:roster.length});
    }
  }
  rooms.sort((a,b)=>Number(a.grade)-Number(b.grade)||Number(a.room)-Number(b.room));
  return {db,userId:user.id,admin,year,rooms,teacherRoster,academicPeriod,adminRows};
}
type Ctx=Awaited<ReturnType<typeof context>>;
async function verifiedRoster(ctx:Ctx,room:Room):Promise<Student[]> {
  const assigned=ctx.teacherRoster.get(room.key);
  let records:Row[]=[];
  if(ctx.admin){
    const active=ctx.adminRows;
    records=active.filter(s=>gradeOf(s.grade_level)===room.grade&&str(s.classroom)===room.room);
  }else{
    if(!assigned||!assigned.length)throw new Denied("ห้องที่ปรึกษาไม่มีรายชื่อนักเรียนที่ยืนยันได้",409);
    const cards=assigned.map(s=>s.card);
    if(new Set(cards).size!==cards.length||cards.some(c=>!c))throw new Denied("ทะเบียนห้องมีรหัสนักเรียนซ้ำหรือว่าง",409);
    for(let i=0;i<cards.length;i+=80){
      const part=await getAll(ctx.db,"student_database","id,student_id_card,full_name,grade_level,classroom,no,is_active","id",q=>q.in("student_id_card",cards.slice(i,i+80)).eq("is_active",true));
      records.push(...part);
    }
    if(records.length!==cards.length)throw new Denied("ทะเบียนนักเรียนกลางไม่ตรงกับห้องที่ปรึกษา",409);
  }
  const students:Student[]=[],unique=new Set<string>();
  for(const s of records){
    const id=str(s.student_id_card);
    if(!id||unique.has(id)||gradeOf(s.grade_level)!==room.grade||str(s.classroom)!==room.room)throw new Denied("ข้อมูลนักเรียนไม่ตรงกับทะเบียนกลาง",409);
    unique.add(id);
    students.push({id,name:str(s.full_name),no:typeof s.no==="number"?s.no:null,grade:room.grade,room:room.room});
  }
  if(!ctx.admin&&assigned&&students.length!==assigned.length)throw new Denied("ทะเบียนนักเรียนยังไม่ตรงกับห้องที่ปรึกษา",409);
  students.sort((a,b)=>Number(a.no??999)-Number(b.no??999)||a.name.localeCompare(b.name,"th"));
  return students;
}
async function getEvaluation(ctx:Ctx,room:Room,semester:number){
  const {data,error}=await ctx.db.from("sa49_volunteer_evaluations")
    .select("results,revision,updated_at").eq("academic_year",ctx.year).eq("semester",semester)
    .eq("grade",room.grade).eq("classroom",room.room).maybeSingle();
  if(error)throw Error("SA49V_DB_NOT_READY");
  return data;
}
async function detail(ctx:Ctx,roomKey:string,semester:number){
  const room=ctx.rooms.find(x=>x.key===roomKey);
  if(!room)throw new Denied("บัญชีไม่มีสิทธิ์ดูห้องเรียนนี้",403);
  const [students,old]=await Promise.all([verifiedRoster(ctx,room),getEvaluation(ctx,room,semester)]);
  if(!students.length)throw new Denied("ไม่มีนักเรียนในทะเบียนของห้องที่เลือก",409);
  const byId=new Map(students.map(s=>[s.id,{normal:0,special:0,approved:0,pending:0}]));
  const cards=students.map(x=>x.id);
  for(let i=0;i<cards.length;i+=80){
    const entries=await getAll(ctx.db,"sa43_social_records",
      "id,student_card,status,participated,approved_minutes,minutes_total,activity_kind,semester", "id",
      q=>q.eq("academic_year",ctx.year).eq("semester",semester).in("status",["PENDING","APPROVED"]).in("student_card",cards.slice(i,i+80)));
    for(const record of entries){
      const counter=byId.get(str(record.student_card));if(!counter)continue;
      if(record.status==="PENDING"){counter.pending++;continue;}
      if(record.status!=="APPROVED"||record.participated===false)continue;
      const minutes=Number(record.approved_minutes??record.minutes_total??0);
      if(!Number.isFinite(minutes)||minutes<0||minutes>1440)throw Error("SA49V_INVALID_EVIDENCE");
      counter.approved++;
      if(record.activity_kind==="SPECIAL")counter.special+=minutes;else counter.normal+=minutes;
    }
  }
  const stored=old?.results;
  if(stored!=null&&(typeof stored!=="object"||Array.isArray(stored)))throw Error("SA49V_INVALID_SAVED_RESULT");
  const saved=(stored??{}) as Record<string,unknown>;
  const rows=students.map(s=>{
    const counts=byId.get(s.id)!;
    const candidate=saved[s.id];
    if(candidate!=null&&!verdicts.has(candidate as Evaluation))throw Error("SA49V_INVALID_SAVED_VALUE");
    return {...s,...counts,total:counts.normal+counts.special,result:(candidate??"PENDING") as Evaluation};
  });
  return {year:ctx.year,semester,room,rows,revision:Number(old?.revision??0),updatedAt:old?.updated_at??null,
    historicCount:Object.keys(saved).filter(id=>!byId.has(id)).length,legacyExcluded:true};
}
function parseSemester(v:unknown){const n=Number(v);if((v!=="1"&&v!=="2"&&v!==1&&v!==2)||![1,2].includes(n))throw new Denied("กรุณาเลือกภาคเรียน",400);return n;}
function failure(error:unknown){
  if(error instanceof Denied)return respond({error:error.message},error.status);
  console.error("SA49.2 volunteer evaluation",error instanceof Error?error.message:"unknown");
  return respond({error:"ไม่สามารถโหลดหรือบันทึกผลได้ กรุณาตรวจสอบฐานข้อมูล SA-49.2"},500);
}
export async function GET(req:NextRequest){
  try{
    const ctx=await context(req);
    const roomKey=req.nextUrl.searchParams.get("room")||"";
    const semester=parseSemester(req.nextUrl.searchParams.get("semester")??"2");
    if(!roomKey){
      const overview={year:ctx.year,admin:ctx.admin,rooms:ctx.rooms,
        defaultSemester:ctx.academicPeriod.semester,registryReady:ctx.year===ctx.academicPeriod.academicYear};
      if(req.nextUrl.searchParams.get("initial")!=="1"||!ctx.rooms.length)return respond(overview);
      try {
        return respond({...overview,initial:await detail(ctx,ctx.rooms[0].key,ctx.academicPeriod.semester)});
      }catch(e){
        // A problem with the first roster must not block access to the other rooms.
        return respond({...overview,initialError:e instanceof Denied?e.message:"โหลดผลห้องแรกไม่สำเร็จ กรุณารีเฟรช"});
      }
    }
    return respond(await detail(ctx,roomKey,semester));
  }catch(e){return failure(e);}
}
export async function POST(req:NextRequest){
  try{
    const ctx=await context(req);
    if(ctx.year!==ctx.academicPeriod.academicYear)throw new Denied("ปีทะเบียนยังไม่ตรงกับปฏิทินกลาง กรุณาเตรียมทะเบียนและสิทธิ์ครูปีใหม่ก่อนบันทึกผล",409);
    const raw=await req.text();if(raw.length>150000)throw new Denied("ข้อมูลมากเกินกำหนด",413);
    let body:Record<string,unknown>;
    try{body=JSON.parse(raw) as Record<string,unknown>;}catch{throw new Denied("ข้อมูล JSON ไม่ถูกต้อง",400);}
    if(!body||typeof body!=="object"||Array.isArray(body))throw new Denied("ข้อมูลไม่ถูกต้อง",400);
    if(body.confirmed!==true)throw new Denied("กรุณายืนยันผลประเมินก่อนบันทึก",400);
    const semester=parseSemester(body.semester);
    const room=ctx.rooms.find(x=>x.key===body.room);
    if(!room)throw new Denied("ไม่มีสิทธิ์ประเมินห้องนี้",403);
    const revision=body.revision;
    if(typeof revision!=="number"||!Number.isSafeInteger(revision)||revision<0||revision>=2147483647)throw new Denied("รหัสรุ่นข้อมูลไม่ถูกต้อง",400);
    if(!Array.isArray(body.results))throw new Denied("ผลประเมินต้องเป็นรายการ",400);
    const students=await verifiedRoster(ctx,room);
    if(!students.length)throw new Denied("ไม่มีนักเรียนในทะเบียน",409);
    if(body.results.length!==students.length)throw new Denied("จำนวนผู้ประเมินไม่ตรงกับทะเบียนปัจจุบัน",409);
    const ids=new Set(students.map(x=>x.id));
    const values:Record<string,Evaluation>={};
    for(const entry of body.results){
      if(!entry||typeof entry!=="object"||Array.isArray(entry))throw new Denied("รายการผลไม่ถูกต้อง",400);
      const row=entry as Row,id=row.id,v=row.result;
      if(typeof id!=="string"||!ids.has(id)||Object.prototype.hasOwnProperty.call(values,id)||!verdicts.has(v as Evaluation)){
        throw new Denied("รายชื่อหรือผลประเมินไม่ตรงกับทะเบียน",409);
      }
      values[id]=v as Evaluation;
    }
    if(Object.keys(values).length!==students.length)throw new Denied("ผลประเมินไม่ครบทุกคน",409);
    const old=await getEvaluation(ctx,room,semester);
    if(Number(old?.revision??0)!==revision)throw new Denied("มีครูอีกท่านบันทึกแล้ว กรุณาโหลดผลล่าสุด",409);
    const {data,error}=await ctx.db.rpc("sa49_save_volunteer_evaluation",{
      p_year:ctx.year,p_semester:semester,p_grade:room.grade,p_room:room.room,
      p_expected_revision:revision,p_results:values,p_actor:ctx.userId,
    });
    if(error){
      if(error.message.includes("SA49V_REVISION_CONFLICT"))throw new Denied("มีครูอีกท่านบันทึกแล้ว กรุณาโหลดผลล่าสุด",409);
      if(error.message.includes("SA49V_INVALID"))throw new Denied("ผลประเมินไม่ถูกต้อง",400);
      throw Error(`SA49V_RPC_${error.code}`);
    }
    return respond({status:"SAVED",revision:Number(data),count:students.length,acknowledgedAt:new Date().toISOString()});
  }catch(e){return failure(e);}
}
