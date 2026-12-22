import {NextRequest,NextResponse} from "next/server";
import {rotcActor,requireTeacher,RotcError,clean,dbResult} from "@/lib/rotc/server";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const ok=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private,no-store","Vary":"Authorization"}});
const fail=(error:unknown)=>error instanceof RotcError?ok({error:error.message},error.status):ok({error:"จัดการหลักฐานไม่สำเร็จ"},500);
const isUuid=(v:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
async function owned(req:NextRequest,id:string){
  if(!isUuid(id))throw new RotcError("รหัสรายการไม่ถูกต้อง");
  const actor=await rotcActor(req);
  const res=await actor.db.from("sa_rotc_volunteers").select("*").eq("id",id).eq("academic_year",actor.year).maybeSingle();
  const row=dbResult(res.data,res.error);
  if(!row)throw new RotcError("ไม่พบกิจกรรม",404);
  if(actor.role==="student" && row.student_code!==actor.studentCode)
    throw new RotcError("ไม่สามารถเปิดหลักฐานของบุคคลอื่นได้",403);
  if(actor.role==="teacher"){
    requireTeacher(actor,row.company);
    const student=await actor.db.from("sa_rotc_students").select("company").eq("academic_year",actor.year).eq("student_code",row.student_code).maybeSingle();
    const st=dbResult(student.data,student.error);
    if(!st)throw new RotcError("ไม่พบเจ้าของหลักฐาน",404);
    requireTeacher(actor,st.company);
  }
  return {actor,row};
}
export async function GET(req:NextRequest){
  try{
    const id=clean(req.nextUrl.searchParams.get("id"));
    const {actor,row}=await owned(req,id);
    const paths=Array.isArray(row.evidence_paths)?row.evidence_paths.filter((x:unknown)=>typeof x==="string"):[];
    const output=[];
    for(const path of paths){
      const r=await actor.db.storage.from("sa-rotc-evidence").createSignedUrl(path,600);
      if(!r.error&&r.data?.signedUrl)output.push({url:r.data.signedUrl,path});
    }
    for(const legacy of (Array.isArray(row.legacy_evidence_urls)?row.legacy_evidence_urls:[])){
      if(typeof legacy==="string" && /^https:\/\/(drive\.google\.com|docs\.google\.com)\//i.test(legacy))output.push({url:legacy,path:"legacy"});
    }
    return ok({images:output});
  }catch(error){return fail(error);}
}
export async function POST(req:NextRequest){
  try{
    const form=await req.formData();
    const id=clean(form.get("id"));
    const {actor,row}=await owned(req,id);
    if(actor.role!=="student")throw new RotcError("ให้ นศท. ส่งหลักฐานด้วยบัญชีของตนเอง",403);
    if(row.pre_status!=="APPROVED")throw new RotcError("กรุณารอครูอนุมัติกิจกรรมก่อนส่งหลักฐาน",409);
    if(row.post_status==="PASSED"||row.post_status==="FAILED")throw new RotcError("กิจกรรมนี้ตรวจผลแล้ว กรุณาติดต่อครูก่อนส่งเพิ่มเติม",409);
    const files=form.getAll("files").filter((x):x is File=>x instanceof File);
    if(!files.length||files.length>5)throw new RotcError("แนบภาพได้ครั้งละ 1–5 ภาพ");
    if((row.evidence_paths?.length||0)+files.length>15)throw new RotcError("แนบภาพสะสมได้ไม่เกิน 15 ภาพ");
    const mime:Record<string,string>={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"};
    for(const file of files){
      if(!mime[file.type]||file.size<=0||file.size>5*1024*1024)
        throw new RotcError("รับเฉพาะ JPG, PNG, WebP ไม่เกิน 5 MB ต่อภาพ");
    }
    const paths:string[]=[];
    for(const file of files){
      const path=`${actor.year}/${actor.studentCode}/${id}/${crypto.randomUUID()}.${mime[file.type]}`;
      const uploaded=await actor.db.storage.from("sa-rotc-evidence").upload(path,await file.arrayBuffer(),{contentType:file.type,upsert:false});
      if(uploaded.error)throw new RotcError("อัปโหลดไฟล์ไม่สำเร็จ: "+uploaded.error.message,500);
      const appended=await actor.db.rpc("sa_rotc_append_evidence",{p_id:id,p_path:path});
      if(appended.error){
        await actor.db.storage.from("sa-rotc-evidence").remove([path]);
        throw new RotcError("บันทึกหลักฐานไม่สำเร็จ: "+appended.error.message,500);
      }
      paths.push(path);
    }
    return ok({ok:true,count:paths.length});
  }catch(error){return fail(error);}
}
