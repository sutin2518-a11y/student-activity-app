import { activityYearCheck } from "@/lib/sa49/activity-year-bridge";
import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization'}});
async function context(req:NextRequest){
 const token=/^Bearer\s+([^\s]+)$/i.exec(req.headers.get('authorization')||'')?.[1];
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!token||!url||!anon||!secret)return null;
 const auth={persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
 const {data,error}=await createClient(url,anon,{auth}).auth.getUser(token),user=data.user;
 const email=(user?.email||'').trim().toLowerCase();
 if(error||!user||!user.email_confirmed_at||!user.identities?.some(i=>i.provider==='google')||! /^[a-z0-9._%+\-]+@chiangkham\.ac\.th$/.test(email))return null;
 return {client:createClient(url,secret,{auth}),actor:user.id,email};
}
type Order={order_no:number;title:string};
export async function GET(req:NextRequest){try{const c=await context(req);if(!c)return reply({error:'กรุณาเข้าสู่ระบบ Google โรงเรียน'},401);const aligned=await activityYearCheck(c.client);if(!aligned.ok)return reply({error:aligned.message},aligned.status);if(aligned.year!=="2569")return reply({error:"ฟังก์ชันกฎชุมนุมเดิมยังรองรับเฉพาะปี 2569"},409);
 const {data,error}=await c.client.rpc('sa40e3ab_teacher_orders',{p_actor:c.actor,p_email:c.email});if(error)throw Error('orders');const orders=(data??[]) as Order[];
 if(!orders.length)return reply({items:[]});
 const r=await c.client.from('sa40e2_club_rules').select('order_no,registry_title,condition_text,revision').eq('academic_year','2569').in('order_no',orders.map(x=>x.order_no));if(r.error)throw Error('rules');
 return reply({items:orders.map(o=>({...o,rule:(r.data??[]).find(x=>x.order_no===o.order_no)??null}))});
 }catch{return reply({error:'โหลดเงื่อนไขไม่สำเร็จ กรุณาตรวจ SQL'},503);}}
export async function POST(req:NextRequest){try{const c=await context(req);if(!c)return reply({error:'กรุณาเข้าสู่ระบบ Google โรงเรียน'},401);const aligned=await activityYearCheck(c.client);if(!aligned.ok)return reply({error:aligned.message},aligned.status);if(aligned.year!=="2569")return reply({error:"ฟังก์ชันกฎชุมนุมเดิมยังรองรับเฉพาะปี 2569"},409);const raw=await req.text();if(raw.length>20000)return reply({error:'ข้อมูลยาวเกินไป'},400);const b=JSON.parse(raw);if(!b||!Number.isSafeInteger(b.order_no)||!Number.isSafeInteger(b.revision)||b.revision<0||typeof b.title!=='string'||typeof b.condition!=='string'||!b.condition.trim()||b.condition.length>4000)return reply({error:'ข้อมูลไม่ถูกต้อง'},400);
 const {data,error}=await c.client.rpc('sa40e3ab_teacher_save',{p_actor:c.actor,p_email:c.email,p_order:b.order_no,p_title:b.title,p_revision:b.revision,p_condition:b.condition});if(error)return reply({error:'บันทึกไม่ได้: ตรวจสิทธิ์ครูหรือรีเฟรชข้อมูลล่าสุด'},409);return reply({rule:data});}catch{return reply({error:'บันทึกไม่สำเร็จ'},400);}}
