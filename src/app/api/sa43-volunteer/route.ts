import { validateActivityYear, confirmedTermCalendar, semesterForActivityDate, type ConfirmedTermCalendar } from "@/lib/sa49/activity-year-bridge";
import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { notifyAdvisersForRecord } from "@/lib/sa43-advisor-mail";

// SA-43A.1: all writes are server-only, using the current-year central student master.
type Row = Record<string, unknown>;
type Role = "student" | "teacher" | "admin";
type Room = { grade: string; room: string; students: { card: string; name: string; no: number | null }[] };
const TABLE = "sa43_social_records";
const STATUSES = new Set(["PENDING", "APPROVED", "REJECTED"]);
const authOpts = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
const reply = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "private, no-store", "Vary": "Authorization", "X-Content-Type-Options": "nosniff" },
});
class Denied extends Error { constructor(message: string, readonly status = 403) { super(message); } }
const str = (v: unknown) => String(v ?? "").trim().normalize("NFC");
const normGrade = (v: unknown) => str(v).replace(/^ม\.\s*/, "");
const dateToday = () => {
  const parts = new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Bangkok",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const pick = (x: string) => parts.find(p => p.type === x)?.value || "";
  return `${pick("year")}-${pick("month")}-${pick("day")}`;
};
async function all(db: SupabaseClient, table: string, fields: string, order: string, filter?: (q: any) => any): Promise<Row[]> {
  const out: Row[] = [];
  for (let offset = 0; offset < 50000; offset += 500) {
    let q = db.from(table).select(fields).order(order, {ascending: true});
    if (filter) q = filter(q);
    const {data,error} = await q.range(offset, offset + 499);
    if (error || !Array.isArray(data)) throw Error(`SA43_READ_${table}`);
    const batch = data as unknown as Row[];
    out.push(...batch);
    if (batch.length < 500) return out;
  }
  throw new Denied("รายการมากเกินขอบเขตการรายงาน กรุณาจำกัดปีการศึกษา", 413);
}
async function actor(req: NextRequest) {
  const token = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") || "")?.[1];
  if (!token) throw new Denied("กรุณาเข้าสู่ระบบก่อนใช้งาน", 401);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !secret) throw new Denied("การเชื่อมต่อฐานข้อมูลฝั่งเซิร์ฟเวอร์ไม่พร้อม", 503);
  const caller = createClient(url, anon, {auth: authOpts, global: {headers: {Authorization: `Bearer ${token}`}}});
  const {data: authData, error: authError} = await caller.auth.getUser(token);
  if (authError || !authData.user) throw new Denied("กรุณาเข้าสู่ระบบใหม่", 401);
  const user = authData.user;
  const db = createClient(url, secret, {auth: authOpts});
  const [profileResult, settings, centralRow] = await Promise.all([
    db.from("profiles").select("id,role,student_id_card,grade_level,classroom,full_name").eq("id",user.id).maybeSingle(),
    all(db, "system_settings", "academic_year", "academic_year"),
    db.from("sa_central_academic_year_config").select("academic_year,revision").eq("id",1).maybeSingle(),
  ]);
  if (profileResult.error) throw Error("SA43_PROFILE_LOOKUP");
  const years = [...new Set(settings.map(s => str(s.academic_year)).filter(Boolean))];
  if (years.length !== 1 || !/^25\d{2}$/.test(years[0])) throw new Denied("ไม่สามารถยืนยันปีการศึกษาปัจจุบัน", 409);
  const central = validateActivityYear(centralRow, years[0]);
  if (!central.ok) throw new Denied(central.message, central.status);
  const profile = profileResult.data;
  const email = str(user.email).toLowerCase();
  const role = str(profile?.role).toLowerCase();
  const allow = (process.env.STUDENT_ADMIN_EMAILS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  const admin = role === "admin" && allow.includes(email);
  if (role === "admin" && !admin) throw new Denied("บัญชีแอดมินไม่ได้อยู่ในรายการผู้ดูแลระบบ");
  let type: Role;
  if (admin) type = "admin";
  else if (role === "student") type = "student";
  else if (role === "teacher" || !profile) type = "teacher";
  else throw new Denied("บัญชีไม่มีสิทธิ์ใช้งานกิจกรรมเพื่อสังคม");
  if (type !== "student" && (!email.endsWith("@chiangkham.ac.th") || !user.email_confirmed_at || !user.identities?.some((i: {provider:string}) => i.provider === "google"))) {
    throw new Denied("ครูต้องใช้ Google Workspace โรงเรียนที่ยืนยันแล้ว");
  }
  if (type === "student" && !str(profile?.student_id_card)) throw new Denied("ยังไม่เชื่อมบัญชีนักเรียนกับทะเบียนกลาง");
  return {db,caller,user,profile,year:central.year,type};
}
type Ctx = Awaited<ReturnType<typeof actor>>;
async function masterByCards(ctx: Ctx, cards: string[]): Promise<Map<string, Row>> {
  const result = new Map<string, Row>();
  for (let offset = 0; offset < cards.length; offset += 80) {
    const found = await all(ctx.db, "student_database", "id,student_id_card,full_name,grade_level,classroom,no,is_active", "id",
      q => q.in("student_id_card",cards.slice(offset,offset+80)).eq("is_active",true));
    for (const row of found) {
      const card = str(row.student_id_card);
      if (result.has(card)) throw new Denied("ทะเบียนนักเรียนมีรหัสซ้ำ กรุณาแจ้งแอดมินก่อนบันทึก",409);
      result.set(card,row);
    }
  }
  return result;
}
function strictDay(day: unknown, year: string, calendar: ConfirmedTermCalendar | null): {date: string; semester: number} {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      Number.isNaN(Date.parse(day + "T00:00:00Z")) || new Date(day + "T00:00:00Z").toISOString().slice(0,10) !== day ||
      day > dateToday()) {
    throw new Denied("วันที่กิจกรรมไม่ถูกต้อง หรือไม่อยู่ในปีการศึกษาปัจจุบัน",400);
  }
  if (!calendar || calendar.academic_year !== year) {
    throw new Denied("ยังไม่มีปฏิทินปีการศึกษาที่โรงเรียนยืนยัน กรุณาติดต่อแอดมิน",409);
  }
  const semester = semesterForActivityDate(day, calendar);
  if (!semester) throw new Denied("วันที่กิจกรรมอยู่นอกช่วงภาคเรียนที่โรงเรียนยืนยัน",400);
  return {date:day,semester};
}
function details(body: any, year: string, calendar: ConfirmedTermCalendar | null) {
  const activity_name = str(body?.activity_name).replace(/\s+/g," ");
  const description = str(body?.description);
  const h = Number(body?.hours), m = Number(body?.minutes);
  if (activity_name.length<2||activity_name.length>200||description.length>2000 ||
      !Number.isInteger(h)||!Number.isInteger(m)||h<0||m<0||m>=60||h>24||h*60+m<1||h*60+m>1440) {
    throw new Denied("กรุณาระบุชื่อกิจกรรมและจำนวนชั่วโมง/นาทีให้ถูกต้อง",400);
  }
  const evidence_urls = Array.isArray(body?.evidence_urls) ? body.evidence_urls.map(str) : (body?.evidence_url ? [str(body.evidence_url)] : []);
  if (evidence_urls.length > 4 || new Set(evidence_urls).size !== evidence_urls.length ||
      evidence_urls.some((u:string)=>u.length>1500 || !/^https:\/\//i.test(u)))
    throw new Denied("แนบลิงก์รูปหลักฐานได้สูงสุด 4 ภาพ (https เท่านั้น)",400);
  return {activity_name,description,minutes_total:h*60+m,evidence_url:evidence_urls[0]||null,evidence_urls,...strictDay(body?.activity_date,year,calendar)};
}
async function myStudent(ctx: Ctx) {
  if (ctx.type!=="student") throw new Denied("เฉพาะนักเรียน");
  const card = str(ctx.profile?.student_id_card);
  const master = (await masterByCards(ctx,[card])).get(card);
  if (!master || normGrade(master.grade_level)!==normGrade(ctx.profile?.grade_level) || str(master.classroom)!==str(ctx.profile?.classroom)) {
    throw new Denied("บัญชีนักเรียนไม่ตรงกับทะเบียนกลาง กรุณาให้แอดมินตรวจสอบ",409);
  }
  return {card,name:str(master.full_name),grade:normGrade(master.grade_level),room:str(master.classroom)};
}
async function myRooms(ctx: Ctx): Promise<Room[]> {
  if (ctx.type==="student") throw new Denied("เฉพาะครูที่ปรึกษาและแอดมิน");
  if (ctx.type==="admin") {
    const students = await all(ctx.db,"student_database","id,student_id_card,full_name,grade_level,classroom,no,is_active","id",q=>q.eq("is_active",true));
    const grouped = new Map<string,Room>();
    for (const row of students) {
      const grade = normGrade(row.grade_level), room = str(row.classroom), card = str(row.student_id_card);
      if (!grade || !room || !card) continue;
      const key = JSON.stringify([grade,room]);
      if (!grouped.has(key)) grouped.set(key,{grade,room,students:[]});
      grouped.get(key)!.students.push({card,name:str(row.full_name),no:typeof row.no === "number"?row.no:null});
    }
    return [...grouped.values()].sort((a,b)=>Number(a.grade)-Number(b.grade)||Number(a.room)-Number(b.room));
  }
  const {data,error} = await ctx.caller.rpc("sa_advisor_my_class_23a");
  if (error || !data || !Array.isArray(data.rooms) || str(data.academicYear)!==ctx.year) {
    throw new Denied("ไม่สามารถยืนยันห้องที่ปรึกษาประจำปีปัจจุบัน",403);
  }
  return (data.rooms as any[]).map(r=>({
    grade:normGrade(r.grade),room:str(r.room),
    students:Array.isArray(r.students)?r.students.map((s:any)=>({card:str(s.student_card),name:str(s.name),no:typeof s.no==="number"?s.no:null})):[],
  }));
}
async function authorizedCards(ctx: Ctx, targetCards: string[]): Promise<Set<string>> {
  const rooms = await myRooms(ctx);
  const counts = new Map<string,number>();
  for (const room of rooms) for (const s of room.students) counts.set(s.card,(counts.get(s.card)||0)+1);
  const allowed = new Set<string>();
  for (const card of targetCards) {
    if (!card || counts.get(card)!==1) throw new Denied("รายชื่อนักเรียนไม่มีสิทธิ์หรือซ้ำกันในห้องที่ปรึกษา",403);
    allowed.add(card);
  }
  const masters = await masterByCards(ctx,[...allowed]);
  for (const room of rooms) for (const s of room.students) if (allowed.has(s.card)) {
    const master = masters.get(s.card);
    if (!master || normGrade(master.grade_level)!==room.grade || str(master.classroom)!==room.room) {
      throw new Denied("ข้อมูลชั้น/ห้องไม่ตรงทะเบียนนักเรียนกลาง",409);
    }
  }
  return allowed;
}
function serializeNew(row: Row) {
  return {key:`new:${row.id}`,event_key:str(row.event_key),activity_kind:str(row.activity_kind||"NORMAL"),
    event_scope:str(row.event_scope||"INDIVIDUAL"),participated:row.participated!==false,
    approved_minutes:Number(row.approved_minutes??row.minutes_total??0),
    evidence_urls:Array.isArray(row.evidence_urls)?row.evidence_urls.map(str):[],
    student_card:str(row.student_card),activity_name:str(row.activity_name),
    activity_date:str(row.activity_date),description:str(row.description),
    hours:Math.floor(Number(row.minutes_total||0)/60),minutes:Number(row.minutes_total||0)%60,
    status:str(row.status),source:str(row.source),evidence_url:str(row.evidence_url),
    academic_year:str(row.academic_year),semester:row.semester,created_at:str(row.created_at),revision:row.revision,legacy:false};
}
function serializeLegacy(row: Row, card: string) {
  return {key:`legacy:${row.id}`,student_card:card,activity_name:str(row.activity_name),activity_date:str(row.activity_date),
    description:str(row.description),hours:Number(row.hours||0),minutes:Number(row.minutes||0),
    status:str(row.status),source:"LEGACY",evidence_url:str(row.drive_url),academic_year:null,semester:null,
    event_key:"",activity_kind:"NORMAL",event_scope:"INDIVIDUAL",participated:true,
    approved_minutes:(Number(row.hours||0)*60+Number(row.minutes||0)),evidence_urls:[],
    created_at:str(row.created_at),legacy:true};
}
const recordFields = "id,academic_year,semester,student_card,activity_name,activity_date,minutes_total,description,evidence_url,evidence_urls,status,source,event_key,event_scope,participated,approved_minutes,activity_kind,created_at,revision";
async function recordsFor(ctx: Ctx, cards: string[], allowLegacy: boolean) {
  const [records,legacy]=await Promise.all([(async()=>{
  const records: ReturnType<typeof serializeNew>[] = [];
  for (let i=0;i<cards.length;i+=80) {
    const chunk=cards.slice(i,i+80);
    const rows=await all(ctx.db,TABLE,recordFields,"id",q=>q.eq("academic_year",ctx.year).in("student_card",chunk));
    records.push(...rows.map(serializeNew));
  }
  return records;
  })(),(async()=>{
  const legacy: ReturnType<typeof serializeLegacy>[] = [];
  if (allowLegacy && cards.length) {
    const p:Row[]=[];
    for (let i=0;i<cards.length;i+=80) p.push(...await all(ctx.db,"profiles","id,student_id_card,role","id",q=>q.eq("role","student").in("student_id_card",cards.slice(i,i+80))));
    const counts=new Map<string,number>();for (const row of p) counts.set(str(row.student_id_card),(counts.get(str(row.student_id_card))||0)+1);
    const good=p.filter(row=>counts.get(str(row.student_id_card))===1);
    const byId=new Map(good.map(row=>[str(row.id),str(row.student_id_card)]));
    const ids=[...byId.keys()];
    for(let i=0;i<ids.length;i+=80){
      const rows=await all(ctx.db,"volunteer_records","id,student_id,activity_name,activity_date,hours,minutes,description,drive_url,status,created_at","id",q=>q.in("student_id",ids.slice(i,i+80)));
      for (const row of rows) {const card=byId.get(str(row.student_id));if(card)legacy.push(serializeLegacy(row,card));}
    }
  }
  return legacy;
  })()]);
  return [...records,...legacy].sort((a,b)=>b.created_at.localeCompare(a.created_at));
}
function errorReply(error: unknown) {
  if (error instanceof Denied) return reply({error:error.message},error.status);
  const message=error instanceof Error?error.message:"unknown";
  console.error("SA43 volunteer failed",message);
  if(message.includes("SA43_READ_system_settings")||message.includes("SA43_PROFILE_LOOKUP"))
    return reply({error:"ไม่สามารถตรวจสอบปีการศึกษาหรือบัญชีผู้ใช้ได้ กรุณาตรวจฐานข้อมูลกลาง",code:"SA43_CORE_LOOKUP_ERROR"},503);
  if(/SA43_READ_sa43_social_records|SA43_READ_sa43_activity_catalog|SA43_ADMIN_LIST|SA43_GROUP_LIST|SA43_CATALOG_WRITE|SA43_GROUP_WRITE_|SA43_CREATE_|SA43_REVIEW_READ|SA43_REVIEW_WRITE/.test(message))
    return reply({error:"ฐานข้อมูลกิจกรรมเพื่อสังคม SA-43 ยังไม่พร้อม กรุณาตรวจผล SQL ติดตั้ง SA-43A.1 และ SA-43A.2",code:"SA43_DB_NOT_READY"},503);
  return reply({error:"ระบบกิจกรรมเพื่อสังคมขัดข้อง กรุณาตรวจสอบฐานข้อมูล SA-43",code:"SA43_SERVER_ERROR"},500);
}
function catalogRows(ctx:Ctx){return all(ctx.db,"sa43_activity_catalog","id,name,activity_kind,default_minutes,is_active","id",q=>q.eq("academic_year",ctx.year).eq("is_active",true));}
export async function GET(req: NextRequest) {
  try {
    const ctx = await actor(req);
    const scope=req.nextUrl.searchParams.get("scope")||ctx.type;
    if (scope==="student") {
      const student=await myStudent(ctx);
      const records=await recordsFor(ctx,[student.card],true);
      const totalMinutes=records.filter(r=>!r.legacy && r.status==="APPROVED" && r.participated).reduce((s,r)=>s+r.approved_minutes,0);
      return reply({year:ctx.year,student,records,totalMinutes,legacyNotIncluded:true});
    }
    if(scope==="group-admin"){
      if(ctx.type!=="admin")throw new Denied("เฉพาะแอดมิน",403);
      const [rooms,items,list]=await Promise.all([myRooms(ctx),catalogRows(ctx),
        ctx.db.rpc("sa43_list_group_events",{p_year:ctx.year,p_limit:50})]);
      if(list.error)throw Error("SA43_GROUP_LIST");
      return reply({year:ctx.year,rooms,items,groups:list.data??[]});
    }
    if (scope==="teacher") {
      const catalog=req.nextUrl.searchParams.get("catalog")==="1"?catalogRows(ctx).catch(()=>null):undefined;
      const rooms=await myRooms(ctx);
      const counts=new Map<string,number>();for(const room of rooms)for(const s of room.students)counts.set(s.card,(counts.get(s.card)||0)+1);
      const cards=[...counts].filter(([card,n])=>!!card&&n===1).map(([card])=>card);
      const [records,items]=await Promise.all([recordsFor(ctx,cards,true),catalog]);
      return reply({year:ctx.year,rooms,records,items,unmatched:counts.size-cards.length});
    }
    if (scope==="roster") {
      const rooms=await myRooms(ctx);
      return reply({year:ctx.year,rooms});
    }
    if(scope==="catalog") {
      if(ctx.type==="student")throw new Denied("เฉพาะครูและผู้ดูแลระบบ",403);
      const data=await catalogRows(ctx);
      return reply({year:ctx.year,items:data});
    }
    if(scope==="groups") {
      if(ctx.type!=="admin")throw new Denied("เฉพาะแอดมิน",403);
      const {data,error}=await ctx.db.rpc("sa43_list_group_events",{p_year:ctx.year,p_limit:50});
      if(error)throw Error("SA43_GROUP_LIST");
      return reply({year:ctx.year,groups:data||[]});
    }
    if(scope==="group-detail") {
      if(ctx.type==="student")throw new Denied("เฉพาะครูและแอดมิน",403);
      const key=str(req.nextUrl.searchParams.get("event_key"));
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key))throw new Denied("รหัสกิจกรรมไม่ถูกต้อง",400);
      const rows=await all(ctx.db,TABLE,recordFields,"id",q=>q.eq("academic_year",ctx.year).eq("event_key",key));
      if(!rows.length||rows.some(r=>r.event_scope==="INDIVIDUAL"))throw new Denied("ไม่พบกิจกรรมกลุ่ม",404);
      if(ctx.type==="teacher"){
        if(rows[0].event_scope!=="ROOM")throw new Denied("เฉพาะแอดมินแก้กิจกรรมหลายห้องได้",403);
        await authorizedCards(ctx,rows.map(r=>str(r.student_card)));
      }
      return reply({year:ctx.year,records:rows.map(serializeNew)});
    }
    if (scope==="admin") {
      if (ctx.type!=="admin") throw new Denied("เฉพาะแอดมิน");
      const status=req.nextUrl.searchParams.get("status")||"PENDING";
      const source=req.nextUrl.searchParams.get("source")||"new";
      const page=Number(req.nextUrl.searchParams.get("page")||"0");
      if ((status!=="ALL"&&!STATUSES.has(status)) || !["new","legacy"].includes(source) ||
          !Number.isSafeInteger(page)||page<0||page>1000) throw new Denied("ตัวกรองไม่ถูกต้อง",400);
      const limit=50;
      if(source==="new"){
        let q=ctx.db.from(TABLE).select(recordFields,{count:"exact"}).eq("academic_year",ctx.year);
        if(status!=="ALL")q=q.eq("status",status);
        const res=await q.order("created_at",{ascending:false}).order("id",{ascending:false}).range(page*limit,page*limit+limit-1);
        if(res.error)throw Error("SA43_ADMIN_LIST");
        return reply({year:ctx.year,source,page,total:res.count||0,records:(res.data||[]).map((r:unknown)=>serializeNew(r as Row))});
      }
      let q=ctx.db.from("volunteer_records").select("id,student_id,activity_name,activity_date,hours,minutes,description,drive_url,status,created_at",{count:"exact"});
      if(status!=="ALL")q=q.eq("status",status);
      const res=await q.order("created_at",{ascending:false}).order("id",{ascending:false}).range(page*limit,page*limit+limit-1);
      if(res.error)throw Error("SA43_LEGACY_LIST");
      const ids=[...new Set((res.data||[]).map((r:{student_id:unknown})=>str(r.student_id)).filter(Boolean))];
      const profiles:Row[]=[];
      for(let i=0;i<ids.length;i+=80)profiles.push(...await all(ctx.db,"profiles","id,student_id_card,full_name,grade_level,classroom","id",p=>p.in("id",ids.slice(i,i+80))));
      const profileById=new Map(profiles.map(p=>[str(p.id),p]));
      return reply({year:ctx.year,source,page,total:res.count||0,records:(res.data||[]).map((r:{student_id:unknown})=>serializeLegacy(r as unknown as Row,str(profileById.get(str(r.student_id))?.student_id_card)))});
    }
    if (scope==="report") {
      if (ctx.type!=="admin") throw new Denied("เฉพาะแอดมิน");
      const rows=await all(ctx.db,TABLE,"student_card,minutes_total,status,academic_year,approved_minutes,activity_kind,participated","id",q=>q.eq("academic_year",ctx.year));
      const summary=new Map<string,{approvedMinutes:number;normalMinutes:number;specialMinutes:number;absent:number;pending:number;rejected:number;approved:number}>();
      for(const row of rows){const card=str(row.student_card);
        if(!summary.has(card))summary.set(card,{approvedMinutes:0,normalMinutes:0,specialMinutes:0,absent:0,pending:0,rejected:0,approved:0});const s=summary.get(card)!;
        if(row.status==="APPROVED"){
          if(row.participated===false){s.absent++;continue;}
          s.approved++;const mins=Number(row.approved_minutes??row.minutes_total??0);s.approvedMinutes+=mins;
          if(row.activity_kind==="SPECIAL")s.specialMinutes+=mins;else s.normalMinutes+=mins;
        }else if(row.status==="PENDING")s.pending++;else s.rejected++;
      }
      return reply({year:ctx.year,summary:[...summary].map(([student_card,s])=>({student_card,...s})),legacyExcluded:true});
    }
    throw new Denied("คำขอไม่ถูกต้อง",400);
  }catch(e){return errorReply(e);}
}
export async function POST(req: NextRequest) {
  try {
    const ctx=await actor(req);
    const body:any=await req.json().catch(()=>null);
    if(body?.mode==="catalog"){
      if(ctx.type!=="admin")throw new Denied("เฉพาะแอดมินเพิ่มกิจกรรมกลางได้",403);
      const name=str(body?.name).replace(/\s+/g," ");
      const kind=str(body?.activity_kind),minutes=Number(body?.minutes_total);
      if(name.length<2||name.length>200||!["NORMAL","SPECIAL"].includes(kind)||!Number.isInteger(minutes)||minutes<1||minutes>1440)
        throw new Denied("ข้อมูลกิจกรรมกลางไม่ถูกต้อง",400);
      const result=await ctx.db.from("sa43_activity_catalog").upsert({academic_year:ctx.year,name,activity_kind:kind,default_minutes:minutes,created_by:ctx.user.id,is_active:true},{onConflict:"academic_year,name,activity_kind"});
      if(result.error)throw Error("SA43_CATALOG_WRITE");
      return reply({ok:true});
    }
    const calendar=await confirmedTermCalendar(ctx.db,ctx.year);
    const form=details(body,ctx.year,calendar);
    if(body?.mode==="group") {
      if(ctx.type==="student")throw new Denied("นักเรียนไม่สามารถสร้างกิจกรรมกลุ่ม",403);
      const scope=str(body?.scope);
      if(!["ROOM","JUNIOR","SENIOR","ALL"].includes(scope)|| (ctx.type==="teacher"&&scope!=="ROOM"))
        throw new Denied("กลุ่มเป้าหมายไม่อยู่ในสิทธิ์",403);
      const activity_kind=str(body?.activity_kind);
      if(!["NORMAL","SPECIAL"].includes(activity_kind)|| (scope!=="ROOM"&&activity_kind!=="SPECIAL"))throw new Denied("ประเภทกิจกรรมไม่ถูกต้อง",400);
      const rooms=await myRooms(ctx);
      const grade=normGrade(body?.grade), room=str(body?.room);
      const chosen=rooms.filter(r=>scope==="ALL" || (scope==="JUNIOR"&&["1","2","3"].includes(r.grade)) ||
        (scope==="SENIOR"&&["4","5","6"].includes(r.grade)) || (scope==="ROOM"&&r.grade===grade&&r.room===room));
      if(!chosen.length)throw new Denied("ไม่พบกลุ่มเป้าหมายที่มีสิทธิ์",403);
      const roster=new Map<string,{grade:string;room:string}>();
      for(const r of chosen)for(const st of r.students){
        if(!st.card||roster.has(st.card))throw new Denied("รายชื่อนักเรียนซ้ำหรือไม่สมบูรณ์ กรุณาตรวจทะเบียนกลาง",409);
        roster.set(st.card,{grade:r.grade,room:r.room});
      }
      if(!roster.size||roster.size>4500)throw new Denied("ขนาดรายชื่อเกินขอบเขตที่รองรับ",413);
      const absent=body?.absent_cards;
      if(!Array.isArray(absent)||absent.length>4500||absent.some((c:unknown)=>typeof c!=="string"))throw new Denied("ข้อมูลผู้ไม่เข้าร่วมไม่ถูกต้อง",400);
      const absentSet=new Set(absent.map(str));
      if(absentSet.size!==absent.length||[...absentSet].some(c=>!roster.has(c)))throw new Denied("รายชื่อผู้ไม่เข้าร่วมไม่ตรงทะเบียนหรือมีซ้ำ",403);
      if(absentSet.size===roster.size)throw new Denied("ต้องมีผู้เข้าร่วมอย่างน้อย 1 คน",400);
      const event_key=str(body?.event_key);
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(event_key))throw new Denied("รหัสกิจกรรมไม่ถูกต้อง",400);
      // In one PostgREST upsert request; each target student is recorded (including absences).
      const records=[...roster].map(([card])=>({
        academic_year:ctx.year,semester:form.semester,student_card:card,
        activity_name:form.activity_name,activity_date:form.date,minutes_total:form.minutes_total,
        description:form.description,evidence_url:form.evidence_url,evidence_urls:form.evidence_urls,
        activity_kind,event_scope:scope,participated:!absentSet.has(card),
        approved_minutes:absentSet.has(card)?0:form.minutes_total,
        status:"APPROVED",source:ctx.type==="admin"?"ADMIN":"TEACHER",event_key,
        created_by:ctx.user.id,reviewed_by:ctx.user.id,reviewed_at:new Date().toISOString(),
      }));
      const {error}=await ctx.db.from(TABLE).upsert(records,{onConflict:"event_key,student_card",ignoreDuplicates:true});
      if(error)throw Error("SA43_GROUP_WRITE_"+error.code);
      return reply({ok:true,year:ctx.year,count:roster.size,participated:roster.size-absentSet.size,absent:absentSet.size,event_key});
    }
    const event_key=str(body?.event_key);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(event_key))throw new Denied("รหัสคำขอบันทึกไม่ถูกต้อง",400);
    let cards:string[];
    if(ctx.type==="student") {const student=await myStudent(ctx);cards=[student.card];if(body?.student_cards!==undefined)throw new Denied("นักเรียนเลือกบัญชีผู้อื่นไม่ได้");}
    else {
      const values=body?.student_cards;
      if(!Array.isArray(values)||!values.length||values.length>100||values.some((x:unknown)=>typeof x!=="string"))throw new Denied("เลือกนักเรียน 1–100 คนต่อครั้ง",400);
      cards=values.map(str);
      if(new Set(cards).size!==cards.length)throw new Denied("รายชื่อนักเรียนซ้ำกัน",400);
      await authorizedCards(ctx,cards);
    }
    const records=cards.map(card=>({
      academic_year:ctx.year,semester:form.semester,student_card:card,
      activity_name:form.activity_name,activity_date:form.date,minutes_total:form.minutes_total,
      description:form.description,evidence_url:form.evidence_url,evidence_urls:form.evidence_urls,
      activity_kind:"NORMAL",event_scope:"INDIVIDUAL",participated:true,approved_minutes:ctx.type==="student"?null:form.minutes_total,
      status:ctx.type==="student"?"PENDING":"APPROVED",
      source:ctx.type==="student"?"STUDENT":ctx.type==="admin"?"ADMIN":"TEACHER",
      event_key,created_by:ctx.user.id,
      reviewed_by:ctx.type==="student"?null:ctx.user.id,
      reviewed_at:ctx.type==="student"?null:new Date().toISOString(),
    }));
    const {error}=await ctx.db.from(TABLE).upsert(records,{onConflict:"event_key,student_card",ignoreDuplicates:true});
    if(error)throw Error("SA43_CREATE_"+error.code);
    // One email to EACH verified room adviser. Student writes remain successful
    // even if email transport is temporarily unavailable.
    let notification: Awaited<ReturnType<typeof notifyAdvisersForRecord>> | undefined;
    if (ctx.type==="student") {
      const found=await ctx.db.from(TABLE).select("id")
        .eq("event_key",event_key).eq("student_card",cards[0]).maybeSingle();
      if(!found.error && found.data?.id) notification=await notifyAdvisersForRecord(ctx.db,Number(found.data.id));
      else notification={state:"SEND_FAILED",queued:0,sent:0,message:"บันทึกกิจกรรมแล้ว แต่ยังไม่สามารถตรวจสอบคิวแจ้งครูได้"};
    }
    return reply({ok:true,saved:cards.length,year:ctx.year,...(notification?{notification}:{})});
  }catch(e){return errorReply(e);}
}
export async function PATCH(req: NextRequest) {
  try {
    const ctx=await actor(req);
    if(ctx.type==="student")throw new Denied("นักเรียนไม่สามารถอนุมัติรายการเองได้");
    const body:any=await req.json().catch(()=>null);
    if(body?.mode==="cancel-group"){
      if(ctx.type!=="admin")throw new Denied("เฉพาะแอดมินยกเลิกกิจกรรมกลุ่มได้",403);
      const key=str(body?.event_key),rev=Number(body?.expected_revision);
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)||!Number.isSafeInteger(rev)||rev<0)
        throw new Denied("ข้อมูลยกเลิกไม่ถูกต้อง",400);
      const rows=await all(ctx.db,TABLE,"event_key,academic_year,event_scope,revision","id",q=>q.eq("event_key",key));
      if(!rows.length||rows.some(r=>r.academic_year!==ctx.year||r.event_scope==="INDIVIDUAL"||Number(r.revision)!==rev))
        throw new Denied("ไม่พบกิจกรรมกลุ่ม หรือมีผู้แก้ไขก่อนหน้า",409);
      const outcome=await ctx.db.rpc("sa43_cancel_group_event",{p_event_key:key,p_actor:ctx.user.id,p_expected_revision:rev});
      if(outcome.error)throw new Denied("ยกเลิกกิจกรรมไม่สำเร็จ กรุณารีเฟรช",409);
      return reply({ok:true,updated:outcome.data});
    }
    if(body?.mode==="group"){
      const key=str(body?.event_key);
      const expected=Number(body?.expected_revision);
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)||
         !Number.isSafeInteger(expected)||expected<0)throw new Denied("ข้อมูลแก้ไขกิจกรรมกลุ่มไม่ถูกต้อง",400);
      const records=await all(ctx.db,TABLE,"id,student_card,academic_year,event_scope,created_by,revision,activity_kind,status","id",q=>q.eq("event_key",key));
      if(!records.length||records.some(r=>r.academic_year!==ctx.year||r.event_scope==="INDIVIDUAL"||r.status!=="APPROVED"||Number(r.revision)!==expected))
        throw new Denied("ไม่พบกิจกรรมกลุ่ม หรือมีผู้แก้ไขไปแล้ว กรุณารีเฟรช",409);
      const scope=str(records[0].event_scope);
      if(ctx.type==="teacher"){
        if(scope!=="ROOM")throw new Denied("กิจกรรมหลายห้องให้แอดมินแก้ไข",403);
        await authorizedCards(ctx,records.map(r=>str(r.student_card)));
      }
      const present=body?.present_cards;
      if(!Array.isArray(present)||!present.length||present.some((v:unknown)=>typeof v!=="string")||
          new Set(present.map(str)).size!==present.length)throw new Denied("รายชื่อผู้เข้าร่วมไม่ถูกต้อง",400);
      const allowed=new Set(records.map(r=>str(r.student_card)));
      if(present.some((v:string)=>!allowed.has(str(v))))throw new Denied("พบรายชื่อที่ไม่ได้อยู่ในกิจกรรม",403);
      const updated=await ctx.db.rpc("sa43_revise_group_attendance",{
        p_event_key:key,p_actor:ctx.user.id,p_present_cards:present.map(str),p_expected_revision:expected,
      });
      if(updated.error)throw new Denied("แก้ไขไม่สำเร็จ อาจมีผู้บันทึกก่อนหน้า กรุณารีเฟรช",409);
      return reply({ok:true,updated:updated.data});
    }
    const key=str(body?.key), status=str(body?.status);
    if(!/^(new|legacy):\d+$/.test(key)||!(["APPROVED","REJECTED"] as string[]).includes(status))throw new Denied("ข้อมูลอนุมัติไม่ถูกต้อง",400);
    const [source,idString]=key.split(":");const id=Number(idString);
    if(!Number.isSafeInteger(id)||id<=0)throw new Denied("รหัสรายการไม่ถูกต้อง",400);
    let row:Row|null=null;
    if(source==="new"){
      const r=await ctx.db.from(TABLE).select("id,student_card,status,revision,academic_year,minutes_total,participated,event_scope").eq("id",id).maybeSingle();
      if(r.error)throw Error("SA43_REVIEW_READ");row=r.data as Row|null;
      if(row&&row.academic_year!==ctx.year)throw new Denied("ไม่เปิดให้แก้ไขข้อมูลปีก่อนในเมนูนี้",409);
    } else {
      const r=await ctx.db.from("volunteer_records").select("id,student_id,status").eq("id",id).maybeSingle();
      if(r.error)throw Error("SA43_LEGACY_READ");
      if(r.data){const p=await ctx.db.from("profiles").select("student_id_card,role").eq("id",r.data.student_id).maybeSingle();
        if(p.error||p.data?.role!=="student")throw new Denied("รายการเก่าไม่พบตัวตนนักเรียนที่ยืนยันได้",409);
        row={...r.data,student_card:p.data.student_id_card};
      }
    }
    if(!row)throw new Denied("ไม่พบรายการ",404);
    if(ctx.type==="teacher")await authorizedCards(ctx,[str(row.student_card)]);
    // Two classroom advisers share one request status; only the FIRST decision
    // on a pending request is accepted. Admin corrections remain possible.
    if(ctx.type==="teacher" && str(row.status)!=="PENDING")
      throw new Denied("คำขอนี้มีผู้ตรวจสอบแล้ว กรุณารีเฟรชเพื่อดูสถานะล่าสุด",409);
    if(row.status===status)throw new Denied("รายการอยู่ในสถานะนี้แล้ว",409);
    if(!STATUSES.has(str(row.status)))throw new Denied("สถานะเดิมไม่ถูกต้อง",409);
    if(source==="new"){
      if(row.event_scope!=="INDIVIDUAL")throw new Denied("รายการกิจกรรมกลุ่มให้แก้ไขผู้เข้าร่วมจากหน้ากิจกรรมกลุ่ม",400);
      let adjusted=Number(row.minutes_total||0);
      if(body?.approved_hours!==undefined||body?.approved_minutes!==undefined){
        const h=Number(body.approved_hours),m=Number(body.approved_minutes);
        if(!Number.isSafeInteger(h)||!Number.isSafeInteger(m)||h<0||m<0||m>59||h*60+m>Number(row.minutes_total||0))
          throw new Denied("จำนวนชั่วโมงที่รับรองต้องไม่เกินชั่วโมงที่ขอ",400);
        adjusted=h*60+m;
      }
      const r=await ctx.db.from(TABLE).update({status,approved_minutes:status==="APPROVED"?adjusted:0,reviewed_by:ctx.user.id,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString(),revision:Number(row.revision||0)+1})
        .eq("id",id).eq("revision",row.revision).eq("status",row.status).select("id");
      if(r.error)throw Error("SA43_REVIEW_WRITE");
      if(r.data?.length!==1)throw new Denied("มีผู้ปรับสถานะรายการนี้แล้ว กรุณารีเฟรช",409);
    }else{
      const r=await ctx.db.rpc("sa43_review_legacy",{p_id:id,p_actor:ctx.user.id,p_expected:row.status,p_new:status});
      if(r.error)throw Error("SA43_LEGACY_REVIEW");
      if(r.data!==true)throw new Denied("รายการถูกปรับสถานะไปแล้ว กรุณารีเฟรช",409);
    }
    return reply({ok:true,key,status});
  }catch(e){return errorReply(e);}
}
