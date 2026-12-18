import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Authorization'}});
const deny=()=>reply({error:'บัญชีนี้ไม่มีสิทธิ์ทำรายการ'},403);
async function handle(req:NextRequest){
 try{
 const token=/^Bearer ([^\s]+)$/i.exec(req.headers.get('authorization')||'')?.[1];
 if(!token)return reply({error:'กรุณาเข้าสู่ระบบใหม่'},401);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key||!secret)throw Error();
 const auth={persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
 const {data:{user},error}=await createClient(url,key,{auth}).auth.getUser(token);
 const mail=user?.email?.trim().toLowerCase()||'';
 if(error||!user||!user.email_confirmed_at||!user.identities?.some(i=>i.provider==='google')||!(/^[^@\s]+@chiangkham\.ac\.th$/.test(mail)))return deny();
 const db=createClient(url,secret,{auth});
 const privileged=new Set((process.env.STUDENT_ADMIN_EMAILS||'').toLowerCase().split(',').map(x=>x.trim()));
 const body=req.method==='POST'?await req.json().catch(()=>null):null;
 if(req.method==='POST'&&body?.action==='SELF'){
 if(!/^[0-9]{4,12}@chiangkham\.ac\.th$/.test(mail)||privileged.has(mail))return deny();
 const r=await db.rpc('sa40e4a_link',{p_actor:user.id});
 if(r.error){
 const msg:Record<string,string>={SA4A_ACCOUNT:'กรุณาใช้บัญชี Google โรงเรียนที่ยืนยันอีเมลแล้ว',SA4A_CONFLICT:'บัญชีขัดกับข้อมูลเดิม กรุณาติดต่อแอดมิน',SA4A_ROLE:'บัญชีนี้มีสิทธิ์อื่นอยู่',SA4A_MASTER:'ไม่พบทะเบียนที่ใช้งานได้เพียงรายการเดียว กรุณาติดต่อแอดมิน'};
 if(msg[r.error.message])return reply({error:msg[r.error.message]},409);
 throw Error();
 }
 if(r.data?.code+'@chiangkham.ac.th'!==mail)return deny();
 return reply(r.data);
 }
 if(!privileged.has(mail))return deny();
 const profile=await db.from('profiles').select('role').eq('id',user.id).single();
 if(profile.error||profile.data?.role!=='admin')return deny();
 if(req.method==='GET'){
 const r=await db.rpc('sa40c_accounts',{p_admin:user.id});
 if(r.error||!Array.isArray(r.data))throw Error();
 return reply({items:r.data.map((s:{code:string;state:string})=>privileged.has(s.code+'@chiangkham.ac.th')?{...s,state:'STAFF'}:s)});
 }
 if(body?.action!=='MANAGE'||body.confirmed!==true||typeof body.code!=='string'||!/^\d{4,12}$/.test(body.code)||!['READY','STALE'].includes(body.state)||privileged.has(body.code+'@chiangkham.ac.th'))return deny();
 const r=await db.rpc('sa40c_manage',{p_admin:user.id,p_code:body.code,p_state:body.state});
 if(r.error||r.data!=='OK')return reply({error:'ตรวจสอบข้อมูลล่าสุดไม่ผ่าน กรุณารีเฟรชและตรวจทะเบียนอีกครั้ง'},409);
 return reply({ok:true});
 }catch{return reply({error:'ติดต่อทะเบียนไม่ได้ กรุณาตรวจการติดตั้ง SQL ระบบบัญชีนักเรียน'},503)}
}
export async function GET(req:NextRequest){return handle(req)}
export async function POST(req:NextRequest){return handle(req)}
