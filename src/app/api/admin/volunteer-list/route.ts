import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
function factory(url:string,key:string){return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});}
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Vary":"Authorization"}});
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
export async function GET(req:NextRequest){try{
 const {db}=await authorize(req);
 const status=req.nextUrl.searchParams.get("status")??"PENDING",page=Number(req.nextUrl.searchParams.get("page")??"0");
 if(!["ALL","PENDING","APPROVED","REJECTED"].includes(status)||!Number.isSafeInteger(page)||page<0||page>10000)return reply({error:"ตัวเลือกไม่ถูกต้อง"},400);
 let q=db.from("volunteer_records").select("id,activity_name,description,activity_date,hours,status,created_at,profiles:student_id(full_name,grade_level,classroom,student_id_card)",{count:"exact"});
 if(status!=="ALL")q=q.eq("status",status);
 const {data,error,count}=await q.order("created_at",{ascending:false}).order("id",{ascending:false}).range(page*50,page*50+49);
 if(error||!Array.isArray(data)||typeof count!=="number")throw Error("VOLUNTEER_LIST_READ");
 return reply({records:data,total:count,page,pageSize:50});
 }catch(e){if(e instanceof Denied)return reply({error:e.message},e.status);return reply({error:"โหลดรายการจิตอาสาไม่สำเร็จ กรุณาลองใหม่"},500);}}
