import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
function factory(url:string,key:string){return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});}
type Client=ReturnType<typeof factory>;
type Row=Record<string,unknown>;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
class Denied extends Error{constructor(message:string,readonly status=403){super(message);}}
async function authorize(req:NextRequest){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!anon||!secret)throw new Denied("ยังไม่ได้ตั้งค่า Server",503);
 const token=/^Bearer\s+([^\s]+)$/.exec(req.headers.get("authorization")||"")?.[1];if(!token)throw new Denied("กรุณาเข้าสู่ระบบ",401);
 const {data,error}=await factory(url,anon).auth.getUser(token);const user=data.user;
 if(error||!user)throw new Denied("กรุณาเข้าสู่ระบบใหม่",401);
 const email=(user.email||"").trim().toLowerCase();const allow=(process.env.STUDENT_ADMIN_EMAILS||"").split(",").map(v=>v.trim().toLowerCase());
 if(!allow.includes(email)||!email.endsWith("@chiangkham.ac.th")||!user.email_confirmed_at||!user.identities?.some(i=>i.provider==="google"))throw new Denied("เฉพาะแอดมินที่ได้รับอนุญาต");
 const db=factory(url,secret);const {data:profile,error:pe}=await db.from("profiles").select("role").eq("id",user.id).maybeSingle();
 if(pe||profile?.role!=="admin")throw new Denied("เฉพาะบัญชีแอดมิน");
 return {db,email,id:user.id};
}
async function all(db:Client,table:string,fields:string,order:string,year=false){const rows:Row[]=[];for(let i=0;i<20000;i+=500){let q=db.from(table).select(fields).order(order);if(year)q=q.eq("academic_year","2569");const {data,error}=await q.range(i,i+499);if(error)throw Error(table+":"+error.code);const page=(data??[]) as unknown as Row[];rows.push(...page);if(page.length<500)return rows;}throw Error("READ_LIMIT");}
function failure(e:unknown){if(e instanceof Denied)return reply({error:e.message},e.status);console.error("SA36",e instanceof Error?e.message:"unknown");return reply({error:"ไม่สามารถโหลดหรือบันทึกทะเบียนได้ ตรวจสอบ SQL SA-36"},500);}
export async function GET(req:NextRequest){try{const {db}=await authorize(req);const view=req.nextUrl?.searchParams.get("view")??"all";
 if(!["all","teachers","units","audit"].includes(view))throw new Denied("ตัวเลือกข้อมูลไม่ถูกต้อง",400);
 const core=view==="all"||view==="teachers";
 const [rows,teachers,directory,audit,units]=await Promise.all([
 core?all(db,"sa_uniform_teacher_registry_24b","academic_year,source_key,source_name,activity_name,grade,assignment_role,master_teacher_id,match_method,is_active,revision,level_1,level_2,level_3","source_key",true):Promise.resolve([] as Row[]),
 core?all(db,"teachers","id,full_name,department","id"):Promise.resolve([] as Row[]),core?all(db,"sa_teacher_directory_22b","teacher_id,directory_email","teacher_id"):Promise.resolve([] as Row[]),
 (view==="all"||view==="audit")?db.from("sa_uniform_registry_audit_24b").select("id,source_key,action,actor_email,created_at,before_data,after_data").eq("academic_year","2569").order("created_at",{ascending:false}).limit(100):Promise.resolve({data:[],error:null}),
 (view==="all"||view==="units")?all(db,"uniform_activities","id,activity_name,grade_level,level_1,level_2,level_3","id",true):Promise.resolve([] as Row[])]);
 if(audit.error)throw Error("AUDIT_READ");const ds=new Map(directory.map(r=>[String(r.teacher_id),String(r.directory_email??"")]));const staff=teachers.map(t=>({id:String(t.id),full_name:String(t.full_name??""),department:String(t.department??""),email:ds.get(String(t.id))||""}));const byId=new Map(staff.map(t=>[t.id,t]));
 const counts=new Map<string,{activity:string;grade:string;group:string;division:string;unit:string;rows:number}>();for(const r of units){const [activity,grade,group,division,unit]=[r.activity_name,r.grade_level,r.level_1,r.level_2,r.level_3].map(v=>String(v??"").trim());const k=JSON.stringify([activity,grade,group,division,unit]);const old=counts.get(k);if(old)old.rows++;else counts.set(k,{activity,grade,group,division,unit,rows:1});}
 return reply({rows:rows.map(r=>({...r,master_name:byId.get(String(r.master_teacher_id))?.full_name||"",email:byId.get(String(r.master_teacher_id))?.email||""})),teachers:staff,audit:audit.data??[],units:[...counts.values()]});}catch(e){return failure(e);}}
export async function POST(req:NextRequest){try{const {db,email,id}=await authorize(req);const raw=await req.text();if(raw.length>12000)return reply({error:"คำขอใหญ่เกินไป"},400);let body:unknown;try{body=JSON.parse(raw);}catch{return reply({error:"คำขอไม่ถูกต้อง"},400);}if(!body||typeof body!=="object"||Array.isArray(body))return reply({error:"คำขอไม่ถูกต้อง"},400);const b=body as Row;const action=String(b.action??"");if(!["create","update","deactivate","restore"].includes(action)||!b.payload||typeof b.payload!=="object"||Array.isArray(b.payload))return reply({error:"คำสั่งไม่ถูกต้อง"},400);const p=b.payload as Row;const rev=b.revision;if(action!=="create"&&(!Number.isSafeInteger(rev)||Number(rev)<0||typeof p.source_key!=="string"))return reply({error:"ข้อมูลอ้างอิงไม่ถูกต้อง"},400);
 // New assignments must reference an existing master teacher. Derive the name on the server.
 if(action==="create"){
  if(!/^[1-9]\d*$/.test(String(p.master_teacher_id??"")))return reply({error:"กรุณาเลือกครูจากทะเบียนกลาง"},400);
  const {data:teacher,error:teacherError}=await db.from("teachers").select("id,full_name").eq("id",String(p.master_teacher_id)).maybeSingle();
  if(teacherError)throw Error("TEACHER_LOOKUP");
  if(!teacher||typeof teacher.full_name!=="string"||teacher.full_name.trim().length<2)return reply({error:"ไม่พบรหัสครูกลางที่ถูกต้อง"},400);
  p.source_name=teacher.full_name.trim();
 }
 if(["create","update"].includes(action)){if(typeof p.source_name!=="string"||p.source_name.trim().length<2||p.source_name.length>200||!["ลูกเสือ","เนตรนารี","ยุวกาชาด","ผู้บำเพ็ญประโยชน์"].includes(String(p.activity_name))||!(p.grade===null||["1","2","3"].includes(String(p.grade)))||!(p.master_teacher_id===null||/^[1-9]\d*$/.test(String(p.master_teacher_id))))return reply({error:"กรุณาตรวจสอบข้อมูลครูและกิจกรรม"},400);}
 const {data,error}=await db.rpc("sa36_uniform_mutate",{p_action:action,p_payload:p,p_revision:action==="create"?null:rev,p_actor:id,p_email:email});if(error){const m=String(error.message);const messages:Record<string,string>={SA36_STALE:"ข้อมูลเปลี่ยนแล้ว กรุณารีเฟรช",SA36_DUPLICATE:"มีการมอบหมายนี้แล้ว ตรวจสอบรายการที่ปิดไว้ด้วย",SA36_HEAD_PROTECTED:"รายการหัวหน้างานได้รับการป้องกัน ไม่ใช่ครูผู้สอน",SA36_YEAR:"ปีการศึกษาไม่ตรง",SA36_INVALID:"ข้อมูลไม่ถูกต้อง",SA36_INACTIVE:"รายการนี้ปิดใช้งานอยู่",SA36_TEACHER_MISSING:"ไม่พบรหัสครูกลาง"};for(const k in messages)if(m.includes(k))return reply({error:messages[k]},409);throw Error(error.code||"WRITE_ERROR");}return reply(data);}catch(e){return failure(e);}}
