import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  resolveAcademicPeriod, bangkokToday, initialCalendar, loadSchoolCalendars,
} from "@/lib/sa49-academic-calendar";

const auth = { persistSession:false, autoRefreshToken:false, detectSessionInUrl:false };
const send = (value:unknown,status=200) => NextResponse.json(value,{status,headers:{
  "Cache-Control":"private, no-store","Vary":"Authorization","X-Content-Type-Options":"nosniff",
}});
class Forbidden extends Error {constructor(message:string,readonly status=403){super(message);}}
async function authorized(req:NextRequest) {
 const token=/^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization")??"")?.[1];
 if(!token)throw new Forbidden("กรุณาเข้าสู่ระบบ Google Workspace",401);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 const secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!anon||!secret)throw new Forbidden("เซิร์ฟเวอร์ยังไม่ได้ตั้งค่าฐานข้อมูล",503);
 const {data,error}=await createClient(url,anon,{auth}).auth.getUser(token);
 const user=data.user;
 if(error||!user)throw new Forbidden("กรุณาเข้าสู่ระบบอีกครั้ง",401);
 const email=String(user.email??"").trim().toLowerCase();
 if(!/^[a-z0-9._%+\-]+@chiangkham\.ac\.th$/.test(email)||!user.email_confirmed_at||
    !user.identities?.some(i=>i.provider==="google"))throw new Forbidden("บัญชีโรงเรียน Google Workspace เท่านั้น");
 const db=createClient(url,secret,{auth});
 const {data:profile,error:pe}=await db.from("profiles").select("role").eq("id",user.id).maybeSingle();
 if(pe)throw new Error("SA49_CAL_PROFILE_LOOKUP");
 const permitted=(process.env.STUDENT_ADMIN_EMAILS||"").split(",").map(x=>x.trim().toLowerCase()).includes(email);
 const admin=String(profile?.role??"").toLowerCase()==="admin"&&permitted;
 return {db,admin,userId:user.id};
}
function failure(e:unknown) {
 if(e instanceof Forbidden)return send({error:e.message},e.status);
 console.error("SA49 academic calendar",e instanceof Error?e.message:"unknown");
 return send({error:"ยังไม่พร้อมใช้งานปฏิทินกลาง กรุณาตรวจสอบ SQL SA-49.3A"},503);
}
export async function GET(req:NextRequest) {
 try {
  const ctx=await authorized(req);
  if(req.nextUrl.searchParams.get("view")==="period"){
    const rows=await loadSchoolCalendars(ctx.db);
    const {academicYear,semester,provisional}=resolveAcademicPeriod(bangkokToday(),rows);
    return send({active:{academicYear,semester,provisional}});
  }
  const [rows,settings]=await Promise.all([
    loadSchoolCalendars(ctx.db),
    ctx.db.from("system_settings").select("academic_year").limit(50),
  ]);
  const active=resolveAcademicPeriod(bangkokToday(),rows);
  if(settings.error)throw new Error("SA49_CAL_SETTINGS_UNAVAILABLE");
  const years=[...new Set((settings.data??[]).map(x=>String(x.academic_year??"").trim()).filter(Boolean))];
  const registryYear=years.length===1?years[0]:null;
  const inferred=[active.academicYear,String(Number(active.academicYear)+1),String(Number(active.academicYear)-1)];
  const byYear=new Map(rows.map(r=>[r.academic_year,r]));
  const available=[...new Set([...inferred,...rows.map(r=>r.academic_year)])]
    .filter(y=>/^25\d{2}$/.test(y)).sort().reverse().slice(0,20).map(y=>({
      ...(byYear.get(y)??initialCalendar(y)),confirmed:byYear.has(y),
    }));
  return send({active,registryYear,registryReady:registryYear===active.academicYear,
    admin:ctx.admin,years:available,timezone:"Asia/Bangkok",today:bangkokToday(),
    warning:registryYear!==active.academicYear?
       "ปีทะเบียนกิจกรรมไม่ตรงกับปฏิทิน กรุณาเตรียมทะเบียนและการมอบหมายครูปีใหม่ก่อนบันทึกผล":null,
  });
 }catch(e){return failure(e);}
}
export async function POST(req:NextRequest) {
 try {
  const ctx=await authorized(req);
  if(!ctx.admin)throw new Forbidden("เฉพาะผู้ดูแลระบบที่ได้รับอนุญาต",403);
  const raw=await req.text();
  if(raw.length>5000)throw new Forbidden("ข้อมูลยาวเกินกำหนด",413);
  let body:Record<string,unknown>;
  try {body=JSON.parse(raw) as Record<string,unknown>;} catch {throw new Forbidden("ข้อมูล JSON ไม่ถูกต้อง",400);}
  if(!body||typeof body!=="object"||Array.isArray(body)||body.confirmed!==true)throw new Forbidden("กรุณายืนยันวันเปิด–ปิด",400);
  const year=body.academicYear;
  const dates=[body.term1Start,body.term1End,body.term2Start,body.term2End];
  const validDate=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&
    !Number.isNaN(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
  if(typeof year!=="string"||!/^25\d{2}$/.test(year)||!dates.every(validDate)||
      typeof body.revision!=="number"||!Number.isSafeInteger(body.revision)||body.revision<0||
      !((dates[0] as string)<=(dates[1] as string) && (dates[1] as string)<(dates[2] as string) && (dates[2] as string)<=(dates[3] as string))){
    throw new Forbidden("ปีการศึกษา/วันที่/รุ่นข้อมูลไม่ถูกต้อง",400);
  }
  const {data,error}=await ctx.db.rpc("sa49_save_academic_calendar",{
    p_year:year,p_term1_start:dates[0],p_term1_end:dates[1],
    p_term2_start:dates[2],p_term2_end:dates[3],
    p_expected_revision:body.revision,p_actor:ctx.userId,
  });
  if(error){
    if(error.message.includes("SA49_CAL_REVISION_CONFLICT"))throw new Forbidden("มีการแก้ปฏิทินโดยผู้ใช้อื่น กรุณาโหลดข้อมูลล่าสุด",409);
    if(error.message.includes("SA49_CAL_OVERLAPPING_YEARS"))throw new Forbidden("ช่วงวันที่ซ้อนกับปีการศึกษาอื่น",409);
    if(error.message.includes("SA49_CAL_"))throw new Forbidden("ช่วงวันที่ไม่อยู่ในขอบเขตปีการศึกษาที่เลือก",400);
    throw Error(`SA49_CAL_SAVE_${error.code}`);
  }
  return send({ok:true,year,revision:Number(data)});
 }catch(e){return failure(e);}
}
