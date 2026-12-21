import { NextRequest, NextResponse } from "next/server";
import { clean } from "@/lib/sa-activity-match";
import { context, roster, selectItem, checkedDate, Denied, type Ctx } from "@/lib/sa49-uniform-context";
import { initialCalendar, loadSchoolCalendars, periodForYear } from "@/lib/sa49-academic-calendar";

type Row = Record<string, unknown>;
type Verdict = "PASS" | "FAIL" | "PENDING";
const STATUS = new Set(["มา", "ขาด", "ลา", "ป่วย"]);
const VALID = new Set<Verdict>(["PASS", "FAIL", "PENDING"]);
const TABLE = "sa49_uniform_evaluations";
const reply = (value: unknown, status = 200) => NextResponse.json(value, { status, headers: { "Cache-Control": "private, no-store", "Vary": "Authorization", "X-Content-Type-Options": "nosniff" } });
const deny = (message: string, status = 400): never => { throw new Denied(message, status); };
function term(v: unknown): number { if(v!=="1" && v!=="2" && v!==1 && v!==2)deny("กรุณาเลือกภาคเรียนที่ 1 หรือ 2"); return Number(v); }
async function interval(ctx: Ctx, semester: number, a: unknown, b: unknown) {
  const year=ctx.year;
  const config=(await loadSchoolCalendars(ctx.db)).find(r=>r.academic_year===year)??initialCalendar(year);
  const termWindow=periodForYear(config,semester as 1|2);
  if(a!=null && a!=="" && typeof a!=="string")deny("วันที่เริ่มต้นไม่ถูกต้อง");
  if(b!=null && b!=="" && typeof b!=="string")deny("วันที่สิ้นสุดไม่ถูกต้อง");
  const from = checkedDate(a || termWindow.startsOn, year);
  const requestedEnd=b || (termWindow.endsOn<ctx.academicPeriod.today?termWindow.endsOn:ctx.academicPeriod.today);
  const to = checkedDate(requestedEnd, year);
  if(from<termWindow.startsOn || to>termWindow.endsOn) deny("ช่วงหลักฐานต้องอยู่ในภาคเรียนที่เลือก");
  if (from > to) deny("ช่วงหลักฐานไม่ถูกต้อง (เริ่มต้นต้องไม่เกินสิ้นสุด)");
  return {from,to};
}
function validVerdict(value: unknown): value is Verdict { return typeof value === "string" && VALID.has(value as Verdict); }
function resultMap(value: unknown): Record<string, Verdict> {
  if(value == null)return {};
  if(typeof value!=="object" || Array.isArray(value))throw Error("invalid evaluation results");
  const output: Record<string,Verdict>={};
  for(const [id,v] of Object.entries(value)){
    if(!/^[a-zA-Z0-9]+$/.test(id) || !validVerdict(v))throw Error("invalid stored evaluation");
    output[id]=v;
  }
  return output;
}
async function saved(ctx: Ctx, item: {activity_name:string;grade:string}, semester: number) {
  const {data,error}=await ctx.db.from(TABLE).select("results,revision,evidence_from,evidence_to,updated_at")
    .eq("academic_year",ctx.year).eq("activity_name",item.activity_name).eq("grade",item.grade)
    .eq("semester",semester).maybeSingle();
  if(error)throw Error("SA49 evaluation storage not ready");
  return data;
}
async function detail(ctx:Ctx,id:unknown,semesterValue:unknown,fromValue:unknown,toValue:unknown) {
  const item=selectItem(ctx,id);
  const semester=term(semesterValue),{from,to}=await interval(ctx,semester,fromValue,toValue);
  const [{students,unmatched,duplicateCollapsed},existing,sessionsResult]=await Promise.all([
    roster(ctx,item),saved(ctx,item,semester),
    ctx.db.from("sa42_uniform_attendance_sessions").select("attendance_date,marks")
      .eq("academic_year",ctx.year).eq("activity_name",item.activity_name).eq("grade",item.grade)
      .gte("attendance_date",from).lte("attendance_date",to).order("attendance_date",{ascending:true})
      .limit(400),
  ]);
  if(sessionsResult.error)throw Error("SA42 attendance evidence unavailable");
  const sessions=(sessionsResult.data??[]) as Row[];
  if(sessions.length===400)throw Error("มีข้อมูลเช็คชื่อจำนวนมากเกินขอบเขต กรุณาเลือกช่วงวันที่ให้แคบลง");
  const keys=new Set(students.map(s=>clean(s.id)));
  const counters=new Map<string,{present:number;absent:number;leave:number;sick:number;recorded:number}>();
  for(const key of keys)counters.set(key,{present:0,absent:0,leave:0,sick:0,recorded:0});
  for(const session of sessions){
    if(!session.marks||typeof session.marks!=="object"||Array.isArray(session.marks))throw Error("SA42 evidence has invalid marks");
    for(const [key,status] of Object.entries(session.marks as Record<string,unknown>)){
      if(!STATUS.has(String(status)))continue;
      const counter=counters.get(key);if(!counter)continue;
      if(status==="มา")counter.present++;
      if(status==="ขาด")counter.absent++;
      if(status==="ลา")counter.leave++;
      if(status==="ป่วย")counter.sick++;
      counter.recorded++;
    }
  }
  const old=resultMap(existing?.results);
  const rows=students.map(s=>{
    const id=clean(s.id),c=counters.get(id)!;
    return {...s,id,counts:{present:c.present,absent:c.absent,leave:c.leave,sick:c.sick,
      unrecorded:Math.max(0,sessions.length-c.recorded)},result:old[id]??"PENDING"};
  });
  return {item,year:ctx.year,semester,from,to,rows,sessionCount:sessions.length,
    unmatched,duplicateCollapsed,revision:existing?.revision??0,updatedAt:existing?.updated_at??null,
    evidenceFrom:existing?.evidence_from??null,evidenceTo:existing?.evidence_to??null,
    historicalEvaluations:Object.keys(old).filter(x=>!keys.has(x)).length};
}
function failure(e:unknown){
  if(e instanceof Denied)return reply({error:e.message},e.status);
  console.error("SA49 uniform evaluation:",e instanceof Error?e.message:"unknown");
  return reply({error:"โหลดหรือบันทึกผลประเมินไม่ได้ ตรวจสอบ SQL SA-49 และสิทธิ์ฐานข้อมูล"},500);
}
export async function GET(req:NextRequest){
  try{
    const ctx=await context(req),id=req.nextUrl.searchParams.get("id");
    const base={year:ctx.year,teacherName:ctx.teacherName,admin:ctx.admin,items:ctx.items,review:ctx.reviewCount,
      defaultSemester:ctx.academicPeriod.semester,calendarPeriod:ctx.academicPeriod,
      registryReady:ctx.year===ctx.academicPeriod.academicYear};
    if(!id){
      if(req.nextUrl.searchParams.get("initial")==="1" && ctx.items.length){
        const first=ctx.items[0];
        return reply({...base,initial:await detail(ctx,first.id,req.nextUrl.searchParams.get("semester")||String(ctx.academicPeriod.semester),null,null)});
      }
      return reply(base);
    }
    return reply(await detail(ctx,id,req.nextUrl.searchParams.get("semester"),req.nextUrl.searchParams.get("from"),req.nextUrl.searchParams.get("to")));
  }catch(e){return failure(e);}
}
export async function POST(req:NextRequest){
  try{
    const ctx=await context(req);
    const raw=await req.text();if(raw.length>150000)deny("ข้อมูลมากเกินกำหนด",413);
    let body:Record<string,unknown>;
    try{body=JSON.parse(raw);}catch{ return reply({error:"ข้อมูล JSON ไม่ถูกต้อง"},400); }
    if(!body||typeof body!=="object"||Array.isArray(body))deny("ข้อมูลบันทึกไม่ถูกต้อง");
    if(ctx.year!==ctx.academicPeriod.academicYear)deny("ปีทะเบียนยังไม่ตรงกับปฏิทินกลาง ห้ามบันทึกผลลงปีเก่า กรุณาให้แอดมินเตรียมปีการศึกษาใหม่",409);
    const item=selectItem(ctx,body.id),semester=term(body.semester),{from,to}=await interval(ctx,semester,body.from,body.to);
    const revision=body.revision;
    const submittedResults: unknown=body.results;
    if(body.confirmed!==true||typeof revision!=="number"||!Number.isSafeInteger(revision)||revision<0||revision>=2147483647)
      deny("กรุณายืนยันผลประเมินก่อนบันทึก");
    if(!Array.isArray(submittedResults))return reply({error:"กรุณายืนยันผลประเมินก่อนบันทึก"},400);
    const results:unknown[]=submittedResults;
    const [verified,previous]=await Promise.all([roster(ctx,item),saved(ctx,item,semester)]);
    if(!verified.students.length)deny("ไม่พบนักเรียนในทะเบียนกลาง",409);
    if(verified.unmatched>0)deny("มีข้อมูลทะเบียนนักเรียนไม่ตรงกัน กรุณาให้แอดมินตรวจสอบก่อนประเมิน",409);
    if(Number(previous?.revision??0)!==revision)deny("มีครูอีกท่านบันทึกไปแล้ว กรุณาโหลดผลล่าสุดก่อน",409);
    const allowed=new Set(verified.students.map(r=>clean(r.id)));
    if(results.length!==allowed.size)deny("จำนวนรายชื่อไม่ตรงกับทะเบียนปัจจุบัน",409);
    const output:Record<string,Verdict>={};
    for(const row of results){
      if(!row||typeof row!=="object"||Array.isArray(row))deny("รายการประเมินไม่ถูกต้อง",409);
      const id=(row as Row).id,v=(row as Row).result;
      if(typeof id!=="string")return reply({error:"รายชื่อหรือผลประเมินไม่ถูกต้อง"},409);
      if(!allowed.has(id)||Object.hasOwn(output,id)||!validVerdict(v))return reply({error:"รายชื่อหรือผลประเมินไม่ถูกต้อง"},409);
      output[id]=v;
    }
    if(Object.keys(output).length!==allowed.size)deny("รายการนักเรียนไม่ครบ",409);
    const {data,error}=await ctx.db.rpc("sa49_save_uniform_evaluation",{
      p_year:ctx.year,p_activity:item.activity_name,p_grade:item.grade,p_semester:semester,
      p_revision:revision,p_results:output,p_from:from,p_to:to,p_actor:ctx.userId,
    });
    if(error){
      if(error.message.includes("SA49_REVISION_CONFLICT"))deny("มีครูอีกท่านบันทึกแล้ว กรุณาโหลดใหม่ก่อน",409);
      if(error.message.includes("SA49_INVALID"))deny("ข้อมูลประเมินไม่ถูกต้อง",400);
      throw Error("SA49 database write failed: "+error.code);
    }
    return reply({status:"SAVED",revision:Number(data),count:allowed.size,semester});
  }catch(e){return failure(e);}
}
