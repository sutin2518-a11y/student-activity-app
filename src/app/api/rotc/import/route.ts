import {NextRequest,NextResponse} from "next/server";
import {rotcActor,RotcError} from "@/lib/rotc/server";
import {prepare} from "@/lib/rotc/prepare";
import {createHash} from "node:crypto";
const reply=(x:unknown,status=200)=>NextResponse.json(x,{status,headers:{"Cache-Control":"private,no-store","Vary":"Authorization"}});
async function getCounts(db:Awaited<ReturnType<typeof rotcActor>>["db"], year:string){
 const sources=["sa_rotc_students","sa_rotc_attendance","sa_rotc_activities","sa_rotc_volunteers"] as const;
 const rows=await Promise.all(sources.map(table=>db.from(table).select("*",{count:"exact",head:true}).eq("academic_year",year)));
 const failed=rows.find(r=>r.error);
 if(failed){
  console.error("[rotc-import] ตรวจยอดฐานข้อมูลไม่สำเร็จ",failed.error?.code,failed.error?.message);
  throw new RotcError("อ่านยอดล่าสุดจาก Supabase ไม่สำเร็จ กรุณาตรวจสิทธิ์และตาราง นศท.",503);
 }
 return {students:rows[0].count??0,attendance:rows[1].count??0,activities:rows[2].count??0,volunteers:rows[3].count??0};
}
async function run(req:NextRequest){
 const requestId=crypto.randomUUID().slice(0,8);
 try{
 const a=await rotcActor(req);
 if(!a.isAdmin)return reply({error:"เฉพาะผู้ดูแลระบบ"},403);
 const args={yr:a.year,actor:a.email};
 const {data,error}=await a.db.rpc("sa552_import",{...args,doc:null});
 if(error){console.error("[rotc-import]",requestId,"check RPC",error.code,error.message);return reply({error:"ตรวจการติดตั้ง SQL SA55.2",requestId},503);}
 const config={year:a.year,threshold:a.passActivities,ready:data===true};
 if(req.method==="GET")return reply({...config,counts:await getCounts(a.db,a.year)});
 if(!config.ready)return reply({error:"ปีนี้มีข้อมูลแล้ว"},409);
 if(Number(req.headers.get("content-length"))>3900000)return reply({error:"ข้อมูลเกินขนาด"},413);
 const b=await req.json();
 if(b.year!==a.year||!Array.isArray(b.excluded))return reply({error:"ตรวจปีการศึกษา"},409);
 const {payload,preview}=prepare(b.tables,a.year,a.passActivities,b.excluded);
 const hash=createHash("sha256").update(JSON.stringify([a.userId,config,payload,preview])).digest("hex");
 if(b.action==="preview")return reply({preview,hash});
 if(b.action!=="apply"||b.hash!==hash||preview.errors.length||b.confirm!==a.year)return reply({error:"ตรวจตัวอย่างและยืนยันปีอีกครั้ง"},409);
 const r=await a.db.rpc("sa552_import",{...args,doc:payload});
 if(r.error||r.data!==true){
   console.error("[rotc-import]",requestId,"apply RPC",r.error?.code,r.error?.message);
   return reply({error:"การบันทึกไม่สำเร็จ ตรวจข้อมูลเดิมหรือข้อกำหนดฐานข้อมูล (ดูรหัสเหตุการณ์ใน Terminal)",requestId},409)
 }
 return reply({ok:true,counts:await getCounts(a.db,a.year),requestId})
 }catch(e){
  if(e instanceof RotcError)return reply({error:e.message,requestId},e.status);
  console.error("[rotc-import]",requestId,"unexpected",e instanceof Error?e.message:String(e));
  return reply({error:"ตรวจหัวตาราง ข้อมูล หรือขนาดคำขอทั้ง 6 ชีต",requestId},400)
 }
}
export const GET=run;
export const POST=run;
