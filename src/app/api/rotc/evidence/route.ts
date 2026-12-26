import {NextRequest,NextResponse} from "next/server";
import {rotcActor,requireTeacher,RotcError,clean,dbResult} from "@/lib/rotc/server";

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
    const output:{url:string;viewUrl?:string;path:string}[]=[];

    for(const path of paths){
      if(path.startsWith("gdrive:")){
        const driveId=path.slice("gdrive:".length).trim();
        if(driveId){
          output.push({
            url:`https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w1200`,
            viewUrl:`https://drive.google.com/file/d/${encodeURIComponent(driveId)}/view`,
            path,
          });
        }
        continue;
      }
      if(/^https:\/\/(drive\.google\.com|docs\.google\.com)\//i.test(path)){
        output.push({url:path,viewUrl:path,path});
        continue;
      }
      const r=await actor.db.storage.from("sa-rotc-evidence").createSignedUrl(path,600);
      if(!r.error&&r.data?.signedUrl){
        output.push({url:r.data.signedUrl,viewUrl:r.data.signedUrl,path});
      }
    }

    for(const legacy of (Array.isArray(row.legacy_evidence_urls)?row.legacy_evidence_urls:[])){
      if(typeof legacy==="string" && /^https:\/\/(drive\.google\.com|docs\.google\.com)\//i.test(legacy)){
        output.push({url:legacy,viewUrl:legacy,path:"legacy"});
      }
    }

    return ok({
      images:output,
      driveRootUrl:"https://drive.google.com/drive/folders/1MYAO8S5W-aYhb-mmqpONFzsc3dr7vbxM",
    });
  }catch(error){return fail(error);}
}

export async function POST(req:NextRequest){
  try{
    const webhookUrl=(process.env.ROTC_DRIVE_WEBHOOK_URL||"").trim();
    const webhookSecret=(process.env.ROTC_DRIVE_SECRET||"").trim();
    if(!webhookUrl||!webhookSecret){
      throw new RotcError("ระบบยังไม่ได้ตั้งค่าเชื่อมต่อ Google Drive (ROTC_DRIVE_WEBHOOK_URL)",500);
    }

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
    const encodedFiles:{mimeType:string;base64:string}[]=[];

    for(const file of files){
      if(!mime[file.type]||file.size<=0||file.size>5*1024*1024)
        throw new RotcError("รับเฉพาะ JPG, PNG, WebP ไม่เกิน 5 MB ต่อภาพ");
      const buffer=Buffer.from(await file.arrayBuffer());
      encodedFiles.push({
        mimeType:file.type,
        base64:buffer.toString("base64"),
      });
    }

    const stRes=await actor.db.from("sa_rotc_students").select("full_name,company").eq("academic_year",actor.year).eq("student_code",row.student_code).maybeSingle();
    const stInfo=stRes.data;

    const driveRes=await fetch(webhookUrl,{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({
        secret:webhookSecret,
        academicYear:actor.year,
        company:stInfo?.company||row.company||"ทั่วไป",
        studentCode:row.student_code,
        studentName:stInfo?.full_name||row.student_name||"",
        activityName:row.activity_name||"จิตอาสา",
        activityDate:row.activity_date||"",
        files:encodedFiles,
      }),
      redirect:"follow",
    });

    const drivePayload=await driveRes.json().catch(()=>null);
    if(!driveRes.ok||!drivePayload?.ok||!Array.isArray(drivePayload.files)||!drivePayload.files.length){
      throw new RotcError("อัปโหลดขึ้น Google Drive ไม่สำเร็จ: "+(drivePayload?.error||`HTTP ${driveRes.status}`),502);
    }

    const savedPaths:string[]=[];
    for(const item of drivePayload.files){
      const driveFileId=String(item?.id||"").trim();
      if(!driveFileId)continue;
      const marker=`gdrive:${driveFileId}`;
      const appended=await actor.db.rpc("sa_rotc_append_evidence",{p_id:id,p_path:marker});
      if(appended.error){
        throw new RotcError("บันทึกหลักฐานลงฐานข้อมูลไม่สำเร็จ: "+appended.error.message,500);
      }
      savedPaths.push(marker);
    }

    return ok({ok:true,count:savedPaths.length,folderUrl:drivePayload.folderUrl});
  }catch(error){return fail(error);}
}
