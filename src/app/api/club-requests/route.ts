import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
const TABLE='sa39g_club_requests';
const fields='id,student_code,claimed_name,order_no,source_title,reason,status,created_at,decided_at,decision_note';
const adminFields=`${fields},requester_email` as const;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization','X-Content-Type-Options':'nosniff'}});
class Denied extends Error{constructor(message:string,readonly status=403){super(message);}}
const clean=(v:unknown)=>String(v??'').trim();
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
async function context(req:NextRequest){
 const token=/^Bearer\s+([^\s]+)$/i.exec(req.headers.get('authorization')||'')?.[1];if(!token)throw new Denied('กรุณาเข้าสู่ระบบ Google โรงเรียน',401);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!anon||!secret)throw new Denied('ยังไม่ได้ตั้งค่า Server',503);
 const auth={persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
 const {data,error}=await createClient(url,anon,{auth}).auth.getUser(token),user=data.user;
 if(error||!user)throw new Denied('กรุณาเข้าสู่ระบบใหม่',401);
 const email=clean(user.email).toLowerCase();if(!/^[^@\s]+@chiangkham\.ac\.th$/.test(email)||!user.email_confirmed_at||!user.identities?.some(i=>i.provider==='google'))throw new Denied('ใช้บัญชี Google Workspace โรงเรียนที่ยืนยันแล้วเท่านั้น');
 const client=createClient(url,secret,{auth});
 const [profile,years]=await Promise.all([client.from('profiles').select('role').eq('id',user.id).maybeSingle(),client.from('system_settings').select('academic_year').limit(2)]);
 if(profile.error||years.error)throw new Error('identity lookup');
 if(!years.data?.length||years.data.some((r:{academic_year:unknown})=>clean(r.academic_year)!=='2569'))throw new Denied('ยังไม่รองรับปีการศึกษานี้',409);
 const role=clean(profile.data?.role),admin=role==='admin'&&(process.env.STUDENT_ADMIN_EMAILS||'').split(',').map(e=>e.trim().toLowerCase()).includes(email);
 if(!admin){if(profile.data&&role!=='student')throw new Denied('หน้านี้สำหรับนักเรียนหรือแอดมิน');const d=await client.from('sa_teacher_directory_22b').select('teacher_id').ilike('directory_email',email.replace(/[%_\\]/g,'\\$&')).limit(1);if(d.error)throw new Error('directory');if(d.data?.length)throw new Denied('หน้านี้สำหรับนักเรียนหรือแอดมิน');}
 return {client,userId:user.id,email,admin};
}
type Context=Awaited<ReturnType<typeof context>>;
function requireAdmin(ctx:Context){if(!ctx.admin)throw new Denied('สำหรับแอดมินเท่านั้น');}
const errors:Record<string,string>={SA39G_ALREADY_ENROLLED:'นักเรียนมีชุมนุมอยู่แล้วในปีนี้ ไม่เปลี่ยนสังกัดอัตโนมัติ',SA39G_MASTER_MISSING:'ไม่พบนักเรียนที่ใช้งานในทะเบียนกลาง หรือรหัสไม่เป็นเอกลักษณ์ กรุณาตรวจทะเบียนก่อน',SA39G_NAME_MISMATCH:'ชื่อผู้ยื่นไม่ตรงทะเบียนกลาง กรุณาตรวจสอบและให้ยื่นใหม่หากจำเป็น',SA39G_REQUEST_EXISTS:'มีคำขอรอตรวจหรือได้รับอนุมัติแล้ว',SA39G_CLUB_CHANGED:'ชุมนุมไม่พร้อมรับคำขอแล้ว กรุณาโหลดใหม่',SA39G_REQUEST_CHANGED:'คำขอถูกจัดการแล้ว กรุณาโหลดใหม่',SA39G_REASON:'กรุณาระบุเหตุผล',SA39G_YEAR:'ยังไม่รองรับปีการศึกษานี้',SA39G_CONFIRM:'กรุณายืนยันก่อนดำเนินการ',SA39G_INVALID:'ข้อมูลไม่ถูกต้อง',SA39G_IDENTITY_MISMATCH:'รหัสที่ระบุไม่ตรงกับบัญชีที่เชื่อมทะเบียนแล้ว กรุณาติดต่อแอดมิน'};
function fail(e:unknown){if(e instanceof Denied)return reply({error:e.message},e.status);console.error('SA39G club requests',e instanceof Error?e.message:'unknown');return reply({error:'เชื่อมต่อระบบคำขอไม่สำเร็จ กรุณาลองใหม่'},500);}
export async function GET(req:NextRequest){try{
 const ctx=await context(req),p=req.nextUrl.searchParams,mode=p.get('mode');
 if(mode==='student-test'){requireAdmin(ctx);if(process.env.NODE_ENV!=='development'||process.env.STUDENT_TEST_MODE!=='true'||process.env.VERCEL==='1')throw new Denied('โหมดทดสอบไม่ได้เปิดใช้งาน',403);const {data,error}=await ctx.client.rpc('sa40e3_catalog');if(error)throw new Denied('โหลดทะเบียนชุมนุมไม่สำเร็จ',503);return reply({items:data??[]});}
 if(mode==='admission-preview'){const {data,error}=await ctx.client.rpc('sa40e3_catalog');if(error)throw new Denied('ยังไม่พร้อมโหลดรายงานจำนวนรับ กรุณาตรวจสอบ SQL SA-40E3',503);return reply({items:data??[]});}
 if(mode==='catalog'){const {data,error}=await ctx.client.rpc('sa39g_club_catalog');if(error)throw new Error('catalog');return reply({items:data??[]});}
 if(mode==='students'){requireAdmin(ctx);const q=clean(p.get('q'));if(q.length>80)throw new Denied('คำค้นยาวเกินไป',400);
  let query=ctx.client.from('student_database').select('student_id_card,full_name,grade_level,classroom').eq('is_active',true).order('full_name').order('student_id_card').limit(50);
  if(q){if(!/^[\p{L}\p{M}\p{N} .-]+$/u.test(q))throw new Denied('คำค้นไม่ถูกต้อง',400);query=/^\d+$/.test(q)?query.ilike('student_id_card',`%${q}%`):query.ilike('full_name',`%${q}%`);}
  const {data,error}=await query;if(error)throw new Error('students');return reply({items:data??[]});}
 if(mode==='queue'){requireAdmin(ctx);const status=p.get('status')||'PENDING',page=Math.max(1,Math.min(2000,Number(p.get('page'))||1));if(!['PENDING','APPROVED','REJECTED'].includes(status)||!Number.isInteger(page))throw new Denied('ตัวกรองไม่ถูกต้อง',400);
  const {data,error,count}=await ctx.client.from(TABLE).select(adminFields,{count:'exact'}).eq('academic_year','2569').eq('status',status).order('created_at',{ascending:false}).order('id').range((page-1)*50,page*50-1);if(error)throw new Error('queue');return reply({items:data??[],total:count??0});}
 if(mode==='inspect'){requireAdmin(ctx);const id=p.get('id');if(!uuid(id))throw new Denied('รหัสคำขอไม่ถูกต้อง',400);
  const {data:r,error}=await ctx.client.from(TABLE).select(adminFields).eq('id',id).eq('academic_year','2569').maybeSingle();if(error)throw new Error('request');if(!r)throw new Denied('ไม่พบคำขอ',404);
  const [master,roster]=await Promise.all([ctx.client.from('student_database').select('student_id_card,full_name,grade_level,classroom,is_active').eq('student_id_card',r.student_code).limit(2),ctx.client.from('club_activities').select('club_name').eq('academic_year','2569').eq('student_id',r.student_code).limit(2)]);if(master.error||roster.error)throw new Error('inspect');return reply({request:r,master:master.data??[],membership:roster.data??[]});}
 if(mode==='mine'){if(ctx.admin)return reply({request:null,email:ctx.email,admin:true});const {data,error}=await ctx.client.from(TABLE).select(fields).eq('academic_year','2569').eq('requester',ctx.userId).order('created_at',{ascending:false}).limit(1);if(error)throw new Error('mine');return reply({request:data?.[0]??null,email:ctx.email});}
 throw new Denied('คำขอไม่ถูกต้อง',400);
}catch(e){return fail(e);}}
export async function POST(req:NextRequest){try{
 const ctx=await context(req);if(req.nextUrl.searchParams.get('mode')==='student-test')throw new Denied('โหมดทดสอบอ่านข้อมูลเท่านั้น',400);const raw=await req.text();if(raw.length>10000)throw new Denied('ข้อมูลมากเกินไป',400);let body:Record<string,unknown>;try{body=JSON.parse(raw);}catch{throw new Denied('ข้อมูลไม่ถูกต้อง',400);}if(!body||typeof body!=='object'||Array.isArray(body))throw new Denied('ข้อมูลไม่ถูกต้อง',400);
 const action=body.action;let payload:Record<string,unknown>;
 if(action==='SUBMIT'){if(ctx.admin)throw new Denied('ใช้บัญชีนักเรียนเพื่อยื่นคำขอ');const code=clean(body.student_code),name=clean(body.claimed_name),reason=clean(body.reason),order=Number(body.order_no),source=clean(body.source_title);if(!/^\d{4,12}$/.test(code)||name.length<2||name.length>160||reason.length<1||reason.length>500||!Number.isSafeInteger(order)||order<1||!source||source.length>500)throw new Denied('กรอกข้อมูลให้ครบถ้วนและถูกต้อง',400);payload={student_code:code,claimed_name:name,reason,order_no:order,source_title:source};}
 else if(action==='ASSIGN'){requireAdmin(ctx);const code=clean(body.student_code),order=Number(body.order_no),source=clean(body.source_title);if(body.confirmed!==true||!/^\d{4,12}$/.test(code)||!Number.isSafeInteger(order)||order<1||!source||source.length>500)throw new Denied('กรุณาตรวจสอบข้อมูลและยืนยัน',400);
 const pending=await ctx.client.from(TABLE).select('id').eq('academic_year','2569').eq('student_code',code).eq('status','PENDING').limit(1);if(pending.error)throw new Error('pending');if(pending.data?.length)throw new Denied('นักเรียนมีคำขอรอตรวจ กรุณาจัดการคำขอเดิมก่อน',409);payload={student_code:code,order_no:order,source_title:source,confirmed:true};}
 else if(action==='APPROVE'||action==='REJECT'){requireAdmin(ctx);if(!uuid(body.request_id)||body.confirmed!==true)throw new Denied('กรุณายืนยันคำขอ',400);const note=clean(body.note);if(action==='REJECT'&&(!note||note.length>500))throw new Denied('กรุณาระบุเหตุผลไม่เกิน 500 ตัวอักษร',400);payload={request_id:body.request_id,confirmed:true,note};}
 else throw new Denied('คำขอไม่ถูกต้อง',400);
 const {data,error}=await ctx.client.rpc('sa39g_club_action',{p_action:action,p_actor:ctx.userId,p_email:ctx.email,p_payload:payload});if(error){const message=errors[error.message];if(message)throw new Denied(message,409);throw new Error('mutation '+error.code);}return reply(data);
}catch(e){return fail(e);}}
