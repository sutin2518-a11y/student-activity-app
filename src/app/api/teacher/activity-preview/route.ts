import { activityYearCheck } from "@/lib/sa49/activity-year-bridge";
import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { clean, gradeKey, volunteerProfile } from "@/lib/sa-activity-match";

import { clubActor, clubScopes, clubRoster } from "@/lib/sa-club-access";

type Row = Record<string, unknown>;
type Activity = {id:string; club_name?:string; activity_name?:string; grade_level?:string; cleanGradeNum?:string; teacher_name:string; group_no?:string; division_no?:string; access_scope?:"GRADE"; assignment_role?:string};
function reply(body:unknown,status=200) {return NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Vary":"Authorization"}});}
class Denied extends Error { constructor(message:string, readonly status=403){super(message);} }
// Page through legacy tables without raising the default Supabase row limit.
async function readAll(client:SupabaseClient, table:string, fields:string, order:string, filter?:(q:any)=>any):Promise<Row[]> {
  const out:Row[]=[];
  for(let start=0;start<50000;start+=500){
    let q=client.from(table).select(fields).order(order,{ascending:true});
    if(filter) q=filter(q);
    const {data,error}=await q.range(start,start+499);
    if(error) throw new Error(`${table}: ${error.code}`);
    // Dynamic table names produce a broad Supabase union type; validate the runtime shape before narrowing.
    const rows: Row[] = Array.isArray(data) ? (data as unknown as Row[]) : []; out.push(...rows);
    if(rows.length<500)return out;
  }
  throw new Error(`Read limit: ${table}`);
}
async function verifiedCaller(req:NextRequest){
  const token=/^Bearer\s+([^\s]+)$/.exec(req.headers.get("authorization")||"")?.[1];
  if(!token)throw new Denied("กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน",401);
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL, anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!anon||!secret)throw new Denied("ยังไม่ได้ตั้งค่า Server Environment",503);
  const auth={persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
  const caller=createClient(url,anon,{auth,global:{headers:{Authorization:`Bearer ${token}`}}});
  const {data,error}=await caller.auth.getUser(token);
  const user=data.user;
  if(error||!user)throw new Denied("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่",401);
  const email=clean(user.email).toLowerCase();
  if(!/^[a-z0-9._%+\-]+@chiangkham\.ac\.th$/.test(email)||!user.email_confirmed_at||!user.identities?.some(i=>i.provider==="google"))throw new Denied("ต้องใช้บัญชี Google โรงเรียนที่ยืนยันแล้ว");
  return {caller,email,url,secret,auth,userId:user.id};
}
async function currentYear(caller:SupabaseClient){
  const settings=await readAll(caller,"system_settings","academic_year","academic_year");
  const years=[...new Set(settings.map(x=>clean(x.academic_year)).filter(Boolean))];
  if(years.length!==1||!/^25\d{2}$/.test(years[0]))throw new Denied("ไม่สามารถยืนยันปีการศึกษาปัจจุบัน",409);
  const aligned = await activityYearCheck(caller, years[0]);
  if (!aligned.ok) throw new Denied(aligned.message, aligned.status);
  return aligned.year;
}
// SA-35.2: only the administrator-maintained directory identifies new teachers.
// A missing profile never authorizes a student roster. Provisioning is POST-only and gated.
async function directoryActor(client:SupabaseClient,email:string){
  const [directory,teachers]=await Promise.all([
    readAll(client,"sa_teacher_directory_22b","teacher_id,directory_email","teacher_id"),
    readAll(client,"teachers","id,full_name","id"),
  ]);
  const actor=clubActor(directory,teachers,email);
  if(!actor)throw new Denied("ยังไม่พบบัญชีครูที่ชัดเจนในทะเบียนกลาง กรุณาติดต่อแอดมิน");
  return actor;
}
async function newTeacherStatus(client:SupabaseClient,email:string){
  const actor=await directoryActor(client,email);
  const year=await currentYear(client);
  if(year!=="2569")throw new Denied("ยังไม่มีทะเบียนชุมนุมสำหรับปีการศึกษาปัจจุบัน",409);
  const assignments=await readAll(client,"sa_club_adviser_registry_24b","order_no,adviser_no,is_active","order_no",q=>q.eq("academic_year",year).eq("candidate_master_teacher_id",actor.id).order("adviser_no",{ascending:true}));
  return {actor,year,hasAssignment:assignments.some(a=>a.is_active===true)};
}
// SA-35: verified Google identity, explicit registry approval, read-only scope.
async function clubPreview(req:NextRequest){
  const {email,url,secret,auth,userId}=await verifiedCaller(req);
  const privateClient=createClient(url,secret,{auth});
  const {data:profile,error}=await privateClient.from("profiles").select("role,full_name").eq("id",userId).maybeSingle();
  if(error)throw new Error("club profile lookup failed");
  const profileRole=clean(profile?.role).toLowerCase();
  const adminEmails=(process.env.STUDENT_ADMIN_EMAILS||"").split(",").map(v=>v.trim().toLowerCase()).filter(Boolean);
  const admin=profileRole==="admin"&&adminEmails.includes(email);
  if(profileRole==="admin"&&!admin)throw new Denied("บัญชีแอดมินยังไม่อยู่ในรายชื่อผู้ดูแลระบบ");
  if(!profile){
    if(req.nextUrl.searchParams.has("id"))throw new Denied("บัญชีครูยังไม่เปิดสิทธิ์ดูรายชื่อนักเรียน");
    const pending=await newTeacherStatus(privateClient,email);
    return {items:[],review:0,year:pending.year,teacherName:pending.actor.name,accessMode:"TEACHER_PENDING",onboardingPending:true,hasAssignment:pending.hasAssignment};
  }
  if(!admin&&profileRole!=="teacher")throw new Denied("บัญชีนี้ไม่มีสิทธิ์ครูที่ปรึกษาชุมนุม");
  const year=await currentYear(privateClient);
  if(year!=="2569")throw new Denied("ยังไม่มีทะเบียนชุมนุมที่ตรวจสอบแล้วสำหรับปีการศึกษาปัจจุบัน",409);
  let teacherId:string|null=null,teacherName=clean(profile?.full_name)||"ผู้ดูแลระบบ";
  if(!admin){
    const actor=await directoryActor(privateClient,email);
    teacherId=actor.id;teacherName=actor.name;
  }
  const [clubs,advisers,groups]=await Promise.all([
    readAll(privateClient,"sa_club_order_registry_24b","academic_year,order_no,title,transcription_reviewed,is_active","order_no",q=>q.eq("academic_year",year)),
    readAll(privateClient,"sa_club_adviser_registry_24b","academic_year,order_no,adviser_no,candidate_master_teacher_id,review_status,approved,is_active","order_no",q=>q.eq("academic_year",year).order("adviser_no",{ascending:true})),
    readAll(privateClient,"sa_club_group_review_24b","academic_year,source_title,suggested_order_no,suggestion_type,approved","source_title",q=>q.eq("academic_year",year)),
  ]);
  const result=clubScopes(year,clubs,advisers,groups,{admin,teacherId});
  const id=req.nextUrl.searchParams.get("id");
  if(!id)return {...result,year,teacherName,accessMode:admin?"ADMIN_ALL":"TEACHER_ASSIGNED"};
  const selected=result.items.find(a=>a.id===id);
  if(!selected)throw new Denied("ชุมนุมนี้ไม่อยู่ในรายการที่ได้รับสิทธิ์");
  if(selected.sourceTitle===null)return {...clubRoster(year,null,[],[]),history:[],year};
  // Only after the selected scope is verified. Load the current-year roster to detect conflicting memberships.
  const roster=await readAll(privateClient,"club_activities","id,academic_year,student_id,grade_level,classroom,club_name","id",q=>q.eq("academic_year",year));
  const keys=[...new Set(roster.filter(r=>String(r.club_name??"").trim()===selected.sourceTitle).map(r=>String(r.student_id??"").trim()).filter(Boolean))];
  const master:Row[]=[];
  for(let start=0;start<keys.length;start+=80){
    master.push(...await readAll(privateClient,"student_database","id,student_id_card,full_name,grade_level,classroom,no,is_active","id",q=>q.in("student_id_card",keys.slice(start,start+80)).eq("is_active",true)));
  }
  // Legacy history has no reliable academic year; deliberately not read or evaluated in SA-35.
  return {...clubRoster(year,selected.sourceTitle,roster,master),history:[],year};
}
// SA-31: use only the private SA-30 registry and verified school account, never the legacy name or unit match.
async function uniformAssignments(req:NextRequest){
  const {email,url,secret,auth,userId}=await verifiedCaller(req);
  const privateClient=createClient(url,secret,{auth});
  // The app's actual staff role is stored in profiles. Admin-wide access is granted
  // only when BOTH the server allowlist and the authenticated profile role agree.
  const {data:profile,error:profileError}=await privateClient.from("profiles").select("role,full_name").eq("id",userId).maybeSingle();
  if(profileError)throw new Error("profile role lookup failed");
  const profileRole=clean(profile?.role).toLowerCase();
  const adminEmails=(process.env.STUDENT_ADMIN_EMAILS||"").split(",").map(v=>v.trim().toLowerCase()).filter(Boolean);
  if(profileRole==="admin"){
    if(!adminEmails.includes(email))throw new Denied("บัญชีนี้เป็นแอดมิน แต่ยังไม่ได้รับอนุญาตให้อ่านข้อมูลกิจกรรมทุกระดับชั้น กรุณาตรวจ STUDENT_ADMIN_EMAILS");
    const year=await currentYear(privateClient);
    // Build admin navigation from real current-year roster combinations, not fabricated teacher assignments.
    const [registryRows,roster]=await Promise.all([
      readAll(privateClient,"sa_uniform_teacher_registry_24b","source_key,activity_name,grade","source_key",q=>q.eq("academic_year",year)),
      readAll(privateClient,"uniform_activities","id,activity_name,grade_level","id",q=>q.eq("academic_year",year)),
    ]);
    const allowed=new Set(["ลูกเสือ","เนตรนารี","ยุวกาชาด","ผู้บำเพ็ญประโยชน์"]);
    const pairs=new Map<string,{activity:string;grade:string}>();
    // Union actual teacher registry assignments with student roster combinations so
    // admins can inspect an authorized activity/grade even when its roster is empty.
    for(const row of registryRows){
      const activity=clean(row.activity_name),grade=clean(row.grade);
      if(!allowed.has(activity)||!["1","2","3"].includes(grade))continue;
      pairs.set(JSON.stringify([activity,grade]),{activity,grade});
    }
    for(const row of roster){
      const activity=clean(row.activity_name),grade=gradeKey(row.grade_level);
      if(!allowed.has(activity)||!["1","2","3"].includes(grade))continue;
      pairs.set(JSON.stringify([activity,grade]),{activity,grade});
    }
    const items:Activity[]=[...pairs.values()]
      .sort((a,b)=>a.activity.localeCompare(b.activity,"th")||Number(a.grade)-Number(b.grade))
      .map(({activity,grade})=>({
        id:`UNIFORM_ADMIN_${encodeURIComponent(activity)}_M${grade}`,
        activity_name:activity,grade_level:`ม.${grade}`,cleanGradeNum:grade,
        teacher_name:clean(profile?.full_name)||"ผู้ดูแลระบบ",access_scope:"GRADE",assignment_role:"ADMIN",
      }));
    return {caller:privateClient,teacherName:clean(profile?.full_name)||"ผู้ดูแลระบบ",items,review:0,year,accessMode:"ADMIN_ALL" as const,masterClient:privateClient};
  }
  // Existing SA-31 verified-directory access is retained for teachers without profiles.
  // A known non-teacher role must never acquire teacher access through a directory match.
  if(profile && profileRole!=="teacher")throw new Denied("บัญชีนี้ไม่มีสิทธิ์ครูกิจกรรมเครื่องแบบ");
  const actor=await directoryActor(privateClient,email);
  const year=await currentYear(privateClient);
  const all=await readAll(privateClient,"sa_uniform_teacher_registry_24b","source_key,source_name,activity_name,grade,assignment_role,level_1,level_2,level_3","source_key",q=>q.eq("academic_year",year).eq("master_teacher_id",Number(actor.id)).eq("is_active",true));
  const items:Activity[]=[];let review=0;const seen=new Set<string>();
  const allowed=new Set(["ลูกเสือ","เนตรนารี","ยุวกาชาด","ผู้บำเพ็ญประโยชน์"]);
  for(const a of all){
    const grade=clean(a.grade),activity=clean(a.activity_name),role=clean(a.assignment_role);
    // A future unit-specific assignment must not silently expand to a whole-grade grant.
    if(!allowed.has(activity)||!["1","2","3"].includes(grade)||role!=="TEACHER"||[a.level_1,a.level_2,a.level_3].some(v=>v!==null&&v!==undefined)){review++;continue;}
    const key=JSON.stringify([activity,grade]);if(seen.has(key)){review++;continue;}seen.add(key);
    items.push({id:`UNIFORM_REG_${String(a.source_key)}`,activity_name:activity,grade_level:`ม.${grade}`,cleanGradeNum:grade,teacher_name:clean(a.source_name),access_scope:"GRADE",assignment_role:role});
  }
  return {caller:privateClient,teacherName:actor.name,items,review,year,accessMode:"TEACHER_ASSIGNED" as const,masterClient:privateClient};
}
async function detail(caller:SupabaseClient,masterClient:SupabaseClient,kind:string,selected:Activity,year:string,includeHistory=true){
  const legacyRows=kind==="CLUB" ? await readAll(caller,"club_activities","id,student_id,full_name,grade_level,classroom,no,club_name","id",q=>q.eq("club_name",selected.club_name)) :
    (await readAll(caller,"uniform_activities","id,student_id_card,full_name,grade_level,classroom,no,activity_name,level_1,level_2,level_3","id",q=>q.eq("activity_name",selected.activity_name).eq("academic_year",year))).filter(r=>selected.access_scope==="GRADE"&&clean(r.activity_name)===selected.activity_name&&gradeKey(r.grade_level)===selected.cleanGradeNum);
  // Current active master roster is used as a second check, not an implicit import or data repair.
  const studentKey=(r:Row)=>clean(kind==="CLUB"?r.student_id:r.student_id_card);
  const candidates=[...new Set(legacyRows.map(studentKey).filter(Boolean))];
  const master:Row[]=[],scopeRows:Row[]=[];
  for(let start=0;start<candidates.length;start+=240){
    const chunks=Array.from({length:3},(_,i)=>candidates.slice(start+i*80,start+(i+1)*80)).filter(c=>c.length);
    const batch=await Promise.all(chunks.map(async chunk=>{
      const [m,scopes]=await Promise.all([
        readAll(masterClient,"student_database","id,student_id_card,full_name,grade_level,classroom,no,is_active","id",q=>q.in("student_id_card",chunk).eq("is_active",true)),
        kind==="UNIFORM"?readAll(caller,"uniform_activities","id,student_id_card,activity_name,grade_level,classroom,level_1,level_2,level_3","id",q=>q.eq("academic_year",year).in("student_id_card",chunk)):Promise.resolve([] as Row[])
      ]);return {m,scopes};
    }));
    for(const b of batch){master.push(...b.m);scopeRows.push(...b.scopes);}
  }
  const scopeKey=(r:Row)=>JSON.stringify([clean(r.activity_name),gradeKey(r.grade_level),clean(r.classroom),clean(r.level_1),clean(r.level_2),clean(r.level_3)]);
  const emitted=new Set<string>();let duplicateCollapsed=0;
  const rows:Row[]=[];let unmatched=0;
  for(const r of legacyRows){
    const key=studentKey(r), found=master.filter(m=>clean(m.student_id_card)===key);
    if(!key||found.length!==1||gradeKey(r.grade_level)!==gradeKey(found[0].grade_level)||clean(r.classroom)!==clean(found[0].classroom)){unmatched++;continue;}
    if(kind==="UNIFORM"){
      const scopes=scopeRows.filter(x=>studentKey(x)===key);
      if(scopes.length===0||scopes.some(x=>scopeKey(x)!==scopeKey(r))){unmatched++;continue;}
      if(emitted.has(key)){duplicateCollapsed++;continue;}emitted.add(key);
    }else if(legacyRows.filter(x=>studentKey(x)===key).length!==1){unmatched++;continue;}
    rows.push({...r,full_name:found[0].full_name,grade_level:found[0].grade_level,classroom:found[0].classroom,no:found[0].no});
  }
  const ids=new Set(rows.map(studentKey));
  const keys=kind==="CLUB"?[`CLUB_${selected.club_name}`]:[`UNIFORM_${selected.activity_name}`,`UNIFORM_${selected.activity_name}_M${selected.cleanGradeNum}`];
  const history:Row[]=[];const studentIds=[...ids];
  if(includeHistory)for(let start=0;start<studentIds.length;start+=80){
    const chunk=studentIds.slice(start,start+80);
    // Stable order by date and student key, and activity id for the two uniform legacy keys.
    for(const key of keys){
      for(let offset=0;offset<50000;offset+=500){
        const {data,error}=await caller.from("attendance_records").select("student_key,attendance_date,status,evaluation").eq("activity_type",kind).eq("activity_id",key).in("student_key",chunk).order("attendance_date",{ascending:false}).order("student_key",{ascending:true}).range(offset,offset+499);
        if(error)throw new Error("attendance history failed");
        const page=(data??[]) as Row[];history.push(...page.filter(r=>ids.has(clean(r.student_key))));
        if(page.length<500)break;
        if(offset===49500)throw new Error("attendance history limit");
      }
    }
  }
  rows.sort((a,b)=>Number(gradeKey(a.grade_level))-Number(gradeKey(b.grade_level))||Number(a.classroom)-Number(b.classroom)||Number(a.no)-Number(b.no));
  return {rows,history,historyLoaded:includeHistory,unmatched,duplicateCollapsed,matchedRosterCount:legacyRows.length};
}
async function volunteer(req:NextRequest){
  const {caller,url,secret,auth}=await verifiedCaller(req);
  const view=req.nextUrl.searchParams.get("view")??"ALL";
  if(!["ALL","PENDING","APPROVED","SUMMARY"].includes(view))throw new Denied("ตัวเลือกข้อมูลไม่ถูกต้อง",400);
  // SA-13 validates approved current-year advisor email, verified Google identity and conflicting teacher_id.
  const {data,error}=await caller.rpc("sa_advisor_my_class_23a");
  if(error||!data||!Array.isArray(data.rooms))throw new Denied("ไม่สามารถยืนยันห้องที่ปรึกษาปีปัจจุบัน",403);
  const profileReader=createClient(url,secret,{auth});
  const rooms=(data.rooms as {grade:string;room:string;students:{student_card:string;name:string;no:number|null}[]}[]);
  const assignments=rooms.map(r=>({grade_level:r.grade,classroom:r.room}));
  const students:Row[]=[];let missing=0;
  const cardCounts=new Map<string,number>();
  for(const room of rooms)for(const s of room.students){const card=clean(s.student_card);cardCounts.set(card,(cardCounts.get(card)??0)+1);}
  for(const room of rooms){
    const cards=[...new Set(room.students.map(s=>clean(s.student_card)).filter(Boolean))];
    const profiles:Row[]=[];
    for(let start=0;start<cards.length;start+=80){
      const chunk=cards.slice(start,start+80);
      profiles.push(...await readAll(profileReader,"profiles","id,student_id_card,full_name,grade_level,classroom,role","id",q=>q.in("student_id_card",chunk)));
    }
    for(const [index,s] of room.students.entries()){
      const card=clean(s.student_card);
      const matched=cardCounts.get(card)===1?volunteerProfile(profiles,card,room.grade,room.room):null;
      if(!matched)missing++;
      students.push({id:matched?matched.id:null,rowKey:`${room.grade}/${room.room}/${index}`,student_id_card:card,full_name:s.name,grade_level:room.grade,classroom:room.room,no:s.no,profileMatched:!!matched});
    }
  }
  const byId=new Map(students.filter(s=>s.profileMatched).map(s=>[String(s.id),s]));const ids=[...byId.keys()];
  const records:Row[]=[];
  for(let start=0;start<ids.length;start+=80){
    const chunk=ids.slice(start,start+80);
    const fields=view==="SUMMARY"?"id,student_id,hours,minutes,status":"id,student_id,activity_name,description,activity_date,hours,minutes,drive_url,status,created_at";
    const found=await readAll(caller,"volunteer_records",fields,"id",q=>{
      const base=q.in("student_id",chunk);
      return view==="PENDING"?base.eq("status","PENDING"):view==="SUMMARY"?base.eq("status","APPROVED"):view==="APPROVED"?base.in("status",["APPROVED","REJECTED"]):base;
    });
    for(const row of found){const profile=byId.get(String(row.student_id));if(profile)records.push({...row,drive_url:/^https?:\/\//i.test(clean(row.drive_url))?row.drive_url:null,profiles:profile});}
  }
  records.sort((a,b)=>clean(b.created_at).localeCompare(clean(a.created_at)));
  return {assignments,students:view==="SUMMARY"||view==="ALL"?students:[],records,missing,year:data.academicYear};
}
// Only approved activity rows visible to this caller contribute to the dashboard.
// Profile lookup keys come from those rows, never from request parameters.
async function volunteerDashboard(req:NextRequest){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
 secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!anon||!secret)throw new Denied("ตั้งค่าระบบไม่ครบ",503);
 const auth={persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
 const token=/^Bearer ([a-zA-Z0-9._-]+)$/.exec(req.headers.get("authorization")||"")?.[1];
 const caller=createClient(url,anon,{auth,global:{headers:token?{Authorization:"Bearer "+token}:{}}});
 const reader=createClient(url,secret,{auth});
 const rows=await readAll(caller,"volunteer_records","id,student_id,hours,minutes,drive_url,activity_name,activity_date,created_at","id",q=>q.eq("status","APPROVED"));
 const ids=[...new Set(rows.map(r=>clean(r.student_id)).filter(Boolean))];
 const levels=new Map<string,string>();
 for(let i=0;i<ids.length;i+=80){
   const batch=ids.slice(i,i+80);
   for(const p of await readAll(reader,"profiles","id,grade_level","id",q=>q.in("id",batch)))
     levels.set(clean(p.id),gradeKey(p.grade_level));
 }
 const mins=(r:Row)=>Number(r.hours||0)*60+Number(r.minutes||0);
 const total=rows.reduce((n,r)=>n+mins(r),0);
 const grades=[1,2,3,4,5,6].map(g=>{
   const group=rows.filter(r=>levels.get(clean(r.student_id))===String(g));
   return {grade:"ม."+g,count:group.length,totalHours:Math.floor(group.reduce((n,r)=>n+mins(r),0)/60)};
 });
 const gallery=rows.filter(r=>/^https?:\/\//i.test(clean(r.drive_url))).sort((a,b)=>clean(b.created_at).localeCompare(clean(a.created_at)))
 .map(({id,activity_name,activity_date,drive_url,hours,minutes})=>({id,activity_name,activity_date,drive_url,hours,minutes}));
 return {stats:{totalHours:Math.floor(total/60),totalMinutes:total%60,totalApprovedRecords:rows.length,totalStudents:ids.length},grades,gallery};
}
async function volunteerAdmin(req:NextRequest){
 const {url,secret,auth,email,userId,caller}=await verifiedCaller(req);
 const reader=createClient(url,secret,{auth});
 const admin=(process.env.STUDENT_ADMIN_EMAILS||"").split(",").map(s=>s.trim().toLowerCase()).includes(email);
 if(!admin)throw new Denied("สำหรับแอดมินเท่านั้น");
 const role=await reader.from("profiles").select("role").eq("id",userId).single();
 if(role.error||role.data?.role!=="admin")throw new Denied("สำหรับแอดมินเท่านั้น");
 const profiles=await readAll(reader,"profiles","id,student_id_card","id",q=>q.eq("role","student"));
 const codes=new Map(profiles.map(p=>[clean(p.id),clean(p.student_id_card)]));
 const rows=await readAll(caller,"volunteer_records","id,student_id,hours,minutes","id",q=>q.eq("status","APPROVED"));
 return {records:rows.map(row=>({card:codes.get(clean(row.student_id)),hours:row.hours,minutes:row.minutes})).filter(r=>r.card)};
}
export async function GET(req:NextRequest){
  try{
    const kind=req.nextUrl.searchParams.get("kind");
    if(kind==="VOLUNTEER_DASHBOARD")return reply(await volunteerDashboard(req));
    if(kind==="VOLUNTEER_ADMIN")return reply(await volunteerAdmin(req));
    if(kind==="VOLUNTEER")return reply(await volunteer(req));
    if(kind!=="CLUB"&&kind!=="UNIFORM")return reply({error:"ประเภทกิจกรรมไม่ถูกต้อง"},400);
    if(kind==="CLUB")return reply(await clubPreview(req));
    const u=await uniformAssignments(req);const caller=u.caller,teacherName=u.teacherName,result={items:u.items,review:u.review,year:u.year,accessMode:u.accessMode};
    const id=req.nextUrl.searchParams.get("id");
    if(!id)return reply({...result,teacherName});
    const selected=result.items.find(a=>a.id===id);
    if(!selected)throw new Denied("กิจกรรมนี้ไม่อยู่ในรายการที่จับคู่ได้");
    return reply(await detail(caller,u.masterClient,kind,selected,result.year,req.nextUrl.searchParams.get("history")!=="0"));
  }catch(e){if(e instanceof Denied)return reply({error:e.message},e.status);console.error("SA31 preview",e instanceof Error?e.message:"unknown");return reply({error:"โหลดข้อมูลไม่สำเร็จ กรุณาตรวจสอบทะเบียนและสิทธิ์ฐานข้อมูล"},500);}
}

// Never provision during GET or from a caller-supplied identity/role.
export async function POST(req:NextRequest){
  try{
    const {email,url,secret,auth,userId}=await verifiedCaller(req);
    const client=createClient(url,secret,{auth});
    const {data:profile,error}=await client.from("profiles").select("role").eq("id",userId).maybeSingle();
    if(error)throw new Error("onboarding profile lookup failed");
    if(profile){
      if(clean(profile.role).toLowerCase()!=="teacher")throw new Denied("บัญชีนี้มีบทบาทเดิมอยู่แล้ว กรุณาติดต่อแอดมิน");
      await directoryActor(client,email);
      return reply({status:"EXISTING_TEACHER"});
    }
    const actor=await directoryActor(client,email);
    // The legacy master has no active flag. Require a separate administrator-confirmed list
    // and a global opt-in AFTER the RLS/API review. Default is deliberately no writes.
    const activeEmails=(process.env.SA_ACTIVE_TEACHER_EMAILS||"").split(",").map(v=>v.trim().toLowerCase()).filter(Boolean);
    if(process.env.SA_TEACHER_AUTO_PROVISION_ENABLED!=="true"||!activeEmails.includes(email))return reply({status:"PENDING_ACTIVATION"});
    const {data,error:rpcError}=await client.rpc("sa35_provision_teacher_profile",{p_user_id:userId,p_email:email,p_teacher_id:actor.id});
    if(rpcError)throw new Error("onboarding transaction failed");
    if(data!=="CREATED"&&data!=="EXISTING_TEACHER")throw new Error("unexpected onboarding result");
    return reply({status:data});
  }catch(e){if(e instanceof Denied)return reply({error:e.message},e.status);console.error("SA35.2 onboarding failed");return reply({error:"ตรวจสอบบัญชีครูใหม่ไม่สำเร็จ กรุณาติดต่อแอดมิน"},500);}
}
