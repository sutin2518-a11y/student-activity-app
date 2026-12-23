import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { validateActivityYear } from "@/lib/sa49/activity-year-bridge";
import { bangkokToday } from "@/lib/sa49-academic-calendar";
import { clean, gradeNumber, uniformApplies, verdict, overallVerdict, approvedMinutes } from "@/lib/student-dashboard/normalize";
import type { StudentDashboardPayload, Verdict } from "@/lib/student-dashboard/types";
import { isSchoolMainAdmin } from "@/lib/sa-main-admin";

const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
const reply = (body: unknown, status=200) => NextResponse.json(body, {status,headers:{
  "Cache-Control":"private, no-store", Vary:"Authorization", "X-Content-Type-Options":"nosniff"
}});
class DashboardError extends Error {constructor(readonly status:number,readonly code:string,message:string){super(message);}}
function must(ok:unknown, code:string): asserts ok {if(!ok)throw new Error(code);}
function resultFor(value: unknown, card: string): Verdict {
  if(value === null || typeof value !== "object" || Array.isArray(value)) return "NOT_EVALUATED";
  return verdict((value as Record<string,unknown>)[card]);
}
function readMarkCounter(value: unknown, card:string, accepted:Readonly<Record<string,string>>) {
  if(!value || typeof value !== "object" || Array.isArray(value)) return null;
  const mark=(value as Record<string,unknown>)[card];
  return typeof mark === "string" ? accepted[mark] ?? null : null;
}
export async function GET(req:NextRequest) {
  try {
    const token=/^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") || "")?.[1];
    if(!token)throw new DashboardError(401,"AUTH_REQUIRED","กรุณาเข้าสู่ระบบโรงเรียนก่อน");
    const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const secret=process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if(!url || !key || !secret)throw new DashboardError(503,"CONFIG_ERROR","เซิร์ฟเวอร์ยังไม่ได้ตั้งค่าฐานข้อมูล");
    const {data:{user},error:authError}=await createClient(url,key,{auth}).auth.getUser(token);
    if(authError || !user)throw new DashboardError(401,"AUTH_EXPIRED","เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");
    const email=clean(user.email).toLowerCase();
    if(!email.endsWith("@chiangkham.ac.th") || !user.email_confirmed_at ||
        !user.identities?.some(i=>i.provider==="google"))
      throw new DashboardError(403,"SCHOOL_GOOGLE_REQUIRED","กรุณาใช้บัญชี Google Workspace โรงเรียนที่ยืนยันแล้ว");
    const db=createClient(url,secret,{auth});
    const [prof,settings,central]=await Promise.all([
      db.from("profiles").select("role,student_id_card,grade_level,classroom").eq("id",user.id).maybeSingle(),
      db.from("system_settings").select("academic_year").limit(3),
      db.from("sa_central_academic_year_config").select("academic_year,revision").eq("id",1).maybeSingle(),
    ]);
    must(!prof.error && !settings.error,"STUDENT_DASHBOARD_IDENTITY_LOOKUP");
    const isMainAdmin=isSchoolMainAdmin(email,prof.data?.role);
    const mode=clean(req.nextUrl.searchParams.get("mode"));
    if(mode==="preview-search"){
      if(!isMainAdmin)throw new DashboardError(403,"ADMIN_ONLY","เฉพาะผู้ดูแลระบบหลักเท่านั้น");
      const q=clean(req.nextUrl.searchParams.get("q")).replace(/[^\p{L}\p{N}\s]/gu,"").slice(0,48);
      if(q.length<2)return reply({rows:[]});
      const matches=await db.from("student_database")
        .select("student_id_card,full_name,grade_level,classroom,no")
        .eq("is_active",true).or(`student_id_card.ilike.%${q}%,full_name.ilike.%${q}%`)
        .order("full_name").limit(20);
      must(!matches.error,"STUDENT_PREVIEW_SEARCH");
      return reply({rows:matches.data??[]});
    }
    const preview=clean(req.nextUrl.searchParams.get("preview"));
    const asPreview=preview.length>0;
    if(asPreview && !isMainAdmin)
      throw new DashboardError(403,"ADMIN_ONLY","เฉพาะผู้ดูแลระบบหลักที่ได้รับสิทธิ์ดูข้อมูลนักเรียน");
    if(asPreview && !/^\d{4,20}$/.test(preview))
      throw new DashboardError(400,"INVALID_STUDENT_CODE","กรุณาระบุรหัสนักเรียนให้ถูกต้อง");
    const signedStudent=/^(\d{4,20})@chiangkham\.ac\.th$/.exec(email)?.[1];
    if(!asPreview && (!signedStudent || clean(prof.data?.role)!=="student"))
      throw new DashboardError(403,"STUDENT_ONLY","หน้านี้สำหรับบัญชีนักเรียน หรือแอดมินหลักในโหมดตรวจสอบเท่านั้น");
    const code=asPreview?preview:signedStudent!;
    const card=asPreview?preview:clean(prof.data?.student_id_card);
    if(!card)throw new DashboardError(409,"ACCOUNT_UNLINKED","บัญชียังไม่เชื่อมกับทะเบียนกลาง กรุณาติดต่อผู้ดูแลระบบ");
    const years=[...new Set((settings.data??[]).map(r=>clean(r.academic_year)).filter(Boolean))];
    if(years.length!==1 || !/^25\d{2}$/.test(years[0]))throw new DashboardError(409,"YEAR_UNCONFIRMED","ยังยืนยันปีการศึกษาปัจจุบันไม่ได้");
    const checked=validateActivityYear(central,years[0]);
    if(!checked.ok)throw new DashboardError(checked.status,"YEAR_MISMATCH",checked.message);
    const year=checked.year;
    const [roster,calendar,linkedProfiles]=await Promise.all([
      db.from("student_database").select("student_id_card,full_name,grade_level,classroom,no,is_active")
        .eq("student_id_card",card).eq("is_active",true).limit(2),
      db.from("sa49_academic_calendar").select("term1_start,term1_end,term2_start,term2_end,revision").eq("academic_year",year).maybeSingle(),
      db.from("profiles").select("id").eq("role","student").eq("student_id_card",card).limit(2),
    ]);
    must(!roster.error && !calendar.error && !linkedProfiles.error,"STUDENT_DASHBOARD_MASTER_LOOKUP");
    if(asPreview){
      if((linkedProfiles.data?.length??0)>1)
        throw new DashboardError(409,"ACCOUNT_DUPLICATED","พบบัญชีนักเรียนที่เชื่อมกับทะเบียนนี้ซ้ำ กรุณาตรวจสอบ");
    } else if(linkedProfiles.data?.length!==1 || linkedProfiles.data[0].id!==user.id){
      throw new DashboardError(409,"ACCOUNT_DUPLICATED","บัญชีผูกกับทะเบียนซ้ำหรือไม่ตรงผู้ใช้งาน กรุณาแจ้งผู้ดูแลระบบ");
    }
    if(roster.data?.length!==1)throw new DashboardError(409,"ACCOUNT_UNLINKED","ไม่พบทะเบียนนักเรียนเพียงรายการเดียว กรุณาติดต่อผู้ดูแลระบบ");
    const student=roster.data[0], grade=gradeNumber(student.grade_level), room=clean(student.classroom);
    if(!grade || !room || (!asPreview && (grade!==gradeNumber(prof.data?.grade_level) || room!==clean(prof.data?.classroom))))
      throw new DashboardError(409,"ACCOUNT_MISMATCH","บัญชีไม่ตรงกับระดับชั้นและห้องในทะเบียนกลาง กรุณาติดต่อผู้ดูแลระบบ");
    const day=bangkokToday();
    const c=calendar.data;
    const semester:1|2|null = c && Number(c.revision)>0 && day>=c.term1_start && day<=c.term1_end ? 1 :
      c && Number(c.revision)>0 && day>=c.term2_start && day<=c.term2_end ? 2 : null;
    const withUniform=uniformApplies(grade);
    // Query a single student's records only. Never fetch the full school roster.
    const [members,requests,volunteers,volEval,uniformMembership]=await Promise.all([
      db.from("club_activities").select("club_name,student_id,academic_year").eq("academic_year",year).eq("student_id",card).limit(2),
      db.from("sa39g_club_requests").select("status,source_title,created_at").eq("academic_year",year)
         .eq("requester",asPreview?(linkedProfiles.data?.[0]?.id??"00000000-0000-0000-0000-000000000000"):user.id).order("created_at",{ascending:false}).limit(1),
      db.from("sa43_social_records").select("activity_name,activity_date,created_at,status,participated,approved_minutes,minutes_total,semester")
        .eq("academic_year",year).eq("student_card",card).order("created_at",{ascending:false}).limit(501),
      semester ? db.from("sa49_volunteer_evaluations").select("results").eq("academic_year",year).eq("semester",semester)
        .eq("grade",String(grade)).eq("classroom",room).maybeSingle() : Promise.resolve({data:null,error:null}),
      withUniform ? db.from("uniform_activities").select("activity_name,grade_level").eq("academic_year",year)
        .eq("student_id_card",card).limit(2) : Promise.resolve({data:[],error:null}),
    ]);
    must(!members.error && !requests.error && !volunteers.error && !volEval.error && !uniformMembership.error,
      "STUDENT_DASHBOARD_SUMMARY_LOOKUP");
    if((volunteers.data??[]).length>500)throw new DashboardError(503,"TOO_MANY_RECORDS","มีประวัติจิตอาสาจำนวนมาก กรุณาให้ผู้ดูแลตรวจสอบก่อนสรุปยอด");
    if((members.data??[]).length>1 || (uniformMembership.data??[]).length>1)
      throw new DashboardError(409,"DUPLICATE_MEMBERSHIP","พบทะเบียนสังกัดกิจกรรมซ้ำ กรุณาให้ผู้ดูแลตรวจสอบ");
    const clubName=clean(members.data?.[0]?.club_name)||null;
    const uniformName=withUniform ? clean(uniformMembership.data?.[0]?.activity_name)||null : null;
    const [clubEval,clubSessions,uniformEval,uniformSessions]=await Promise.all([
      semester && clubName ? db.from("sa39d_club_evaluations").select("results").eq("academic_year",year)
        .eq("semester",semester).eq("source_title",clubName).limit(2) : Promise.resolve({data:[],error:null}),
      clubName ? db.from("sa39_club_attendance_sessions").select("marks").eq("academic_year",year)
        .eq("source_title",clubName).limit(251) : Promise.resolve({data:[],error:null}),
      semester && uniformName ? db.from("sa49_uniform_evaluations").select("results").eq("academic_year",year)
        .eq("semester",semester).eq("activity_name",uniformName).eq("grade",String(grade)).maybeSingle() : Promise.resolve({data:null,error:null}),
      uniformName ? db.from("sa42_uniform_attendance_sessions").select("marks").eq("academic_year",year)
        .eq("activity_name",uniformName).eq("grade",String(grade)).limit(251) : Promise.resolve({data:[],error:null}),
    ]);
    must(!clubEval.error && !clubSessions.error && !uniformEval.error && !uniformSessions.error,"STUDENT_DASHBOARD_RESULTS_LOOKUP");
    if((clubEval.data??[]).length>1 || (clubSessions.data??[]).length>250 || (uniformSessions.data??[]).length>250)
      throw new DashboardError(409,"RESULTS_AMBIGUOUS","พบข้อมูลกิจกรรมที่ต้องตรวจสอบก่อนสรุปผล");
    const summarizeMarks=(rows:{marks:unknown}[],accepted:Readonly<Record<string,string>>,keys:readonly string[])=>{
      const counts:Record<string,number>=Object.fromEntries(keys.map(k=>[k,0]));
      for(const row of rows){const key=readMarkCounter(row.marks,card,accepted);if(key)counts[key]++;}
      return counts;
    };
    const cc=clubName ? summarizeMarks(clubSessions.data??[],
      {PRESENT:"present",ABSENT:"absent",LEAVE:"leave",LATE:"late"},["present","absent","leave","late"]) : null;
    const clubAttendance=cc?{present:cc.present,absent:cc.absent,leave:cc.leave,late:cc.late}:null;
    const uc=uniformName ? summarizeMarks(uniformSessions.data??[],
      {"มา":"present","ขาด":"absent","ลา":"leave","ป่วย":"sick"},["present","absent","leave","sick"]) : null;
    const uniformAttendance=uc?{present:uc.present,absent:uc.absent,leave:uc.leave,sick:uc.sick}:null;
    const records=volunteers.data??[];
    const volunteerEval=semester ? resultFor(volEval.data?.results,card) : "NOT_EVALUATED";
    const clubVerdict=semester && clubEval.data?.length===1 ? resultFor(clubEval.data[0].results,card) : "NOT_EVALUATED";
    const uniformVerdict=semester && uniformName ? resultFor(uniformEval.data?.results,card) : "NOT_EVALUATED";
    const pendingCount=records.filter(r=>r.status==="PENDING").length;
    const rejectedCount=records.filter(r=>r.status==="REJECTED").length;
    const activeCount=records.filter(r=>r.status==="APPROVED" && r.participated!==false).length;
    const approved=records.reduce((total,row)=>total+approvedMinutes(row),0);
    const evaluations:Verdict[]=[clubVerdict,volunteerEval];
    if(withUniform)evaluations.push(uniformVerdict);
    const alerts:StudentDashboardPayload["alerts"]=[];
    if(!clubName)alerts.push({text:"ยังไม่พบชุมนุมที่ยืนยันในปีนี้",href:"/ckw-activity/work/student-club"});
    if(requests.data?.[0]?.status==="PENDING")alerts.push({text:"คำขอชุมนุมกำลังรอการตรวจสอบ",href:"/ckw-activity/work/student-club"});
    if(semester === null)alerts.push({text:"ยังยืนยันภาคเรียนปัจจุบันจากปฏิทินกลางไม่ได้ กรุณาติดต่อผู้ดูแล",href:"/student/dashboard"});
    if(pendingCount)alerts.push({text:`มีกิจกรรมเพื่อสังคมฯ รอครูตรวจ ${pendingCount} รายการ`,href:"/ckw-activity/work/student-volunteer"});
    if(evaluations.some(v=>v==="NOT_EVALUATED"))alerts.push({text:"ยังมีรายการที่ไม่มีผลประเมินของภาคเรียนนี้",href:"/student/dashboard"});
    const payload:StudentDashboardPayload={
      year,semester,updatedAt:new Date().toISOString(),
      student:{code,name:clean(student.full_name),grade,room,number:typeof student.no==="number"?student.no:null},
      club:{name:clubName,applicationStatus:requests.data?.[0]?.status??null,attendance:clubAttendance,evaluation:clubVerdict},
      volunteer:{approvedMinutes:approved,approvedCount:activeCount,pendingCount,rejectedCount,
        notParticipatedCount:records.filter(r=>r.status==="APPROVED"&&r.participated===false).length,evaluation:volunteerEval},
      uniform:withUniform?{applicable:true,name:uniformName,attendance:uniformAttendance,evaluation:uniformVerdict}:null,
      overall:{evaluation:overallVerdict(evaluations)},alerts,
      recent:records.slice(0,5).map(r=>({title:clean(r.activity_name),date:clean(r.activity_date),status:clean(r.status)})),
    };
    return reply(payload);
  }catch(error){
    if(error instanceof DashboardError)return reply({error:error.message,code:error.code},error.status);
    console.error("SA55.9 student dashboard:",error instanceof Error?error.message:"unknown");
    return reply({error:"ไม่สามารถโหลดข้อมูลกิจกรรมได้ กรุณาลองอีกครั้ง",code:"DASHBOARD_UNAVAILABLE"},503);
  }
}
