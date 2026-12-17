import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { clubActor, clubScopes, clubRoster } from "@/lib/sa-club-access";

type Row=Record<string,unknown>;
const TABLE="sa39_club_attendance_sessions";
const validStatuses=new Set(["PRESENT","ABSENT","LEAVE","LATE"]);
const clean=(v:unknown)=>String(v??"").trim();
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","Vary":"Authorization","X-Content-Type-Options":"nosniff"}});
class Denied extends Error{constructor(message:string,readonly status=403){super(message);}}
async function readAll(client:SupabaseClient,table:string,fields:string,order:string,filter?:(q:any)=>any):Promise<Row[]>{
  async function page(start:number,size:number,withCount=false){
    let q=client.from(table).select(fields,withCount?{count:"exact"}:undefined).order(order,{ascending:true});if(filter)q=filter(q);
    const {data,error,count}=await q.range(start,start+size-1);if(error||!Array.isArray(data))throw new Error(`read ${table}`);
    return {rows:data as unknown as Row[],count};
  }
  const first=await page(0,1000,true),out=[...first.rows];
  if(!out.length||typeof first.count==="number"&&out.length>=first.count)return out;
  if(typeof first.count==="number"&&first.count>50000)throw new Error("read limit");
  const size=first.rows.length;
  // Only fan out when the total is known. Actual first-page size respects a lower API row cap.
  if(typeof first.count==="number"){
    for(let start=size;start<first.count;start+=size*3){
      const offsets=Array.from({length:3},(_,i)=>start+i*size).filter(i=>i<first.count!);
      const batch=await Promise.all(offsets.map(i=>page(i,size)));
      for(let i=0;i<batch.length;i++){
        if(batch[i].rows.length!==Math.min(size,first.count-offsets[i]))throw new Error("roster changed during read; retry");
        out.push(...batch[i].rows);
      }
    }
    return out;
  }
  for(let start=out.length;start<50000;){const next=await page(start,1000);if(!next.rows.length)return out;out.push(...next.rows);start+=next.rows.length;}
  throw new Error("read limit");
}
async function context(req:NextRequest){
  const token=/^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization")||"")?.[1];
  if(!token)throw new Denied("กรุณาเข้าสู่ระบบด้วย Google โรงเรียน",401);
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!anon||!secret)throw new Denied("ยังไม่ได้ตั้งค่า Server",503);
  const auth={persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
  const {data,error}=await createClient(url,anon,{auth}).auth.getUser(token);const user=data.user;
  if(error||!user)throw new Denied("กรุณาเข้าสู่ระบบใหม่",401);
  const email=clean(user.email).toLowerCase();
  if(!/^[a-z0-9._%+\-]+@chiangkham\.ac\.th$/.test(email)||!user.email_confirmed_at||!user.identities?.some(i=>i.provider==="google"))throw new Denied("ต้องใช้ Google Workspace โรงเรียนที่ยืนยันแล้ว");
  const client=createClient(url,secret,{auth});
  const [{data:profile,error:pe},settings]=await Promise.all([client.from("profiles").select("role,full_name").eq("id",user.id).maybeSingle(),readAll(client,"system_settings","academic_year","academic_year")]);
  if(pe)throw new Error("profile read");
  const role=clean(profile?.role).toLowerCase(),admin=role==="admin"&&(process.env.STUDENT_ADMIN_EMAILS||"").split(",").map(x=>x.trim().toLowerCase()).includes(email);
  if(profile&&!admin&&role!=="teacher")throw new Denied("บัญชีนี้ไม่มีสิทธิ์เช็กชื่อชุมนุม");
  const years=[...new Set(settings.map(x=>clean(x.academic_year)).filter(Boolean))];if(years.length!==1||years[0]!=="2569")throw new Denied("ยังไม่รองรับปีการศึกษานี้",409);
  const year=years[0];let teacherId:string|null=null,teacherName=clean(profile?.full_name)||"แอดมิน";
  const [directory,teachers,clubs,advisers,groups]=await Promise.all([
    admin?Promise.resolve([] as Row[]):readAll(client,"sa_teacher_directory_22b","teacher_id,directory_email","teacher_id"),
    admin?Promise.resolve([] as Row[]):readAll(client,"teachers","id,full_name","id"),
    readAll(client,"sa_club_order_registry_24b","academic_year,order_no,title,transcription_reviewed,is_active","order_no",q=>q.eq("academic_year",year)),
    readAll(client,"sa_club_adviser_registry_24b","academic_year,order_no,adviser_no,candidate_master_teacher_id,review_status,approved,is_active","order_no",q=>q.eq("academic_year",year).order("adviser_no",{ascending:true})),
    readAll(client,"sa_club_group_review_24b","academic_year,source_title,suggested_order_no,suggestion_type,approved","source_title",q=>q.eq("academic_year",year))]);
  if(!admin){const actor=clubActor(directory,teachers,email);if(!actor)throw new Denied("ไม่พบบัญชีครูที่ตรงกับทะเบียนกลาง กรุณาติดต่อแอดมิน");teacherId=actor.id;teacherName=actor.name;}
  const scopes=clubScopes(year,clubs,advisers,groups,{admin,teacherId});
  const items=scopes.items.filter(x=>x.mappingApproved&&x.orderNo!==null&&x.sourceTitle!==null);
  if(!admin&&!items.length)throw new Denied("ยังไม่มีชุมนุมที่ยืนยันทั้งครูที่ปรึกษาและกลุ่มสมัคร กรุณาติดต่อแอดมิน");
  return {client,userId:user.id,year,teacherName,admin,items,review:scopes.review,excludedGroups:scopes.items.length-items.length};
}
function today(){return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bangkok",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());}
function checkedDate(value:unknown){const s=typeof value==="string"?value:"";if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||s<"2026-05-01"||s>"2027-04-30"||s>today()||!Number.isFinite(Date.parse(s+"T00:00:00Z"))||new Date(s+"T00:00:00Z").toISOString().slice(0,10)!==s)throw new Denied("วันที่ไม่ถูกต้องหรือเป็นวันในอนาคต",400);return s;}
type Context=Awaited<ReturnType<typeof context>>;
function selection(ctx:Context,id:unknown){
  const selected=ctx.items.find(x=>x.id===id);if(!selected||selected.orderNo===null||selected.sourceTitle===null)throw new Denied("ไม่มีสิทธิ์ชุมนุมนี้หรือยังไม่ยืนยันกลุ่มสมัคร");
  return {selected,order:Number(selected.orderNo),source:selected.sourceTitle};
}
async function readRoster(ctx:Context,source:string){
  // Complete year is retained server-side for cross-group conflict checks.
  const roster=await readAll(ctx.client,"club_activities","id,academic_year,student_id,grade_level,classroom,club_name","id",q=>q.eq("academic_year",ctx.year));
  const keys=[...new Set(roster.filter(r=>clean(r.club_name)===source).map(r=>clean(r.student_id)).filter(Boolean))];
  const master:Row[]=[];
  // Bounded concurrency; retain complete-year cross-group conflict checks and exact master matching.
  for(let start=0;start<keys.length;start+=320){
    const batches:Promise<Row[]>[]=[];
    for(let offset=start;offset<Math.min(start+320,keys.length);offset+=80){const batch=keys.slice(offset,offset+80);batches.push(readAll(ctx.client,"student_database","id,student_id_card,full_name,grade_level,classroom,no,is_active","id",q=>q.in("student_id_card",batch).eq("is_active",true)));}
    master.push(...(await Promise.all(batches)).flat());
  }
  return clubRoster(ctx.year,source,roster,master);
}
async function detail(ctx:Context,id:unknown,date:unknown){
  const {selected,order,source}=selection(ctx,id),day=checkedDate(date);
  const [data,attendance]=await Promise.all([
    readRoster(ctx,source),
    ctx.client.from(TABLE).select("revision,marks,updated_at").eq("academic_year",ctx.year).eq("order_no",order).eq("source_title",source).eq("attendance_date",day).maybeSingle()
  ]);
  const {data:existing,error}=attendance;
  if(error)throw new Error("attendance read");
  const old:Record<string,string>=existing?.marks??{};const marks=Object.fromEntries(data.rows.map(r=>clean(r.student_id)).filter(k=>validStatuses.has(old[k])).map(k=>[k,old[k]]));
  return {data,selected,day,order,source,existing,old,marks};
}

// Only the explicitly requested group/date range is read. No audit history or other groups.
async function studentSummary(ctx:Context,id:unknown,from:unknown,to:unknown){
  const {selected,order,source}=selection(ctx,id),start=checkedDate(from),end=checkedDate(to);
  if(start>end)throw new Denied("วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด",400);
  const [roster,sessions]=await Promise.all([
    readRoster(ctx,source),
    readAll(ctx.client,TABLE,"attendance_date,marks","attendance_date",q=>q.eq("academic_year",ctx.year).eq("order_no",order).eq("source_title",source).gte("attendance_date",start).lte("attendance_date",end))
  ]);
  const counters=new Map(roster.rows.map(r=>[clean(r.student_id),{PRESENT:0,ABSENT:0,LEAVE:0,LATE:0}]));
  let historicalMarks=0,invalidMarks=0;
  const dates=new Set<string>();
  for(const row of sessions){
    const date=clean(row.attendance_date);
    if(dates.has(date)||date<start||date>end)throw new Error("invalid summary sessions");
    dates.add(date);
    if(!row.marks||typeof row.marks!=="object"||Array.isArray(row.marks))throw new Error("invalid summary marks");
    // Object.entries(object) can infer any; narrow untrusted JSON values from unknown.
    for(const [id,value] of Object.entries(row.marks) as [string,unknown][]){
      if(value!=="PRESENT"&&value!=="ABSENT"&&value!=="LEAVE"&&value!=="LATE"){invalidMarks++;continue;}
      const count=counters.get(id);if(!count){historicalMarks++;continue;}
      count[value]++;
    }
  }
  const rows=roster.rows.map(r=>{
    const counts=counters.get(clean(r.student_id))!;
    const recorded=counts.PRESENT+counts.ABSENT+counts.LEAVE+counts.LATE;
    return {...r,counts,recorded,missing:dates.size-recorded};
  });
  return {year:ctx.year,club:selected,start,end,sessionCount:dates.size,rows,unmatched:roster.unmatched,duplicateCollapsed:roster.duplicateCollapsed,historicalMarks,invalidMarks};
}
function fail(e:unknown){if(e instanceof Denied)return reply({error:e.message},e.status);console.error("SA39A attendance",e instanceof Error?e.message:"unknown");return reply({error:"เชื่อมต่อข้อมูลไม่สำเร็จ กรุณาลองใหม่หรือติดต่อแอดมิน"},500);}
function detailPayload(d:Awaited<ReturnType<typeof detail>>){return {...d.data,marks:d.marks,revision:d.existing?.revision??0,updatedAt:d.existing?.updated_at??null};}
// Daily admin monitoring: saved marks only, no student master or roster reads.
async function dailyReport(ctx:Awaited<ReturnType<typeof context>>,date:unknown){
  if(!ctx.admin)throw new Denied("รายงานนี้สำหรับแอดมินเท่านั้น");
  const day=checkedDate(date??today());
  const sessions=await readAll(ctx.client,TABLE,"order_no,source_title,marks,revision,updated_at","order_no",q=>q.eq("academic_year",ctx.year).eq("attendance_date",day).order("source_title",{ascending:true}));
  const key=(order:unknown,source:unknown)=>JSON.stringify([clean(order),String(source??"")]);
  const byKey=new Map(sessions.map(r=>[key(r.order_no,r.source_title),r]));
  const known=new Set(ctx.items.map(i=>key(i.orderNo,i.sourceTitle)));
  const items=ctx.items.map(i=>{
    const row=byKey.get(key(i.orderNo,i.sourceTitle));
    const counts={PRESENT:0,ABSENT:0,LEAVE:0,LATE:0};
    if(row?.marks&&typeof row.marks==="object"&&!Array.isArray(row.marks)){
      for(const value of Object.values(row.marks) as unknown[]){
        switch(value){
          case "PRESENT": counts.PRESENT++; break;
          case "ABSENT": counts.ABSENT++; break;
          case "LEAVE": counts.LEAVE++; break;
          case "LATE": counts.LATE++; break;
        }
      }
    }
    return {id:i.id,club_name:i.club_name,sourceTitle:i.sourceTitle,orderNo:i.orderNo,saved:!!row,counts,total:Object.values(counts).reduce((a,b)=>a+b,0),revision:row?Number(row.revision):0,updatedAt:row?clean(row.updated_at):null};
  });
  return {year:ctx.year,today:today(),date:day,items,excludedGroups:ctx.excludedGroups,unmatchedSessions:sessions.filter(r=>!known.has(key(r.order_no,r.source_title))).length};
}
export async function GET(req:NextRequest){try{
  const ctx=await context(req),id=req.nextUrl.searchParams.get("id");
  if(req.nextUrl.searchParams.get("mode")==="daily-report")return reply(await dailyReport(ctx,req.nextUrl.searchParams.get("date")));
  if(req.nextUrl.searchParams.get("mode")==="student-summary")return reply(await studentSummary(ctx,id,req.nextUrl.searchParams.get("from"),req.nextUrl.searchParams.get("to")));
  if(id)return reply(detailPayload(await detail(ctx,id,req.nextUrl.searchParams.get("date"))));
  const day=today(),identity={items:ctx.items,year:ctx.year,teacherName:ctx.teacherName,admin:ctx.admin,review:ctx.review,today:day};
  if(req.nextUrl.searchParams.get("initial")==="1"&&ctx.items.length===1){
    const selected=ctx.items[0];return reply({...identity,initial:detailPayload(await detail(ctx,selected.id,day))});
  }
  return reply(identity);
}catch(e){return fail(e);}}
export async function POST(req:NextRequest){try{
  const ctx=await context(req);const raw=await req.text();if(raw.length>100000)throw new Denied("ข้อมูลมากเกินไป",400);let body:any;try{body=JSON.parse(raw);}catch{throw new Denied("ข้อมูลไม่ถูกต้อง",400);}
  if(!body||typeof body!=="object"||!Number.isSafeInteger(body.revision)||body.revision<0||!Array.isArray(body.marks))throw new Denied("ข้อมูลไม่ถูกต้อง",400);
  const d=await detail(ctx,body.id,body.date);const allowed=new Set(d.data.rows.map(r=>clean(r.student_id)));
  if(!allowed.size||body.marks.length!==allowed.size)throw new Denied("ต้องเช็กชื่อครบทุกคนในทะเบียนที่พร้อมใช้งาน",409);
  if(body.revision!==(d.existing?.revision??0))throw new Denied("มีการบันทึกจากอีกหน้าต่างหรือครูอีกท่าน กรุณาโหลดข้อมูลใหม่",409);
  const incoming=new Map<string,string>();for(const m of body.marks){if(!m||typeof m.student_id!=="string"||!allowed.has(m.student_id)||incoming.has(m.student_id)||!validStatuses.has(m.status))throw new Denied("พบรายชื่อหรือสถานะไม่ถูกต้อง กรุณาโหลดข้อมูลใหม่",409);incoming.set(m.student_id,m.status);}
  // Retain historical marks if roster membership changes. CAS prevents lost updates.
  const marks={...d.old,...Object.fromEntries(incoming)};const revision=body.revision+1;
  const key={academic_year:ctx.year,order_no:d.order,source_title:d.source,attendance_date:d.day};
  const payload={marks,revision,updated_by:ctx.userId,updated_at:new Date().toISOString()};
  const q=d.existing?ctx.client.from(TABLE).update(payload).eq("academic_year",key.academic_year).eq("order_no",key.order_no).eq("source_title",key.source_title).eq("attendance_date",key.attendance_date).eq("revision",body.revision):ctx.client.from(TABLE).insert({...key,...payload});
  const {data,error}=await q.select("revision,updated_at").maybeSingle();
  if(error?.code==="23505")throw new Denied("มีการบันทึกพร้อมกัน กรุณาโหลดข้อมูลใหม่",409);
  if(error)throw new Error("attendance save");
  if(!data)throw new Denied("มีการบันทึกพร้อมกัน กรุณาโหลดข้อมูลใหม่",409);
  return reply({status:"SAVED",revision:data.revision,updatedAt:data.updated_at,count:incoming.size});
}catch(e){return fail(e);}}
