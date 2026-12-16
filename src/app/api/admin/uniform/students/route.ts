import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { reconcileStudents } from "@/lib/sa-uniform-students";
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
async function year(db:Client){const rows=await all(db,"system_settings","academic_year","academic_year");if(rows.length!==1||rows[0].academic_year!=="2569")throw new Denied("ปีการศึกษาปัจจุบันไม่ใช่ 2569",409);}
function failure(e:unknown){if(e instanceof Denied)return reply({error:e.message},e.status);console.error("SA36B",e instanceof Error?e.message:"unknown");return reply({error:"โหลดหรือบันทึกข้อมูลไม่สำเร็จ ตรวจสอบ SQL SA-36B"},500);}
export async function GET(req:NextRequest){try{const {db}=await authorize(req);await year(db);const [master,roster,audit]=await Promise.all([all(db,"student_database","id,student_id_card,full_name,grade_level,classroom,no,is_active","id"),all(db,"uniform_activities","id,student_id_card,activity_name,grade_level,classroom,level_1,level_2,level_3,attendance,total_present,evaluation_result","id",true),db.from("sa_uniform_student_move_audit_24b").select("id,student_master_id,before_scope,after_scope,actor_email,created_at,reason,batch_id").eq("academic_year","2569").order("created_at",{ascending:false}).limit(100)]);if(audit.error)throw Error("AUDIT_READ");return reply({...reconcileStudents(master.filter(m=>m.is_active===true),roster),audit:audit.data??[]});}catch(e){return failure(e);}}
export async function POST(req:NextRequest){try{const {db,id,email}=await authorize(req);await year(db);const raw=await req.text();if(raw.length>100000)return reply({error:"คำขอใหญ่เกินไป"},400);let b:Row;try{b=JSON.parse(raw);}catch{return reply({error:"คำขอไม่ถูกต้อง"},400);}if(!b||!Array.isArray(b.students)||b.students.length<1||b.students.length>30||typeof b.reason!=="string"||b.reason.trim().length<3||b.reason.length>300||!b.target||typeof b.target!=="object"||Array.isArray(b.target))return reply({error:"กรุณาตรวจสอบรายการและเหตุผล"},400);
 const operation=b.operation??"move";
 if(operation!=="move"&&operation!=="assign"&&operation!=="change")return reply({error:"ประเภทการดำเนินการไม่ถูกต้อง"},400);
 const params={p_students:b.students,p_target:b.target,p_reason:b.reason,p_actor:id,p_email:email};
 const {data,error}=operation==="move"?await db.rpc("sa36b_move_students",params):await db.rpc("sa36b2_assign_or_change",{...params,p_operation:operation});if(error){const m=String(error.message);if(m.includes("SA36B2_HISTORY"))return reply({error:"พบประวัติเครื่องแบบหรือผลประเมินเดิม จึงยังไม่อนุญาตให้เพิ่ม/เปลี่ยนประเภทกิจกรรม กรุณาพักไว้ตรวจสอบ SA-37/38"},409);if(m.includes("SA36B_")||m.includes("SA36B2_"))return reply({error:"ไม่สามารถย้ายได้ ข้อมูลเปลี่ยนหรือไม่ผ่านเงื่อนไข กรุณารีเฟรชและตรวจสอบอีกครั้ง"},409);throw Error(error.code||"WRITE_ERROR");}return reply(data);}catch(e){return failure(e);}}
